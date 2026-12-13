package wxcrypt

import (
	"crypto/rand"
	"time"
)

// randRead crypto/rand 封装（失败即 panic——系统熵源故障属启动级问题）。
func randRead(b []byte) {
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
}

func timeNow() int64 { return time.Now().Unix() }
