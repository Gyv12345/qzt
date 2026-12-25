import {
  CheckOutlined,
  CopyOutlined,
  ReloadOutlined,
  SettingOutlined,
} from '@ant-design/icons'
import {
  Badge,
  Button,
  ColorPicker,
  Divider,
  Drawer,
  Segmented,
  Select,
  Slider,
  Space,
  Switch,
  Tooltip,
  Typography,
  message,
} from 'antd'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { diffSettings, useSettingsStore } from '../../stores/settings'
import type { ThemeMode } from '../../stores/settings'
import { LANGUAGES } from '../../i18n/languages'
import { getUserTimezone, listTimezones } from '../../utils/datetime'
import { CURRENCIES } from '../../utils/currencies'
import { useCurrencyStore } from '../../stores/currency'

/** 预设主题色(取自 antd 官方色板,点击即换) */
const PRESET_COLORS = [
  { name: 'themeColors.dawnBlue', value: '#1677ff' },
  { name: 'themeColors.geekBlue', value: '#2f54eb' },
  { name: 'themeColors.purple', value: '#722ed1' },
  { name: 'themeColors.cyan', value: '#13c2c2' },
  { name: 'themeColors.auroraGreen', value: '#52c41a' },
  { name: 'themeColors.sunset', value: '#fa8c16' },
  { name: 'themeColors.dusk', value: '#f5222d' },
]

/** 单行设置:左侧标题+说明,右侧控件。窄宽/长文案(如英文)时允许控件折行到下一行,label 不被压缩 */
function SettingRow({
  label,
  description,
  children,
}: {
  label: React.ReactNode
  description?: string
  children?: React.ReactNode
}) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 28, gap: 12, flexWrap: 'wrap' }}>
        <Typography.Text style={{ flexShrink: 0 }}>{label}</Typography.Text>
        {children}
      </div>
      {description && (
        <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 2 }}>
          {description}
        </Typography.Text>
      )}
    </div>
  )
}

/** 布局/主题设置抽屉,入口为顶栏设置图标 */
export default function LayoutSettings() {
  const { t } = useTranslation('layout')
  const settings = useSettingsStore()
  const { colorPrimary, themeMode, borderRadius, compactMode, colorWeak, multiTab, moneySeparator, language, timezone, displayCurrency, setSettings, resetSettings } = settings
  const currencyList = useCurrencyStore((s) => s.currencies)
  // 显示币种下拉:后端启用币种优先,未加载/为空时回落前端兜底注册表
  const currencyOptions = (currencyList.length > 0 ? currencyList.map((c) => ({ code: c.code, symbol: c.symbol, name: c.name })) : CURRENCIES).map((c) => ({ label: `${c.symbol} ${c.name}(${c.code})`, value: c.code }))
  const [open, setOpen] = useState(false)
  // 时区选项量大(400+),抽屉打开时才枚举
  const timezoneOptions = useMemo(
    () => (open ? listTimezones().map((tz) => ({ label: tz, value: tz })) : []),
    [open],
  )

  // 与出厂默认的差异:非空=有改动(恢复默认/复制差异按钮的可用性与脏标记,同 vben 偏好面板)
  const dirty = Object.keys(diffSettings(settings)).length > 0

  const reset = () => {
    resetSettings()
    message.success(t('settings.resetDone'))
  }

  const copyDiff = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(diffSettings(settings), null, 2))
    } catch {
      message.error(t('settings.copyFailed'))
    }
  }

  return (
    <>
      <Tooltip title={t('settings.title')}>
        <Button
          type="text"
          className="qzt-header-icon"
          icon={<SettingOutlined />}
          aria-label={t('settings.title')}
          data-guide="global:settings"
          onClick={() => setOpen(true)}
        />
      </Tooltip>
      <Drawer title={t('settings.title')} open={open} onClose={() => setOpen(false)} width={340}>
        <Typography.Title level={5} style={{ marginTop: 0 }}>
          {t('settings.themeStyle')}
        </Typography.Title>

        {/* 外观模式:浅色/深色/跟随系统(vben 偏好面板同款三态) */}
        <SettingRow label={t('settings.appearanceMode')} description={t('settings.appearanceModeDesc')}>
          <Segmented
            value={themeMode}
            onChange={(v) => setSettings({ themeMode: v as ThemeMode })}
            options={[
              { label: t('settings.modeLight'), value: 'light' },
              { label: t('settings.modeDark'), value: 'dark' },
              { label: t('settings.modeSystem'), value: 'auto' },
            ]}
          />
        </SettingRow>

        {/* 主题色:预设色板 + 自定义取色器 */}
        <SettingRow label={t('settings.themeColor')} description={t('settings.themeColorDesc')}>
          <Space size={8} wrap>
            {PRESET_COLORS.map((c) => {
              const selected = c.value.toLowerCase() === colorPrimary.toLowerCase()
              return (
                <button
                  key={c.value}
                  type="button"
                  aria-label={t(c.name)}
                  aria-pressed={selected}
                  title={t(c.name)}
                  onClick={() => setSettings({ colorPrimary: c.value, colorInfo: c.value })}
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 6,
                    padding: 0,
                    border: 'none',
                    background: c.value,
                    color: '#fff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.12)',
                    cursor: 'pointer',
                    transition: 'transform 0.15s',
                  }}
                >
                  {selected && <CheckOutlined style={{ fontSize: 12 }} />}
                </button>
              )
            })}
            <ColorPicker
              value={colorPrimary}
              size="small"
              onChangeComplete={(c) => {
                const hex = c.toHexString()
                setSettings({ colorPrimary: hex, colorInfo: hex })
              }}
            >
              <Button size="small" type="text" aria-label={t('settings.customColorLabel')}>
                {t('settings.customColor')}
              </Button>
              </ColorPicker>
          </Space>
        </SettingRow>

        <SettingRow label={t('settings.colorWeakMode')} description={t('settings.colorWeakModeDesc')}>
          <Switch checked={colorWeak} onChange={(v) => setSettings({ colorWeak: v })} />
        </SettingRow>

        <Divider />

        <Typography.Title level={5}>{t('settings.interfaceLayout')}</Typography.Title>

        <SettingRow label={<span>{t('settings.borderRadiusLabel', { radius: borderRadius })}</span>} description={t('settings.borderRadiusDesc')}>
          <Slider
            min={0}
            max={16}
            step={1}
            value={borderRadius}
            onChange={(v) => setSettings({ borderRadius: v })}
            style={{ width: 160, margin: 0 }}
          />
        </SettingRow>

        <SettingRow label={t('settings.compactMode')} description={t('settings.compactModeDesc')}>
          <Switch checked={compactMode} onChange={(v) => setSettings({ compactMode: v })} />
        </SettingRow>

        <SettingRow label={t('settings.multiTabMode')} description={t('settings.multiTabModeDesc')}>
          <Switch checked={multiTab} onChange={(v) => setSettings({ multiTab: v })} />
        </SettingRow>

        <SettingRow label={t('settings.moneySeparator')} description={t('settings.moneySeparatorDesc')}>
          <Switch
            checked={moneySeparator}
            onChange={(v) => {
              setSettings({ moneySeparator: v })
              // 少数走 formatMoney 快照的渲染点(图表 tooltip 等)不订阅 store,刷新一次全站生效
              setTimeout(() => window.location.reload(), 300)
            }}
          />
        </SettingRow>

        <Divider />

        <Typography.Title level={5}>{t('settings.languageRegion')}</Typography.Title>

        <SettingRow label={t('settings.interfaceLanguage')} description={t('settings.interfaceLanguageDesc')}>
          <Select
            size="small"
            value={language}
            style={{ width: 150 }}
            onChange={(v) => setSettings({ language: v })}
            options={LANGUAGES.map((l) => ({ label: l.label, value: l.code }))}
          />
        </SettingRow>

        <SettingRow label={t('settings.timezone')} description={t('settings.timezoneDesc', { tz: getUserTimezone(timezone) })}>
          <Select
            size="small"
            allowClear
            showSearch
            placeholder={t('settings.timezoneAutoPlaceholder')}
            value={timezone || undefined}
            style={{ width: 200 }}
            onChange={(v) => setSettings({ timezone: v ?? '' })}
            options={timezoneOptions}
          />
        </SettingRow>

        <SettingRow label={t('settings.currency')} description={t('settings.currencyDesc')}>
          <Select
            size="small"
            value={displayCurrency}
            style={{ width: 150 }}
            onChange={(v) => setSettings({ displayCurrency: v })}
            options={currencyOptions}
          />
        </SettingRow>

        <Divider />

        {/* persist 已即时持久化,无需「保存」按钮;复制差异=vben 偏好面板同款,当前与出厂默认的 diff JSON */}
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <Tooltip title={t('settings.copyDiffTip')}>
            <Button icon={<CopyOutlined />} disabled={!dirty} onClick={copyDiff}>
              {t('settings.copyDiff')}
            </Button>
          </Tooltip>
          <Badge dot={dirty} offset={[-8, 6]}>
            <Button icon={<ReloadOutlined />} disabled={!dirty} onClick={reset} aria-label={t('settings.resetDefault')}>
              {t('settings.resetDefault')}
            </Button>
          </Badge>
        </div>
      </Drawer>
    </>
  )
}
