package docparse

// cmd.go 外部命令执行辅助。

import (
	"os/exec"
	"strings"
)

func newCmd(name string, args ...string) *exec.Cmd { return exec.Command(name, args...) }

// isNotFound 判定命令/可执行文件不存在(exec.Error=找不到命令本体;ENOENT=路径不存在)。
func isNotFound(err error) bool {
	if err == nil {
		return false
	}
	if _, ok := err.(*exec.ExitError); ok {
		return false // 命令存在但执行失败
	}
	if _, ok := err.(*exec.Error); ok {
		return true
	}
	return strings.Contains(err.Error(), "executable file not found")
}
