package storage

import (
	"bytes"
	"fmt"
	"mime/multipart"
	"path/filepath"
	"strings"
	"time"

	"github.com/aliyun/aliyun-oss-go-sdk/oss"
)

// oss.go 阿里云 OSS 对象存储实现。
// 通过 config.driver=oss 启用。文件校验逻辑与 local 一致(复用 validateUpload)。

// OSSConfig 阿里云 OSS 配置（双桶：公共桶 + 私有桶，共用一组 AK/SK）。
type OSSConfig struct {
	Endpoint            string // 如 oss-cn-hangzhou.aliyuncs.com
	AccessKeyID         string
	AccessKeySecret     string
	BucketName          string // 公共桶(public-read)
	CustomDomain        string // 公共桶 CDN/自定义域名(拼接 URL),空则用默认域名
	PrivateBucketName   string // 私有桶(private,签名 GET 访问);留空则私有功能禁用
	PrivateCustomDomain string // 私有桶自定义域名(一般留空,签名 URL 直接走 OSS 源站)
	MaxBytes            int64
	AllowedTypes        map[string]string
	// Region OSS 地域(cn-guangzhou 等),signature_version=v4 时必填。
	Region           string
	SignatureVersion string // 请求签名版本(v1/v4,空=v1 兼容默认;阿里云新账号默认禁 V1,须配 v4)
	// PublicEntryBase 公共文件应用稳定入口基址(一般=resource_domain 应用自身域名)。
	// CDN 域名未配置时,公共 URL 走 PublicEntryBase + /api/file/pub?k=<key>,
	// 域名恒为应用自身,避免库内落厂商源站域名(P-S2)。
	PublicEntryBase string
}

// OSS 阿里云 OSS 存储实现（双桶）。
type OSS struct {
	client              *oss.Client // 桶级管理操作(BucketStat/GetBucketInfo)需要 client
	bucketName          string      // 公共桶名(管理操作按名调用)
	endpoint            string      // 配置的 API endpoint(桶概览回显用)
	bucket              *oss.Bucket // 公共桶
	privateBucket       *oss.Bucket // 私有桶(为 nil 表示未配置)
	customDomain        string
	privateCustomDomain string
	publicEntryBase     string
	maxBytes            int64
	allowedTypes        map[string]string
	now                 func() time.Time
}

// NewOSS 创建阿里云 OSS 存储实例。私有桶为空时 privateBucket=nil(私有功能降级)。
func NewOSS(cfg OSSConfig) (*OSS, error) {
	if cfg.Endpoint == "" || cfg.AccessKeyID == "" || cfg.AccessKeySecret == "" || cfg.BucketName == "" {
		return nil, fmt.Errorf("oss config incomplete: endpoint/access_key/bucket required")
	}
	// 签名版本:v1 兼容默认;v4 用于阿里云新账号(默认禁 V1),需同时给 Region。
	opts := make([]oss.ClientOption, 0, 1)
	if strings.EqualFold(cfg.SignatureVersion, "v4") {
		opts = append(opts, oss.AuthVersion(oss.AuthV4))
	}
	client, err := oss.New(cfg.Endpoint, cfg.AccessKeyID, cfg.AccessKeySecret, opts...)
	if err != nil {
		return nil, fmt.Errorf("create oss client: %w", err)
	}
	if cfg.Region != "" {
		client.SetRegion(cfg.Region)
	}
	bucket, err := client.Bucket(cfg.BucketName)
	if err != nil {
		return nil, fmt.Errorf("get oss public bucket %q: %w", cfg.BucketName, err)
	}

	var privateBucket *oss.Bucket
	if strings.TrimSpace(cfg.PrivateBucketName) != "" {
		privateBucket, err = client.Bucket(cfg.PrivateBucketName)
		if err != nil {
			return nil, fmt.Errorf("get oss private bucket %q: %w", cfg.PrivateBucketName, err)
		}
	}

	// 与 NewLocal 一致:扩展名 key 归一化为带点小写(与 filepath.Ext 输出对齐),
	// 否则 defaultAllowedTypes 的 "png"(无点)永远匹配不上 filepath.Ext 的 ".png"。
	allowedTypes := make(map[string]string, len(cfg.AllowedTypes))
	for ext, ct := range cfg.AllowedTypes {
		ext = strings.ToLower(strings.TrimSpace(ext))
		if !strings.HasPrefix(ext, ".") {
			ext = "." + ext
		}
		allowedTypes[ext] = strings.ToLower(ct)
	}

	return &OSS{
		client:              client,
		bucketName:          cfg.BucketName,
		endpoint:            cfg.Endpoint,
		bucket:              bucket,
		privateBucket:       privateBucket,
		customDomain:        strings.TrimSuffix(cfg.CustomDomain, "/"),
		privateCustomDomain: strings.TrimSuffix(cfg.PrivateCustomDomain, "/"),
		publicEntryBase:     strings.TrimRight(strings.TrimSpace(cfg.PublicEntryBase), "/"),
		maxBytes:            cfg.MaxBytes,
		allowedTypes:        allowedTypes,
		now:                 time.Now,
	}, nil
}

// Delete 实现 Uploader 接口:按 visibility 删除公共/私有桶中的对象。
// OSS DeleteObject 对不存在的 key 返回 2xx(幂等),无需先查询。
// 私有桶未配置时返回 ErrPrivateBucketDisabled。
func (s *OSS) Delete(objectKey string, visibility string) error {
	key := strings.TrimSpace(objectKey)
	if key == "" {
		return nil
	}
	b := s.privateBucket
	if visibility == VisibilityPublic {
		b = s.bucket
	}
	if b == nil {
		return ErrPrivateBucketDisabled
	}
	if err := b.DeleteObject(key); err != nil {
		return fmt.Errorf("delete oss object %q: %w", key, err)
	}
	return nil
}

// List 媒体库列举公共桶对象(ListObjectsV2,按 key 升序)。
func (s *OSS) List(prefix string, maxKeys int) ([]MediaObject, error) {
	if maxKeys <= 0 || maxKeys > 500 {
		maxKeys = 200
	}
	lsRes, err := s.bucket.ListObjectsV2(oss.Prefix(prefix), oss.MaxKeys(maxKeys))
	if err != nil {
		return nil, fmt.Errorf("list oss objects: %v", err)
	}
	list := make([]MediaObject, 0, len(lsRes.Objects))
	for _, obj := range lsRes.Objects {
		// 跳过伪目录占位对象(0 字节且以 / 结尾)
		if strings.HasSuffix(obj.Key, "/") {
			continue
		}
		list = append(list, MediaObject{
			Key:          obj.Key,
			Size:         obj.Size,
			LastModified: obj.LastModified,
		})
	}
	return list, nil
}

// Save 实现 Uploader 接口。校验文件 → 随机文件名 → 上传到 OSS → 返回 UploadedFile。
func (s *OSS) Save(file *multipart.FileHeader, folders ...string) (*UploadedFile, error) {
	if file == nil {
		return nil, ErrEmptyFile
	}
	if len(folders) > 1 {
		return nil, ErrInvalidFolder
	}

	// 文件校验(大小 + 扩展名 + MIME 嗅探)
	val, err := validateUpload(file, s.maxBytes, s.allowedTypes)
	if err != nil {
		return nil, err
	}

	// 解析目录(与 local 一致:空则按日期,否则校验合法性)
	folder := ""
	if len(folders) == 1 {
		folder = folders[0]
	}
	relativeFolder, err := s.resolveFolder(folder)
	if err != nil {
		return nil, err
	}

	// 随机文件名
	fileName, err := randomFileName(val.extension)
	if err != nil {
		return nil, err
	}
	relativePath := relativeFolder + "/" + fileName

	// 读取完整文件内容(直接从 multipart file 读,header 仅用于校验不写入)
	src, err := file.Open()
	if err != nil {
		return nil, fmt.Errorf("open upload file: %w", err)
	}
	defer src.Close()

	// 上传到公共桶(显式 public-read,确保直链可访问;inline 允许浏览器内联预览)。
	// 对象 ACL 分流:配置了 CDN/自定义域名 → 不设对象 ACL(继承桶 ACL,桶可整体切
	// private 并由 CDN 私有回源对外);未配置 → 显式 public-read(兼容桶私有 + 无
	// CDN + 依赖对象直链访问的开源/私有化部署)。
	objectKey := relativePath
	putOpts := []oss.Option{
		oss.ContentType(val.contentType),
		oss.ContentDisposition("inline"),
	}
	if s.customDomain == "" {
		putOpts = append(putOpts, oss.ObjectACL(oss.ACLPublicRead))
	}
	if err := s.bucket.PutObject(objectKey, src, putOpts...); err != nil {
		return nil, fmt.Errorf("upload to oss public bucket failed: %w", err)
	}

	// 拼接 URL
	url := s.PublicURL(objectKey)

	return &UploadedFile{
		OriginalName: file.Filename,
		FileName:     fileName,
		RelativePath: relativePath,
		URL:          url,
		Size:         file.Size,
		ContentType:  val.contentType,
		Visibility:   VisibilityPublic,
	}, nil
}

// SavePrivate 上传文件到私有桶(ACL private),返回的 URL 为 objectKey。
// 私有桶未配置时返回 ErrPrivateBucketDisabled。
func (s *OSS) SavePrivate(file *multipart.FileHeader, folders ...string) (*UploadedFile, error) {
	if s.privateBucket == nil {
		return nil, ErrPrivateBucketDisabled
	}
	if file == nil {
		return nil, ErrEmptyFile
	}
	if len(folders) > 1 {
		return nil, ErrInvalidFolder
	}

	val, err := validateUpload(file, s.maxBytes, s.allowedTypes)
	if err != nil {
		return nil, err
	}

	folder := ""
	if len(folders) == 1 {
		folder = folders[0]
	}
	relativeFolder, err := s.resolveFolder(folder)
	if err != nil {
		return nil, err
	}

	fileName, err := randomFileName(val.extension)
	if err != nil {
		return nil, err
	}
	relativePath := relativeFolder + "/" + fileName

	src, err := file.Open()
	if err != nil {
		return nil, fmt.Errorf("open upload file: %w", err)
	}
	defer src.Close()

	// 上传到私有桶(显式 private;attachment 触发下载而非内联,更安全)
	objectKey := relativePath
	if err := s.privateBucket.PutObject(objectKey, src,
		oss.ContentType(val.contentType),
		oss.ContentDisposition("attachment"),
		oss.ObjectACL(oss.ACLPrivate),
	); err != nil {
		return nil, fmt.Errorf("upload to oss private bucket failed: %w", err)
	}

	// 私有文件 URL 存 objectKey(非明文),调用方用 SignURL 取短期下载 URL。
	return &UploadedFile{
		OriginalName: file.Filename,
		FileName:     fileName,
		RelativePath: relativePath,
		URL:          relativePath,
		Size:         file.Size,
		ContentType:  val.contentType,
		Visibility:   VisibilityPrivate,
	}, nil
}

// SavePrivateBytes 把内存字节上传到私有桶(无需 multipart 包装),返回的 URL 为 objectKey。
// name 用于推断扩展名;contentType 留空则按扩展名白名单映射。私有桶未配置时返回 ErrPrivateBucketDisabled。
func (s *OSS) SavePrivateBytes(name string, data []byte, contentType string, folders ...string) (*UploadedFile, error) {
	if s.privateBucket == nil {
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

	extension := strings.ToLower(filepath.Ext(name))
	expectedContentType, allowed := s.allowedTypes[extension]
	if !allowed {
		return nil, fmt.Errorf("%w: extension %q", ErrInvalidFileType, extension)
	}
	mediaType := strings.TrimSpace(contentType)
	if mediaType == "" {
		mediaType = expectedContentType
	}

	folder := ""
	if len(folders) == 1 {
		folder = folders[0]
	}
	relativeFolder, err := s.resolveFolder(folder)
	if err != nil {
		return nil, err
	}

	fileName, err := randomFileName(extension)
	if err != nil {
		return nil, err
	}
	relativePath := relativeFolder + "/" + fileName

	objectKey := relativePath
	if err := s.privateBucket.PutObject(objectKey, bytes.NewReader(data),
		oss.ContentType(mediaType),
		oss.ContentDisposition("attachment"),
		oss.ObjectACL(oss.ACLPrivate),
	); err != nil {
		return nil, fmt.Errorf("upload to oss private bucket failed: %w", err)
	}

	return &UploadedFile{
		OriginalName: name,
		FileName:     fileName,
		RelativePath: relativePath,
		URL:          relativePath, // 私有文件存 objectKey
		Size:         int64(len(data)),
		ContentType:  mediaType,
		Visibility:   VisibilityPrivate,
	}, nil
}

// SaveBytes 实现 Uploader 接口:把内存字节上传到公共桶(无需 multipart 包装),
// 返回的 URL 可直链/CDN 访问。name 用于推断扩展名;contentType 留空则按
// 扩展名白名单映射。适用于代码生成的文件(如 GEO 产线下载的视频成片)。
func (s *OSS) SaveBytes(name string, data []byte, contentType string, folders ...string) (*UploadedFile, error) {
	if len(data) == 0 {
		return nil, ErrEmptyFile
	}
	if int64(len(data)) > s.maxBytes {
		return nil, ErrFileTooLarge
	}
	if len(folders) > 1 {
		return nil, ErrInvalidFolder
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

	folder := ""
	if len(folders) == 1 {
		folder = folders[0]
	}
	relativeFolder, err := s.resolveFolder(folder)
	if err != nil {
		return nil, err
	}

	fileName, err := randomFileName(extension)
	if err != nil {
		return nil, err
	}
	relativePath := relativeFolder + "/" + fileName

	objectKey := relativePath
	putOpts := []oss.Option{
		oss.ContentType(mediaType),
		oss.ContentDisposition("inline"),
	}
	if s.customDomain == "" {
		putOpts = append(putOpts, oss.ObjectACL(oss.ACLPublicRead))
	}
	if err := s.bucket.PutObject(objectKey, bytes.NewReader(data), putOpts...); err != nil {
		return nil, fmt.Errorf("upload to oss public bucket failed: %w", err)
	}

	return &UploadedFile{
		OriginalName: name,
		FileName:     fileName,
		RelativePath: relativePath,
		URL:          s.PublicURL(objectKey),
		Size:         int64(len(data)),
		ContentType:  mediaType,
		Visibility:   VisibilityPublic,
	}, nil
}

// SignURL 为私有桶文件生成阿里云预签名 GET URL(带过期时间)。
func (s *OSS) SignURL(objectKey string, ttl time.Duration) (string, error) {
	if s.privateBucket == nil {
		return "", ErrPrivateBucketDisabled
	}
	url, err := s.privateBucket.SignURL(objectKey, oss.HTTPGet, int64(ttl.Seconds()))
	if err != nil {
		return "", fmt.Errorf("sign oss private get url: %w", err)
	}
	return url, nil
}

// PublicURL 实现 Uploader 接口:公共对象对外地址统一出口(P-S2)。
// 优先 CDN/自定义域名直链;其次应用稳定入口(/api/file/pub,域名恒为应用自身);
// 两者都未配置才兜底厂商源站域名(保存存储配置时前端会提示补齐)。
func (s *OSS) PublicURL(objectKey string) string {
	key := strings.TrimPrefix(strings.TrimSpace(objectKey), "/")
	if key == "" {
		return ""
	}
	if s.customDomain != "" {
		return s.customDomain + "/" + key
	}
	if s.publicEntryBase != "" {
		return PublicEntryURL(s.publicEntryBase, key)
	}
	return s.originURL(key)
}

// originURL 拼公共桶默认源站域名(最后兜底): https://{bucket}.{endpoint}/{key}。
func (s *OSS) originURL(objectKey string) string {
	host := strings.TrimPrefix(strings.TrimPrefix(s.bucket.Client.Config.Endpoint, "https://"), "http://")
	host = strings.TrimSuffix(host, "/")
	return fmt.Sprintf("https://%s.%s/%s", s.bucket.BucketName, host, objectKey)
}

// resolveFolder 与 Local 逻辑一致(日期目录或自定义目录校验)。
func (s *OSS) resolveFolder(folder string) (string, error) {
	if strings.TrimSpace(folder) == "" {
		return s.now().Format("2006/01/02"), nil
	}
	normalized := strings.ReplaceAll(strings.TrimSpace(folder), `\`, "/")
	if strings.HasPrefix(normalized, "/") {
		return "", ErrInvalidFolder
	}
	normalized = strings.Trim(normalized, "/")
	if normalized == "" {
		return "", ErrInvalidFolder
	}
	for _, segment := range strings.Split(normalized, "/") {
		if !folderSegmentPattern.MatchString(segment) {
			return "", ErrInvalidFolder
		}
	}
	return normalized, nil
}
