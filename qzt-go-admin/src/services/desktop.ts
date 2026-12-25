import request from '../utils/request'
import type { DesktopDevice, DesktopPairing, DesktopPollResult, DesktopTxnView } from '../types/desktop'

// 桌面设备配对服务(AI Workspace P1,/desktop/*)。
// device/code 与 device/token 为桌面端专用(此处封装仅用于类型共享与本地联调);
// admin 侧实际调用:授权页(txn 详情/确认/拒绝)+设备管理页(列表/撤销)。

export const desktopCreatePairing = (body: {
  device_name: string
  platform: string
  client_version: string
}): Promise<DesktopPairing> =>
  request.post<unknown, DesktopPairing>('/desktop/auth/device/code', body, { silent: true })

export const desktopPollToken = (deviceCode: string): Promise<DesktopPollResult> =>
  request.post<unknown, DesktopPollResult>(
    '/desktop/auth/device/token',
    { device_code: deviceCode },
    { silent: true, timeout: 15000 },
  )

export const desktopTxnDetail = (userCode: string): Promise<DesktopTxnView> =>
  request.get<unknown, DesktopTxnView>(`/desktop/auth/device/txn/${userCode}`, { silent: true })

export const desktopAuthorizeTxn = (userCode: string): Promise<null> =>
  request.post<unknown, null>(`/desktop/auth/device/txn/${userCode}/authorize`, undefined, { silent: true })

export const desktopDenyTxn = (userCode: string): Promise<null> =>
  request.post<unknown, null>(`/desktop/auth/device/txn/${userCode}/deny`, undefined, { silent: true })

/** 设备列表(超管=全量,普通用户=本人;mine=1 强制仅本人,个人中心「设备管理」页签用) */
export const desktopListDevices = (mine?: boolean): Promise<DesktopDevice[]> =>
  request.get<unknown, DesktopDevice[]>(mine ? '/desktop/devices?mine=1' : '/desktop/devices', { silent: true })

export const desktopRevokeDevice = (id: number): Promise<null> =>
  request.delete<unknown, null>(`/desktop/devices/${id}`, { silent: true })
