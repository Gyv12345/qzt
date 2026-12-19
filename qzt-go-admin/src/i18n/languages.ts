/**
 * 语言注册表:新增语言 = 在这里加一行 + 新建 locales/<code>/ 资源目录。
 * 设置面板的语言下拉直接遍历本表,不写死中英。
 */
export interface LanguageDef {
  /** BCP-47 语言码(同时是 locales 资源目录名) */
  code: string
  /** 下拉显示名(用该语言自身的写法) */
  label: string
  /** antd/antd-mobile 的 locale 模块名(locales/<name>.ts) */
  antd: string
  /** dayjs locale 名 */
  dayjs: string
}

export const LANGUAGES: LanguageDef[] = [
  { code: 'zh-CN', label: '简体中文', antd: 'zh_CN', dayjs: 'zh-cn' },
  { code: 'en-US', label: 'English', antd: 'en_US', dayjs: 'en' },
]

export const DEFAULT_LANGUAGE = 'zh-CN'

export function languageOf(code: string | undefined): LanguageDef {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0]
}
