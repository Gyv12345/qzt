package wxcrypt

import (
	"strings"
	"testing"
)

// TestSign 排序拼接 sha1（确定性：参数顺序无关）。
func TestSign(t *testing.T) {
	a := Sign("QDG6eK", "1409659813", "26k0esAr9x4")
	b := Sign("QDG6eK", "1409659813", "26k0esAr9x4", "")
	if a != b {
		t.Fatalf("extra 空串应等价: %s vs %s", a, b)
	}
	// 带 encrypt 参数的 POST 签名与 GET 不同
	c := Sign("QDG6eK", "1409659813", "26k0esAr9x4", "ENCRYPTED")
	if c == a {
		t.Fatal("POST 签名不应等于 GET 签名")
	}
	if len(a) != 40 {
		t.Fatalf("sha1 hex 应 40 字符: %s", a)
	}
}

// TestVerifyGet GET 接入验证。
func TestVerifyGet(t *testing.T) {
	token, ts, nonce := "tok123", "1700000000", "abc"
	sig := Sign(token, ts, nonce)
	if !VerifyGet(token, sig, ts, nonce) {
		t.Fatal("正确签名应通过")
	}
	if VerifyGet(token, sig+"0", ts, nonce) {
		t.Fatal("篡改签名不应通过")
	}
}

// TestAESKey EncodingAESKey 派生。
func TestAESKey(t *testing.T) {
	if _, err := AESKey("short"); err == nil {
		t.Fatal("43 字符校验失效")
	}
	// 43 字符合法字符（base64 字母表）：'A'*43
	key, err := AESKey(strings.Repeat("A", 43))
	if err != nil {
		t.Fatalf("合法 key 报错: %v", err)
	}
	if len(key) != 32 {
		t.Fatalf("key 长度 %d", len(key))
	}
}

// TestRoundTrip 加密→解密 round-trip：明文 XML 原样还原、receiveid 还原。
func TestRoundTrip(t *testing.T) {
	key, err := AESKey("jW0Uhq0NpXuebqwW/nB0byLwZooC4hQqPnPuB64Es2Z") // 官方示例格式的 43 字符 key
	if err != nil {
		t.Fatal(err)
	}
	plain := "<xml><ToUserName><![CDATA[wx2c2766bf819bf6c1]]></ToUserName><Content><![CDATA[this is a test]]></Content></xml>"
	receiveID := "wx2c2766bf819bf6c1"

	enc, err := Encrypt(plain, receiveID, key)
	if err != nil {
		t.Fatalf("encrypt: %v", err)
	}
	gotPlain, gotID, err := Decrypt(enc, key)
	if err != nil {
		t.Fatalf("decrypt: %v", err)
	}
	if gotPlain != plain {
		t.Fatalf("round-trip 明文不符:\n got: %s\nwant: %s", gotPlain, plain)
	}
	if gotID != receiveID {
		t.Fatalf("receiveid 不符: %s", gotID)
	}

	// 中文正文
	plainCN := "<xml><Content><![CDATA[你好，行简！emoji 🙂]]></Content></xml>"
	enc2, _ := Encrypt(plainCN, "mp-appid", key)
	p2, id2, err := Decrypt(enc2, key)
	if err != nil || p2 != plainCN || id2 != "mp-appid" {
		t.Fatalf("中文 round-trip 失败: %v %s %s", err, p2, id2)
	}
}

// TestDecryptTampered 篡改密文应报错。
func TestDecryptTampered(t *testing.T) {
	key, _ := AESKey(strings.Repeat("B", 43))
	enc, _ := Encrypt("<xml/>", "appid", key)
	// 篡改 base64 中间字符
	mid := []byte(enc)
	if mid[len(mid)/2] == 'A' {
		mid[len(mid)/2] = 'B'
	} else {
		mid[len(mid)/2] = 'A'
	}
	_, _, err := Decrypt(string(mid), key)
	if err == nil {
		t.Fatal("篡改密文应解密失败")
	}
}

// TestTextReply 被动回复 XML 结构与 CDATA 转义。
func TestTextReply(t *testing.T) {
	r := TextReply("openid1", "gh_account", "你好 ]]> 特殊")
	for _, want := range []string{"<ToUserName><![CDATA[openid1]]></ToUserName>", "<MsgType><![CDATA[text]]></MsgType>"} {
		if !strings.Contains(r, want) {
			t.Fatalf("缺少 %s: %s", want, r)
		}
	}
	if strings.Contains(r, "]]> 特殊") && strings.Contains(r, "<Content><![CDATA[你好 ]]>") {
		t.Fatal("CDATA 未转义")
	}
}
