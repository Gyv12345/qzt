/**
 * 语言注册表:新增语言 = 这里加一行 + 新建 locales/<code>/ 资源目录。
 */
export interface LanguageDef {
  code: string
  label: string
  /** antd-mobile locale 模块名(locales/<name>.js) */
  antdMobile: string
  dayjs: string
}

export const LANGUAGES: LanguageDef[] = [
  { code: 'zh-CN', label: '简体中文', antdMobile: 'zh-CN', dayjs: 'zh-cn' },
  { code: 'en-US', label: 'English', antdMobile: 'en-US', dayjs: 'en' },
]

export const DEFAULT_LANGUAGE = 'zh-CN'

export function languageOf(code: string | undefined): LanguageDef {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0]
}
