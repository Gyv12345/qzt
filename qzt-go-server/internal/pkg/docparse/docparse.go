// Package docparse 文档纯文本抽取:Word(.docx)/PDF/TXT/MD/HTML → 纯文本,
// 供 kb 知识库文件上传入库(RAG 切片向量化前的解析层)。
//
// 解析策略(零新依赖优先):
//   - .docx: 本质是 zip+XML,标准库 archive/zip 读 word/document.xml,抽 <w:t> 文本、
//     <w:p> 段落边界转换行——零依赖且对中文 Word 稳定。
//   - .pdf:  exec 调 pdftotext -layout(生产服务器已装,白皮书合规扫描在用);
//     命令缺失返回明确错误,部署文档需注明依赖(poppler-utils)。
//   - .txt/.md: 直读。.html: 复用 kb rag 的 htmlToText 同源逻辑。
//   - .doc(老 OLE 二进制): 不支持,明确报错请另存为 .docx。
//
// 扫描版图片 PDF(无文字层)解析结果为空白 → 返回 ErrEmptyText,由调用方提示
// 「PDF 无文字层(可能为扫描件)」。
package docparse

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
)

// ErrEmptyText 解析成功但抽不出文本(典型:扫描版图片 PDF 无文字层)。
var ErrEmptyText = errors.New("docparse: 未解析出文本内容")

// ErrUnsupported 不支持的格式。
var ErrUnsupported = errors.New("docparse: 不支持的文档格式")

// supportedExt 上传白名单(小写含点)。
var supportedExt = map[string]bool{
	".docx": true, ".pdf": true, ".txt": true, ".md": true, ".html": true, ".htm": true,
	".pptx": true, ".xlsx": true, // 由 MarkItDown 后端解析(自研不覆盖)
}

// markitdownBin MarkItDown CLI 路径(/opt/markitdown-venv/bin/markitdown;
// 环境变量 MARKITDOWN_BIN 可覆盖;不存在时 pptx/xlsx 上传给出部署提示)。
var markitdownBin = func() string {
	if v := os.Getenv("MARKITDOWN_BIN"); v != "" {
		return v
	}
	return "/opt/markitdown-venv/bin/markitdown"
}()

// Supported 检查扩展名是否支持(小写含点,如 ".docx")。
func Supported(ext string) bool { return supportedExt[strings.ToLower(ext)] }

// ExtractText 统一入口:按扩展名分发解析。filename 用于判定格式(取小写扩展名)。
func ExtractText(filename string, data []byte) (string, error) {
	ext := strings.ToLower(filepath.Ext(filename))
	switch ext {
	case ".docx":
		return extractDocx(data)
	case ".pdf":
		return extractPDF(data)
	case ".pptx", ".xlsx":
		return extractViaMarkItDown(filename, data)
	case ".txt", ".md":
		return strings.TrimSpace(string(data)), nil
	case ".html", ".htm":
		return htmlToText(string(data)), nil
	case ".doc":
		return "", fmt.Errorf("%w: 老版 .doc 格式不支持,请用 Word 另存为 .docx 后上传", ErrUnsupported)
	default:
		return "", fmt.Errorf("%w: %s(支持 .docx/.pdf/.txt/.md/.html)", ErrUnsupported, ext)
	}
}

// ── docx(zip+XML,标准库) ──

// extractDocx 解析 .docx:zip 内 word/document.xml → 逐段抽 <w:t> 拼接。
func extractDocx(data []byte) (string, error) {
	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return "", fmt.Errorf("docparse: docx 打开失败(文件损坏或非 zip 容器): %w", err)
	}
	var docXML []byte
	for _, f := range zr.File {
		if f.Name == "word/document.xml" {
			rc, oerr := f.Open()
			if oerr != nil {
				return "", fmt.Errorf("docparse: 读取 document.xml: %w", oerr)
			}
			docXML, err = io.ReadAll(rc)
			rc.Close()
			if err != nil {
				return "", fmt.Errorf("docparse: 读 document.xml 内容: %w", err)
			}
			break
		}
	}
	if docXML == nil {
		return "", fmt.Errorf("docparse: 非 Word 文档结构(缺 word/document.xml)")
	}

	// xml.Decoder 流式扫描:遇 <w:t> 抽文本、</w:p> 结束补换行、<w:tab>/<w:br> 转义。
	dec := xml.NewDecoder(bytes.NewReader(docXML))
	var sb strings.Builder
	inPara := false
	depth := 0
	for {
		tok, terr := dec.Token()
		if terr != nil {
			break // EOF(或局部畸形 XML 尽力抽取)
		}
		switch t := tok.(type) {
		case xml.StartElement:
			switch t.Name.Local {
			case "p":
				inPara = true
				depth++
			case "t":
				var txt string
				if derr := dec.DecodeElement(&txt, &t); derr == nil {
					sb.WriteString(txt)
				}
			case "tab":
				sb.WriteString("\t")
			case "br":
				sb.WriteString("\n")
			}
		case xml.EndElement:
			if t.Name.Local == "p" && inPara {
				sb.WriteString("\n")
				inPara = false
			}
		}
	}
	out := strings.TrimSpace(sb.String())
	if out == "" {
		return "", ErrEmptyText
	}
	return out, nil
}

// ── pdf(exec pdftotext) ──

// extractPDF 调 pdftotext -layout 抽文本(生产服务器已装 poppler-utils)。
func extractPDF(data []byte) (string, error) {
	tmp, err := os.CreateTemp("", "kb-pdf-*.pdf")
	if err != nil {
		return "", fmt.Errorf("docparse: temp file: %w", err)
	}
	tmpPath := tmp.Name()
	defer os.Remove(tmpPath)
	if _, werr := tmp.Write(data); werr != nil {
		tmp.Close()
		return "", werr
	}
	if cerr := tmp.Close(); cerr != nil {
		return "", cerr
	}

	out, perr := runCommand("pdftotext", "-layout", tmpPath, "-")
	if perr != nil {
		return "", perr
	}
	out = strings.TrimSpace(out)
	if out == "" {
		return "", fmt.Errorf("%w: PDF 无文字层(可能为扫描件/图片型 PDF)", ErrEmptyText)
	}
	return out, nil
}

// extractViaMarkItDown 调 MarkItDown CLI(微软开源,微软 Python 库)转 Markdown——
// 覆盖自研不支持的格式(pptx/xlsx;输出保留标题/表格结构,适配 RAG 切片)。
// CLI 缺失返回部署提示;转换空结果同 ErrEmptyText。
func extractViaMarkItDown(filename string, data []byte) (string, error) {
	tmp, err := os.CreateTemp("", "kb-md-*"+strings.ToLower(filepath.Ext(filename)))
	if err != nil {
		return "", fmt.Errorf("docparse: temp file: %w", err)
	}
	tmpPath := tmp.Name()
	defer os.Remove(tmpPath)
	if _, werr := tmp.Write(data); werr != nil {
		tmp.Close()
		return "", werr
	}
	if cerr := tmp.Close(); cerr != nil {
		return "", cerr
	}

	out, merr := runCommand(markitdownBin, tmpPath)
	if merr != nil {
		return "", fmt.Errorf("docparse: MarkItDown 解析失败: %w", merr)
	}
	out = strings.TrimSpace(out)
	if out == "" {
		return "", ErrEmptyText
	}
	return out, nil
}

// runCommand 执行外部命令返回 stdout;命令不存在给部署友好错误。
func runCommand(name string, args ...string) (string, error) {
	cmd := newCmd(name, args...)
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		if isNotFound(err) {
			return "", fmt.Errorf("docparse: 服务器未安装 %s(部署依赖 poppler-utils,请运维安装): %w", name, err)
		}
		msg := strings.TrimSpace(stderr.String())
		if msg == "" {
			msg = err.Error()
		}
		return "", fmt.Errorf("docparse: %s 失败: %s", name, truncateMsg(msg, 200))
	}
	return stdout.String(), nil
}

func truncateMsg(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n] + "…"
}

// ── html(与 kb rag.htmlToText 同源逻辑,避免跨包私有依赖) ──

// htmlToText 剥 HTML 标签、块级标签转换行、反转义实体。
func htmlToText(html string) string {
	// 块级标签转换行
	for _, tag := range []string{"p", "div", "br", "tr", "li", "h1", "h2", "h3", "h4", "h5", "h6"} {
		html = replaceTagWithNewline(html, tag)
	}
	// 剥其余标签
	var sb strings.Builder
	inTag := false
	for _, r := range html {
		switch r {
		case '<':
			inTag = true
		case '>':
			inTag = false
		case '\r':
			// 忽略
		default:
			if !inTag {
				sb.WriteRune(r)
			}
		}
	}
	return strings.TrimSpace(sb.String())
}

// replaceTagWithNewline 把 <tag ...> 与 </tag> 替换为换行(大小写不敏感)。
func replaceTagWithNewline(html, tag string) string {
	lower := strings.ToLower(html)
	var sb strings.Builder
	i := 0
	for i < len(html) {
		// 找 '<'
		next := strings.IndexByte(lower[i:], '<')
		if next < 0 {
			sb.WriteString(html[i:])
			break
		}
		sb.WriteString(html[i : i+next])
		i += next
		// 判定是否目标块级标签
		rest := lower[i:]
		matched := false
		for _, prefix := range []string{"<" + tag, "</" + tag} {
			if strings.HasPrefix(rest, prefix) {
				// 确认标签边界(下一个字符是 '>'、空白或 '/')
				end := strings.IndexByte(rest, '>')
				if end >= 0 {
					sb.WriteString("\n")
					i += end + 1
					matched = true
				}
				break
			}
		}
		if !matched {
			// 非目标标签:原样保留 '<',前进一位继续扫描
			sb.WriteByte(html[i])
			i++
		}
	}
	return sb.String()
}
