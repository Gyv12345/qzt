// Package wxcrypt 微信公众平台的回调加解密三件套（公众号与企微同协议）：
//
//  1. GET 接入验证：signature = sha1(lexsort(token, timestamp, nonce))，原样回 echostr
//  2. POST 消息解密（安全模式）：msg_signature = sha1(lexsort(token, timestamp, nonce, encrypt))
//     密文 = Base64(AES-256-CBC( 16字节随机 + 4字节msg_len(网络序) + msg + receiveid ))
//     AES key = Base64Decode(EncodingAESKey + "=")，IV = key 前 16 字节，PKCS7 填充（块长 32）
//  3. 安全模式下被动回复也须加密（同 2 的格式）
//
// 协议见官方文档「加解密方案」。实现不依赖官方 demo 库，round-trip 测试保证正确性。
package wxcrypt

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/sha1"
	"encoding/base64"
	"encoding/binary"
	"errors"
	"fmt"
	"sort"
	"strings"
)

// blockPKCS7 微信协议 PKCS7 块长固定 32。
const blockPKCS7 = 32

// ErrSign 签名不符。
var ErrSign = errors.New("wxcrypt: signature mismatch")

// ErrDecrypt 解密失败（密文格式/AES/padding）。
var ErrDecrypt = errors.New("wxcrypt: decrypt failed")

// Sign 计算微信回调签名：参数按字典序排序后拼接取 sha1。
func Sign(token, timestamp, nonce string, extra ...string) string {
	parts := append([]string{token, timestamp, nonce}, extra...)
	sort.Strings(parts)
	h := sha1.Sum([]byte(strings.Join(parts, "")))
	return fmt.Sprintf("%x", h)
}

// VerifyGet GET 接入验证：签名比对。
func VerifyGet(token, signature, timestamp, nonce string) bool {
	return Sign(token, timestamp, nonce) == signature
}

// AESKey 从 43 字符 EncodingAESKey 派生 32 字节 AES 密钥。
func AESKey(encodingAESKey string) ([]byte, error) {
	if len(encodingAESKey) != 43 {
		return nil, fmt.Errorf("wxcrypt: EncodingAESKey 必须 43 字符，当前 %d", len(encodingAESKey))
	}
	key, err := base64.StdEncoding.DecodeString(encodingAESKey + "=")
	if err != nil {
		return nil, fmt.Errorf("wxcrypt: EncodingAESKey base64 解码失败: %w", err)
	}
	if len(key) != 32 {
		return nil, fmt.Errorf("wxcrypt: 派生密钥须 32 字节，当前 %d", len(key))
	}
	return key, nil
}

// Decrypt 解密安全模式消息体。返回 (明文XML, receiveid, error)。
func Decrypt(encryptedB64 string, aesKey []byte) (string, string, error) {
	cipherText, err := base64.StdEncoding.DecodeString(encryptedB64)
	if err != nil {
		return "", "", fmt.Errorf("%w: base64: %v", ErrDecrypt, err)
	}
	if len(cipherText) < aes.BlockSize || len(cipherText)%aes.BlockSize != 0 {
		return "", "", fmt.Errorf("%w: 密文长度 %d 非法", ErrDecrypt, len(cipherText))
	}
	block, err := aes.NewCipher(aesKey)
	if err != nil {
		return "", "", fmt.Errorf("%w: new cipher: %v", ErrDecrypt, err)
	}
	// 微信协议 IV = AES key 前 16 字节
	iv := aesKey[:aes.BlockSize]
	plain := make([]byte, len(cipherText))
	cipher.NewCBCDecrypter(block, iv).CryptBlocks(plain, cipherText)

	// 去 PKCS7 填充（块长 32）
	if last := int(plain[len(plain)-1]); last < 1 || last > blockPKCS7 || last > len(plain) {
		return "", "", fmt.Errorf("%w: padding 非法: %d", ErrDecrypt, plain[len(plain)-1])
	} else {
		plain = plain[:len(plain)-last]
	}
	// 明文结构: 16字节随机 + 4字节msg_len(网络序) + msg + receiveid
	if len(plain) < 20 {
		return "", "", fmt.Errorf("%w: 明文过短: %d", ErrDecrypt, len(plain))
	}
	msgLen := binary.BigEndian.Uint32(plain[16:20])
	if int(msgLen)+20 > len(plain) {
		return "", "", fmt.Errorf("%w: msg_len %d 越界", ErrDecrypt, msgLen)
	}
	return string(plain[20 : 20+msgLen]), string(plain[20+msgLen:]), nil
}

// Encrypt 加密安全模式回复体。返回 Base64 密文。
func Encrypt(plainXML, receiveID string, aesKey []byte) (string, error) {
	msg := []byte(plainXML)
	// 16字节随机（来源确定性要求不高，用 crypto/rand 在 randomBytes 内）+ 4字节长度 + msg + receiveid
	buf := make([]byte, 0, 16+4+len(msg)+len(receiveID))
	buf = append(buf, randomBytes(16)...)
	var lenBytes [4]byte
	binary.BigEndian.PutUint32(lenBytes[:], uint32(len(msg)))
	buf = append(buf, lenBytes[:]...)
	buf = append(buf, msg...)
	buf = append(buf, []byte(receiveID)...)

	// PKCS7 填充（块长 32）
	pad := blockPKCS7 - len(buf)%blockPKCS7
	for i := 0; i < pad; i++ {
		buf = append(buf, byte(pad))
	}

	block, err := aes.NewCipher(aesKey)
	if err != nil {
		return "", fmt.Errorf("wxcrypt: new cipher: %w", err)
	}
	iv := aesKey[:aes.BlockSize]
	out := make([]byte, len(buf))
	cipher.NewCBCEncrypter(block, iv).CryptBlocks(out, buf)
	return base64.StdEncoding.EncodeToString(out), nil
}

// ReplyEnvelope 安全模式回复信封：把加密密文包成 XML。
func ReplyEnvelope(encryptedB64, timestamp, nonce, msgSignature string) string {
	return "<xml>" +
		"<Encrypt><![CDATA[" + encryptedB64 + "]]></Encrypt>" +
		"<MsgSignature><![CDATA[" + msgSignature + "]]></MsgSignature>" +
		"<TimeStamp>" + timestamp + "</TimeStamp>" +
		"<Nonce><![CDATA[" + nonce + "]]></Nonce>" +
		"</xml>"
}

// VerifyPost POST 消息签名验证（安全模式）。
func VerifyPost(token, msgSignature, timestamp, nonce, encryptedB64 string) bool {
	return Sign(token, timestamp, nonce, encryptedB64) == msgSignature
}

// TextReply 构造被动回复文本消息 XML（明文模式直接用；安全模式须再走 Encrypt）。
func TextReply(toUserName, fromUserName, content string) string {
	return "<xml>" +
		"<ToUserName><![CDATA[" + toUserName + "]]></ToUserName>" +
		"<FromUserName><![CDATA[" + fromUserName + "]]></FromUserName>" +
		"<CreateTime>" + fmt.Sprintf("%d", timeNow()) + "</CreateTime>" +
		"<MsgType><![CDATA[text]]></MsgType>" +
		"<Content><![CDATA[" + xmlEscape(content) + "]]></Content>" +
		"</xml>"
}

// SuccessReply 空串应答（微信协议：不需要回复时返回 success，防止「该公众号暂时无法提供服务」）。
const SuccessReply = "success"

// xmlEscape CDATA 内出现 ]]> 时转义（微信消息正文极少见，防破坏结构）。
func xmlEscape(s string) string {
	return strings.ReplaceAll(s, "]]>", "]]]]><![CDATA[>")
}

// randomBytes 密码学随机。
func randomBytes(n int) []byte {
	b := make([]byte, n)
	randRead(b)
	return b
}
