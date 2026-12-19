package videogen

// settings.go 视频生成配置:运行参数存 sys_config(「参数配置」页可改),
// api_key 走 .env 的 VIDEOGEN_API_KEY(替代原 config.videogen 分节,2026-12-17 迁入)。

import (
	"context"
	"os"

	"qzt-go-server/internal/pkg/setting"
)

// Config 视频生成配置。
type Config struct {
	Provider        string
	BaseURL         string
	APIKey          string
	Model           string
	Resolution      string
	DurationSeconds int
	Ratio           string
}

// LoadConfig 从 sys_config + 环境变量装配(缺省值与迁移前 yaml 一致)。
func LoadConfig(ctx context.Context) Config {
	return Config{
		Provider:        setting.Str(ctx, "videogen.provider", "ark"),
		BaseURL:         setting.Str(ctx, "videogen.base_url", "https://ark.cn-beijing.volces.com/api/v3"),
		APIKey:          os.Getenv("VIDEOGEN_API_KEY"),
		Model:           setting.Str(ctx, "videogen.model", "doubao-seedance-1-0-lite-t2v-250428"),
		Resolution:      setting.Str(ctx, "videogen.resolution", "720p"),
		DurationSeconds: setting.Int(ctx, "videogen.duration_seconds", 5),
		Ratio:           setting.Str(ctx, "videogen.ratio", "16:9"),
	}
}
