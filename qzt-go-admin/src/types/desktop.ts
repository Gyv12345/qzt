/**
 * 桌面设备配对契约(AI Workspace P1,/desktop/*,provider 侧,与 sys_oauth_config 无关)。
 */

/** 配对事务详情(GET /desktop/auth/device/txn/:userCode,授权页展示) */
export interface DesktopTxnView {
  user_code: string
  device_name: string
  platform: string
  client_version: string
  /** pending/authorized/denied/consumed/expired */
  status: string
  expires_at: string
}

/** 设备档案(GET /desktop/devices) */
export interface DesktopDevice {
  id: number
  user_id: number
  name: string
  platform: string
  client_version: string
  /** active/revoked */
  status: string
  last_seen_at: string | null
  revoked_at: string | null
  created_at: string
}

/** 发起配对响应(桌面端用;admin 侧不出) */
export interface DesktopPairing {
  device_code: string
  user_code: string
  verify_path: string
  interval_sec: number
  expires_in_sec: number
}

/** 轮询结果(桌面端用) */
export interface DesktopPollResult {
  /** authorization_pending/denied/expired/success */
  status: string
  access_token?: string
  refresh_token?: string
  access_expire_sec?: number
  nickname?: string
  device_name?: string
}
