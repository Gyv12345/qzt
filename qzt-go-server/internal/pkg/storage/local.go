package storage

import (
	"bytes"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"mime"
	"mime/multipart"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var (
	ErrEmptyFile       = errors.New("upload file is required")
	ErrFileTooLarge    = errors.New("upload file exceeds size limit")
	ErrInvalidFileType = errors.New("upload file type is not allowed")
	ErrInvalidFolder   = errors.New("upload folder is invalid")
)

var folderSegmentPattern = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)
var extensionPattern = regexp.MustCompile(`^\.[A-Za-z0-9]{1,10}$`)

// LocalConfig 本地存储配置（双桶：公共目录 + 私有目录）。
type LocalConfig struct {
	Directory        string // 公共目录(nginx 静态 serve)
	PrivateDirectory string // 私有目录(后端代理鉴权访问,nginx 不直接 serve);留空则退化到 Directory
	PublicURL        string // 公共资源访问域名(拼接公共文件 URL)
	SignSecret       string // 私有文件代理下载 URL 的签名密钥(一般用 JWT secret)
	DownloadPrefix   string // 私有文件代理下载 URL 前缀;留空默认 /api/file/dl
	// PublicEntryBase 公共文件应用稳定入口基址(一般=resource_domain 应用自身域名)。
	// PublicURL 未配置时,公共 URL 走 PublicEntryBase + /api/file/pub?k=<key>(P-S2)。
	PublicEntryBase string
	MaxBytes        int64
	AllowedTypes    map[string]string
}

// UploadedFile 上传结果(公共与私有桶共用)。
// 公共桶:URL 为可直链访问的明文 URL;私有桶:URL 为 objectKey(需另调 SignURL 取短期下载 URL)。
type UploadedFile struct {
	OriginalName string `json:"original_name"`
	FileName     string `json:"file_name"`
	RelativePath string `json:"path"`
	URL          string `json:"url"`
	Size         int64  `json:"size"`
	ContentType  string `json:"content_type"`
	Visibility   string `json:"visibility"` // public / private
}

type Local struct {
	directory      string // 公共目录绝对路径
	privateDir     string // 私有目录绝对路径(为空则退化到 directory)
	publicURL      string // 公共资源访问域名
	publicEntryBase string // 公共文件应用稳定入口基址
	signSecret     string // 私有文件代理下载 URL 签名密钥
	downloadPrefix string // 私有文件代理下载 URL 前缀
	maxBytes       int64
	allowedTypes   map[string]string
	now            func() time.Time
}

func NewLocal(cfg LocalConfig) (*Local, error) {
	if strings.TrimSpace(cfg.Directory) == "" {
		return nil, errors.New("storage directory is required")
	}
	if cfg.MaxBytes <= 0 {
		return nil, errors.New("storage max bytes must be greater than zero")
	}

	allowedTypes := make(map[string]string, len(cfg.AllowedTypes))
	for extension, contentType := range cfg.AllowedTypes {
		extension = strings.ToLower(strings.TrimSpace(extension))
		if !strings.HasPrefix(extension, ".") {
			extension = "." + extension
		}
		if !extensionPattern.MatchString(extension) {
			return nil, fmt.Errorf("invalid allowed file extension %q", extension)
		}

		mediaType, _, err := mime.ParseMediaType(contentType)
		if err != nil {
			return nil, fmt.Errorf("invalid allowed MIME type %q: %w", contentType, err)
		}
		allowedTypes[extension] = strings.ToLower(mediaType)
	}
	if len(allowedTypes) == 0 {
		return nil, errors.New("storage allowed types must not be empty")
	}

	directory, err := filepath.Abs(cfg.Directory)
	if err != nil {
		return nil, fmt.Errorf("resolve storage directory: %w", err)
	}
	if err := os.MkdirAll(directory, 0o755); err != nil {
		return nil, fmt.Errorf("create storage directory: %w", err)
	}

	privateDir := ""
	if strings.TrimSpace(cfg.PrivateDirectory) != "" {
		pd, err := filepath.Abs(cfg.PrivateDirectory)
		if err != nil {
			return nil, fmt.Errorf("resolve private storage directory: %w", err)
		}
		if err := os.MkdirAll(pd, 0o755); err != nil {
			return nil, fmt.Errorf("create private storage directory: %w", err)
		}
		privateDir = pd
	}

	return &Local{
		directory:       directory,
		privateDir:      privateDir,
		publicURL:       strings.TrimRight(cfg.PublicURL, "/"),
		publicEntryBase: strings.TrimRight(strings.TrimSpace(cfg.PublicEntryBase), "/"),
		signSecret:      cfg.SignSecret,
		downloadPrefix:  strings.TrimSpace(cfg.DownloadPrefix),
		maxBytes:        cfg.MaxBytes,
		allowedTypes:    allowedTypes,
		now:             time.Now,
	}, nil
}

// Save stores a multipart file under an optional folder. Without a folder it
// uses YYYY/MM/DD based on the application's time.Local.
func (s *Local) Save(file *multipart.FileHeader, folders ...string) (*UploadedFile, error) {
	return s.saveMultipart(false, file, folders...)
}

// SavePrivate stores a multipart file in the private directory. The returned
// URL is an objectKey (not a plaintext URL); callers must use SignURL to obtain
// a short-lived download URL. Returns ErrPrivateBucketDisabled when no private
// directory is configured.
func (s *Local) SavePrivate(file *multipart.FileHeader, folders ...string) (*UploadedFile, error) {
	return s.saveMultipart(true, file, folders...)
}

// saveMultipart backs both Save (public) and SavePrivate (private). The two
// differ only in target directory, visibility, the URL form, and error label —
// everything else (size guard, folder validation, extension allow-list, content
// sniffing, temp-file dance) is identical.
func (s *Local) saveMultipart(private bool, file *multipart.FileHeader, folders ...string) (*UploadedFile, error) {
	if private && s.privateDir == "" {
		return nil, ErrPrivateBucketDisabled
	}
	if file == nil {
		return nil, ErrEmptyFile
	}
	if file.Size > s.maxBytes {
		return nil, ErrFileTooLarge
	}
	if len(folders) > 1 {
		return nil, ErrInvalidFolder
	}

	folder := ""
	if len(folders) == 1 {
		folder = folders[0]
	}
	relativeFolder, err := s.resolveFolder(folder)
	if err != nil {
		return nil, err
	}

	extension := strings.ToLower(filepath.Ext(file.Filename))
	expectedContentType, allowed := s.allowedTypes[extension]
	if !allowed {
		return nil, fmt.Errorf("%w: extension %q", ErrInvalidFileType, extension)
	}

	source, err := file.Open()
	if err != nil {
		return nil, fmt.Errorf("open upload file: %w", err)
	}
	defer source.Close()

	header := make([]byte, 512)
	headerSize, err := io.ReadFull(source, header)
	if err != nil && !errors.Is(err, io.EOF) && !errors.Is(err, io.ErrUnexpectedEOF) {
		return nil, fmt.Errorf("read upload file header: %w", err)
	}
	if headerSize == 0 {
		return nil, ErrEmptyFile
	}

	detectedContentType := http.DetectContentType(header[:headerSize])
	mediaType, _, err := mime.ParseMediaType(detectedContentType)
	if err != nil || !strings.EqualFold(mediaType, expectedContentType) {
		return nil, fmt.Errorf("%w: extension %q does not match content type %q", ErrInvalidFileType, extension, detectedContentType)
	}

	baseDir := s.directory
	visibility := VisibilityPublic
	label := "upload file"
	if private {
		baseDir = s.privateDir
		visibility = VisibilityPrivate
		label = "private upload file"
	}
	targetDirectory := filepath.Join(baseDir, filepath.FromSlash(relativeFolder))

	content := io.MultiReader(bytes.NewReader(header[:headerSize]), source)
	return s.storeFile(
		targetDirectory, extension, relativeFolder, file.Filename, mediaType, visibility,
		func(f *os.File) (int64, error) {
			written, copyErr := io.Copy(f, io.LimitReader(content, s.maxBytes+1))
			if copyErr != nil {
				return written, fmt.Errorf("write %s: %w", label, copyErr)
			}
			return written, nil
		},
		func(written int64) error {
			if written > s.maxBytes {
				return ErrFileTooLarge
			}
			return nil
		},
	)
}

// storeFile is the shared on-disk persistence tail shared by saveMultipart and
// SavePrivateBytes: mkdir -> random name -> temp file -> write callback ->
// close -> verify callback -> chmod -> rename -> build UploadedFile.
//
// The write and size-verification steps differ by source (multipart streams are
// capped via LimitReader and rejected when written > maxBytes; in-memory bytes
// are fully written and rejected on a short write), so they stay in
// caller-supplied callbacks. storeFile preserves the original check order
// (write error -> close error -> size verify) exactly.
func (s *Local) storeFile(
	targetDirectory, extension, relativeFolder, originalName, mediaType, visibility string,
	write func(f *os.File) (int64, error),
	verify func(written int64) error,
) (*UploadedFile, error) {
	if err := os.MkdirAll(targetDirectory, 0o755); err != nil {
		return nil, fmt.Errorf("create upload folder: %w", err)
	}

	randomName, err := randomFileName(extension)
	if err != nil {
		return nil, err
	}

	tempFile, err := os.CreateTemp(targetDirectory, ".upload-*")
	if err != nil {
		return nil, fmt.Errorf("create temporary upload file: %w", err)
	}
	tempName := tempFile.Name()
	defer os.Remove(tempName)

	written, writeErr := write(tempFile)
	closeErr := tempFile.Close()
	if writeErr != nil {
		return nil, writeErr
	}
	if closeErr != nil {
		return nil, fmt.Errorf("close upload file: %w", closeErr)
	}
	if err := verify(written); err != nil {
		return nil, err
	}

	if err := os.Chmod(tempName, 0o644); err != nil {
		return nil, fmt.Errorf("set upload file permissions: %w", err)
	}

	targetPath := filepath.Join(targetDirectory, randomName)
	if err := os.Rename(tempName, targetPath); err != nil {
		return nil, fmt.Errorf("save upload file: %w", err)
	}

	relativePath := path.Join(relativeFolder, randomName)
	url := relativePath
	if visibility == VisibilityPublic {
		url = s.PublicURL(relativePath)
	}
	return &UploadedFile{
		OriginalName: originalName,
		FileName:     randomName,
		RelativePath: relativePath,
		URL:          url,
		Size:         written,
		ContentType:  mediaType,
		Visibility:   visibility,
	}, nil
}

func (s *Local) resolveFolder(folder string) (string, error) {
	if strings.TrimSpace(folder) == "" {
		return s.now().Format("2006/01/02"), nil
	}

	normalized := strings.ReplaceAll(strings.TrimSpace(folder), `\`, "/")
	if strings.HasPrefix(normalized, "/") {
		return "", ErrInvalidFolder
	}
	normalized = strings.Trim(normalized, "/")
	if normalized == "" || path.Clean(normalized) != normalized {
		return "", ErrInvalidFolder
	}

	for _, segment := range strings.Split(normalized, "/") {
		if !folderSegmentPattern.MatchString(segment) {
			return "", ErrInvalidFolder
		}
	}
	return normalized, nil
}

func randomFileName(extension string) (string, error) {
	var value [16]byte
	if _, err := rand.Read(value[:]); err != nil {
		return "", fmt.Errorf("generate upload file name: %w", err)
	}
	return hex.EncodeToString(value[:]) + extension, nil
}

// ErrPrivateBucketDisabled 私有桶/私有目录未配置。
var ErrPrivateBucketDisabled = errors.New("private storage is not configured")

// SavePrivateBytes 把内存字节存储到私有目录(无需 multipart 包装)。
// name 用于推断扩展名 + OriginalName;contentType 留空则按扩展名白名单映射。
// 校验:私有目录已配置、非空、不超上限、扩展名在白名单。
// 与 saveMultipart 不同:不读取/嗅探内容(直接信任传入字节),尺寸守卫是
// "短写"(written != len(data)) 而非 maxBytes 溢出——这两点差异各自留在回调里。
func (s *Local) SavePrivateBytes(name string, data []byte, contentType string, folders ...string) (*UploadedFile, error) {
	if s.privateDir == "" {
		return nil, ErrPrivateBucketDisabled
	}
	if len(data) == 0 {
		return nil, ErrEmptyFile
	}
	if int64(len(data)) > s.maxBytes {
		return nil, ErrFileTooLarge
	}
	if len(folders) > 1 {
		return nil, ErrInvalidFolder
	}

	folder := ""
	if len(folders) == 1 {
		folder = folders[0]
	}
	relativeFolder, err := s.resolveFolder(folder)
	if err != nil {
		return nil, err
	}

	extension := strings.ToLower(filepath.Ext(name))
	expectedContentType, allowed := s.allowedTypes[extension]
	if !allowed {
		return nil, fmt.Errorf("%w: extension %q", ErrInvalidFileType, extension)
	}
	mediaType := strings.TrimSpace(contentType)
	if mediaType == "" {
		mediaType = expectedContentType
	}

	targetDirectory := filepath.Join(s.privateDir, filepath.FromSlash(relativeFolder))
	n := len(data)
	return s.storeFile(
		targetDirectory, extension, relativeFolder, name, mediaType, VisibilityPrivate,
		func(f *os.File) (int64, error) {
			written, writeErr := f.Write(data)
			if writeErr != nil {
				return int64(written), fmt.Errorf("write private upload file: %w", writeErr)
			}
			return int64(written), nil
		},
		func(written int64) error {
			if int(written) != n {
				return fmt.Errorf("short write: %d/%d bytes", written, n)
			}
			return nil
		},
	)
}

// SaveBytes 实现 Uploader 接口:把内存字节上传到公共桶(无需 multipart 包装)。
// name 用于推断扩展名与原始文件名;contentType 留空则按扩展名白名单映射。
// 适用于代码生成的文件(如 GEO 产线下载的视频成片)直接落公共桶拿直链。
func (s *Local) SaveBytes(name string, data []byte, contentType string, folders ...string) (*UploadedFile, error) {
	if len(data) == 0 {
		return nil, ErrEmptyFile
	}
	if int64(len(data)) > s.maxBytes {
		return nil, ErrFileTooLarge
	}
	if len(folders) > 1 {
		return nil, ErrInvalidFolder
	}

	folder := ""
	if len(folders) == 1 {
		folder = folders[0]
	}
	relativeFolder, err := s.resolveFolder(folder)
	if err != nil {
		return nil, err
	}

	extension := strings.ToLower(filepath.Ext(name))
	expectedContentType, allowed := s.allowedTypes[extension]
	if !allowed {
		return nil, fmt.Errorf("%w: extension %q", ErrInvalidFileType, extension)
	}
	mediaType := strings.TrimSpace(contentType)
	if mediaType == "" {
		mediaType = expectedContentType
	}

	targetDirectory := filepath.Join(s.directory, filepath.FromSlash(relativeFolder))
	n := len(data)
	return s.storeFile(
		targetDirectory, extension, relativeFolder, name, mediaType, VisibilityPublic,
		func(f *os.File) (int64, error) {
			written, writeErr := f.Write(data)
			if writeErr != nil {
				return int64(written), fmt.Errorf("write public upload file: %w", writeErr)
			}
			return int64(written), nil
		},
		func(written int64) error {
			if int(written) != n {
				return fmt.Errorf("short write: %d/%d bytes", written, n)
			}
			return nil
		},
	)
}

// Delete 实现 Uploader 接口:按 visibility 删除公共/私有目录下的文件。
// 文件不存在视为成功(幂等)。key 做 Clean + 拒绝 "..",防路径穿越。
func (s *Local) Delete(objectKey string, visibility string) error {
	key := strings.TrimSpace(objectKey)
	if key == "" {
		return nil
	}
	base := s.privateDir
	if base == "" {
		base = s.directory
	}
	if visibility == VisibilityPublic {
		base = s.directory
	}
	cleanKey := strings.TrimPrefix(filepath.Clean("/"+key), "/")
	if strings.Contains(cleanKey, "..") {
		return fmt.Errorf("invalid object key %q", objectKey)
	}
	full := filepath.Join(base, filepath.FromSlash(cleanKey))
	if err := os.Remove(full); err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		return fmt.Errorf("delete local file %q: %w", full, err)
	}
	return nil
}

// List 媒体库列举公共目录对象(目录树遍历,按路径升序)。prefix 相对公共目录。
func (s *Local) List(prefix string, maxKeys int) ([]MediaObject, error) {
	if maxKeys <= 0 || maxKeys > 500 {
		maxKeys = 200
	}
	trimmed := strings.Trim(strings.ReplaceAll(prefix, `\`, "/"), "/")
	// 与 Delete/resolveFolder 同口径:除前缀 ../ 外,中段 ../ 与 ./ 段一并拒绝,
	// 防止下方 Join 的 Clean 把路径向上带出公共目录(路径穿越)。
	if trimmed != "" && (trimmed == ".." || strings.HasPrefix(trimmed, "../") || path.Clean(trimmed) != trimmed) {
		return nil, ErrInvalidFolder
	}
	root := filepath.Join(s.directory, filepath.FromSlash(trimmed))

	list := make([]MediaObject, 0, 32)
	err := filepath.WalkDir(root, func(path string, d os.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if d.IsDir() {
			return nil
		}
		rel, relErr := filepath.Rel(s.directory, path)
		if relErr != nil {
			return nil
		}
		info, infoErr := d.Info()
		if infoErr != nil {
			return nil
		}
		list = append(list, MediaObject{
			Key:          filepath.ToSlash(rel),
			Size:         info.Size(),
			LastModified: info.ModTime(),
		})
		if len(list) >= maxKeys {
			return filepath.SkipAll
		}
		return nil
	})
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}
	return list, nil
}

// PublicURL 实现 Uploader 接口:公共文件对外地址统一出口(P-S2)。
// 优先公共资源域名直链(nginx serve 公共目录);其次应用稳定入口(/api/file/pub,
// 后端直接 serve 文件);两者都未配置退回相对路径(与历史行为一致,由部署方域名补全)。
func (s *Local) PublicURL(objectKey string) string {
	key := strings.TrimPrefix(strings.TrimSpace(objectKey), "/")
	if key == "" {
		return ""
	}
	if s.publicURL != "" {
		return s.publicURL + "/" + key
	}
	if s.publicEntryBase != "" {
		return PublicEntryURL(s.publicEntryBase, key)
	}
	return key
}

// SignURL 为本地私有文件生成后端代理下载 URL: <prefix>?t=<token>&k=<key>。
// prefix 默认 /api/file/dl(直连后端);前端反代时配 storage.download_prefix 为 /prod-api/api/file/dl。
// token = base64url(payload) + "." + base64url(hmac-sha256(payload, secret)),
// payload = "<expUnixSec>|<key>"。token 无需 Authorization header,可直接放 <img src>。
func (s *Local) SignURL(objectKey string, ttl time.Duration) (string, error) {
	if s.signSecret == "" {
		return "", errors.New("local SignURL requires sign secret (config jwt.jwt_secret)")
	}
	exp := s.now().Add(ttl).Unix()
	payload := fmt.Sprintf("%d|%s", exp, objectKey)
	token, err := signToken(payload, s.signSecret)
	if err != nil {
		return "", err
	}
	prefix := s.downloadPrefix
	if prefix == "" {
		prefix = "/api/file/dl"
	}
	return prefix + "?t=" + token + "&k=" + url.QueryEscape(objectKey), nil
}

// VerifySignToken 校验代理下载 token,返回 objectKey;过期或签名不符返回 error。
// 供 /api/file/dl handler 调用。
func VerifySignToken(token, secret string) (objectKey string, exp int64, err error) {
	parts := strings.SplitN(token, ".", 2)
	if len(parts) != 2 {
		return "", 0, errors.New("invalid token format")
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return "", 0, fmt.Errorf("decode token payload: %w", err)
	}
	sig, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return "", 0, fmt.Errorf("decode token signature: %w", err)
	}

	expectedSig := hmacSignature(string(payload), secret)
	if !hmac.Equal(sig, expectedSig) {
		return "", 0, errors.New("invalid token signature")
	}

	// payload = "<expUnixSec>|<objectKey>"
	s := string(payload)
	idx := strings.IndexByte(s, '|')
	if idx < 0 {
		return "", 0, errors.New("invalid token payload")
	}
	exp, err = strconv.ParseInt(s[:idx], 10, 64)
	if err != nil {
		return "", 0, fmt.Errorf("parse token exp: %w", err)
	}
	if time.Now().Unix() > exp {
		return "", 0, errors.New("token expired")
	}
	return s[idx+1:], exp, nil
}

// signToken 用 HMAC-SHA256 对 payload 签名,返回 payload.sig(base64url,无填充)。
func signToken(payload, secret string) (string, error) {
	sig := hmacSignature(payload, secret)
	return base64.RawURLEncoding.EncodeToString([]byte(payload)) + "." +
		base64.RawURLEncoding.EncodeToString(sig), nil
}

func hmacSignature(payload, secret string) []byte {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(payload))
	return mac.Sum(nil)
}
