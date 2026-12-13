package aibot

// connector.go 连接器实例 repository(同类型多实例;回调按 appid 匹配)。

import (
	"context"
	"time"

	aibotmodel "qzt-go-server/internal/model/aibot"
	"qzt-go-server/internal/repository"
)

// ConnectorRepo 连接器 repository。
type ConnectorRepo struct {
	repository.BaseRepo[aibotmodel.Connector]
}

func NewConnectorRepo() *ConnectorRepo { return &ConnectorRepo{} }

// ListByType 按类型列实例(倒序)。
func (r *ConnectorRepo) ListByType(ctx context.Context, typ string) ([]aibotmodel.Connector, error) {
	var list []aibotmodel.Connector
	db := repoDB(ctx).Model(&aibotmodel.Connector{})
	if typ != "" {
		db = db.Where("type = ?", typ)
	}
	err := db.Order("id DESC").Find(&list).Error
	return list, err
}

// ListEnabledByType 按类型取启用实例。
func (r *ConnectorRepo) ListEnabledByType(ctx context.Context, typ string) ([]aibotmodel.Connector, error) {
	var list []aibotmodel.Connector
	err := repoDB(ctx).Where("type = ? AND enabled = 1", typ).Find(&list).Error
	return list, err
}

// GetByAppID 按 appid(或 corpid)取启用实例(回调路由依据;同 appid 多实例取最新)。
func (r *ConnectorRepo) GetByAppID(ctx context.Context, typ, appID string) (*aibotmodel.Connector, error) {
	var c aibotmodel.Connector
	err := repoDB(ctx).Where("type = ? AND app_id = ? AND enabled = 1", typ, appID).
		Order("id DESC").First(&c).Error
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// TouchOK 更新最近成功收发时间(状态派生依据;消息收发成功后调用)。
func (r *ConnectorRepo) TouchOK(ctx context.Context, id uint) error {
	return repoDB(ctx).Model(&aibotmodel.Connector{}).Where("id = ?", id).
		Update("last_ok_at", time.Now().Unix()).Error
}
