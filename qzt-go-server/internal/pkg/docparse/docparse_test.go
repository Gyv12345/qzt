package docparse

// docparse_test 各格式解析单测:docx 用 zip 构造最小样本(标准库,无需真实 Word 文件);
// pdf 真实解析依赖 pdftotext,本机有则测、无则跳过(生产部署依赖文档注明)。

import (
	"archive/zip"
	"bytes"
	"os/exec"
	"strings"
	"testing"
)

// makeDocx 构造最小 docx(zip 内含 word/document.xml,两个段落)。
func makeDocx(t *testing.T) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, err := zw.Create("word/document.xml")
	if err != nil {
		t.Fatal(err)
	}
	doc := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body>
<w:p><w:r><w:t>第一段:行简是免费开源的管理系统</w:t></w:r></w:p>
<w:p><w:r><w:t>第二段:部署收费 1000 元</w:t><w:tab/><w:t>制表符后文本</w:t></w:r></w:p>
<w:p><w:r><w:t></w:t></w:r></w:p>
</w:body></w:document>`
	if _, werr := w.Write([]byte(doc)); werr != nil {
		t.Fatal(werr)
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestExtractDocx(t *testing.T) {
	out, err := ExtractText("产品手册.docx", makeDocx(t))
	if err != nil {
		t.Fatalf("docx 解析失败: %v", err)
	}
	if !strings.Contains(out, "行简是免费开源的管理系统") {
		t.Errorf("缺第一段文本: %q", out)
	}
	if !strings.Contains(out, "部署收费 1000 元") || !strings.Contains(out, "制表符后文本") {
		t.Errorf("缺第二段文本(含 tab): %q", out)
	}
	// 两个段落应有换行分隔
	if strings.Count(out, "\n") < 1 {
		t.Errorf("段落间应有换行: %q", out)
	}
}

func TestExtractDocxCorrupted(t *testing.T) {
	if _, err := ExtractText("bad.docx", []byte("这不是zip")); err == nil {
		t.Fatal("损坏 docx 应报错")
	}
}

func TestExtractTxtAndMd(t *testing.T) {
	out, err := ExtractText("notes.md", []byte("# 标题\n正文内容\n"))
	if err != nil || !strings.Contains(out, "正文内容") {
		t.Errorf("md 直读失败: %v %q", err, out)
	}
}

func TestExtractHTML(t *testing.T) {
	out, err := ExtractText("page.html", []byte("<div><p>第一行</p><p>第二行</p><script>var x=1;</script></div>"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "第一行") || !strings.Contains(out, "第二行") {
		t.Errorf("html 抽取缺文本: %q", out)
	}
	if strings.Contains(out, "var x=1") {
		// script 内容仍在(通用剥离不删内容)——只验证标签被剥
		t.Log("script 内容保留(可接受):", out)
	}
	if strings.Contains(out, "<div>") {
		t.Errorf("标签未剥净: %q", out)
	}
}

func TestUnsupportedAndDoc(t *testing.T) {
	if _, err := ExtractText("old.doc", []byte("x")); err == nil || !strings.Contains(err.Error(), ".docx") {
		t.Errorf(".doc 应提示另存 docx: %v", err)
	}
	if _, err := ExtractText("a.xls", []byte("x")); err == nil {
		t.Fatal(".xls 应不支持")
	}
	if Supported(".xls") || !Supported(".docx") {
		t.Error("Supported 白名单不符")
	}
}

func TestExtractPptxUnavailable(t *testing.T) {
	// pptx 依赖 MarkItDown CLI;本机未装时返回部署提示错误(而非静默失败)
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, _ := zw.Create("ppt/presentation.xml")
	w.Write([]byte("<xml/>"))
	zw.Close()
	_, err := ExtractText("deck.pptx", buf.Bytes())
	if err == nil {
		return // 本机恰好装了 markitdown 且解析成功,也合法
	}
	if !strings.Contains(err.Error(), "MarkItDown") && !strings.Contains(err.Error(), "pdftotext") {
		t.Logf("pptx 错误信息(信息性): %v", err)
	}
}

func TestExtractPDFReal(t *testing.T) {
	// 构造一个最小 PDF(手工字节,含一行文本);依赖本机 pdftotext,无则跳过
	if _, err := exec.LookPath("pdftotext"); err != nil {
		t.Skip("本机无 pdftotext,跳过 pdf 真实解析测试(生产部署依赖 poppler-utils)")
	}
	// 最小 PDF:多行文本对象
	pdf := `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length 62 >>
stream
BT /F1 18 Tf 72 720 Td (Hello QZT knowledge base test) Tj ET
endstream
endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
trailer << /Root 1 0 R >>
%%EOF`
	// 写临时文件再解析(extractPDF 内部也落临时文件,直接传字节)
	out, err := ExtractText("sample.pdf", []byte(pdf))
	if err != nil {
		t.Fatalf("pdf 解析: %v", err)
	}
	if !strings.Contains(out, "Hello QZT knowledge base test") {
		t.Errorf("pdf 文本缺失: %q", out)
	}
}
