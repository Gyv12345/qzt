import i18n from '../i18n'
import { useSettingsStore } from '../stores/settings'
import type { SysMenu } from '../types'

/** 菜单当前语言显示名:优先 i18n 覆盖(后台菜单管理可填),缺失回落中文 name */
export function menuName(menu: SysMenu, lang?: string): string {
  const code = lang ?? useSettingsStore.getState().language
  return menu.i18n?.find((x) => x.lang === code)?.name || menu.name
}

/** 递归查找菜单树中是否存在指定 path(用于判断是否展示跳转链接,避免无权限用户看到死链) */
export function menuHasPath(menus: SysMenu[], path: string): boolean {
  for (const menu of menus) {
    if (menu.path === path) return true
    if (menu.children?.length && menuHasPath(menu.children, path)) return true
  }
  return false
}

/** 过滤出可见菜单(排除按钮),并按 sort 排序 */
export function visibleMenus(list: SysMenu[] = []): SysMenu[] {
  return list
    .filter((m) => m.type !== 2 && m.visible === 1 && m.status === 1)
    .sort((a, b) => a.sort - b.sort)
}

export interface MenuChain {
  module: SysMenu
  /** 叶子所属的分组(二级目录),无分组时为 null */
  group: SysMenu | null
  leaf: SysMenu
}

/** 根据当前路径定位 模块/分组/叶子 三级菜单链 */
export function findChain(modules: SysMenu[], pathname: string): MenuChain | null {
  const match = (path?: string) =>
    !!path && (pathname === path || pathname.startsWith(`${path}/`))
  // 最长路径匹配:同级菜单路径可能前缀重叠(如 /aibot 与 /aibot/setting),
  // 立即 return 会按 sort 顺序被更短(更靠前)的菜单截胡——高亮错位。
  // 故遍历全部候选,取 path 最长(最精确)的命中。
  let best: MenuChain | null = null
  let bestLen = -1
  const consider = (path: string | undefined, chain: MenuChain) => {
    if (!match(path)) return
    const len = (path || '').length
    if (len > bestLen) {
      bestLen = len
      best = chain
    }
  }
  for (const module of modules) {
    if (module.type === 1) {
      consider(module.path, { module, group: null, leaf: module })
      continue
    }
    for (const child of visibleMenus(module.children)) {
      if (child.type === 1) {
        consider(child.path, { module, group: null, leaf: child })
        continue
      }
      for (const leaf of visibleMenus(child.children)) {
        if (leaf.type === 1) consider(leaf.path, { module, group: child, leaf })
      }
    }
  }
  return best
}

/** 非菜单页(不显示在侧栏但可路由)的固定 Tab 标题(随语言切换) */
const EXTRA_PAGE_TITLES: Record<string, () => string> = {
  '/kb/document/editor': () => i18n.t('tabBar.documentEditor', { ns: 'layout' }),
}

/** 在完整菜单树(含 visible=0 的隐藏页)中按 path 精确定位叶子菜单 */
function findMenuByPath(list: SysMenu[], pathname: string): SysMenu | null {
  for (const m of list) {
    if (m.type === 1 && m.path && (pathname === m.path || pathname.startsWith(`${m.path}/`))) {
      return m
    }
    if (m.children?.length) {
      const found = findMenuByPath(m.children, pathname)
      if (found) return found
    }
  }
  return null
}

/** 多 Tab 标题:优先菜单叶子名(含隐藏页,按界面语言),工作台/非菜单页用固定文案,兜底路径本身 */
export function resolveTabTitle(menus: SysMenu[], pathname: string): string {
  if (pathname === '/dashboard') return i18n.t('tabBar.dashboard', { ns: 'layout' })
  const leaf = findMenuByPath(menus, pathname)
  if (leaf) return menuName(leaf)
  return EXTRA_PAGE_TITLES[pathname]?.() ?? pathname
}
