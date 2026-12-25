import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // ── 语义角色色: 全部引用 CSS 变量, 由 <html data-theme> 决定取值 ──
        // 页面背景阶(canvas 命名避开 tailwind 内置字号 text-base 的冲突)
        canvas: "var(--c-canvas)", // 页面主背景
        alt: "var(--c-alt)", // 交替 section 背景
        deep: "var(--c-deep)", // 页脚/收束块背景
        surface: "var(--c-surface)", // 卡片面
        raised: "var(--c-raised)", // 输入框/hover 亮面
        line: "var(--c-line)", // 边框/分隔线
        headerbg: "var(--c-header-bg)", // 吸顶头部(毛玻璃底)
        drawerbg: "var(--c-drawer-bg)", // 移动端抽屉底
        // 文字阶
        strong: "var(--c-strong)", // 主标题
        normal: "var(--c-normal)", // 正文
        muted: "var(--c-muted)", // 次要说明
        faint: "var(--c-faint)", // 弱提示
        brandtext: "var(--c-brand-text)", // 品牌色文字(深主题亮蓝/浅主题深蓝)
        // 品牌主色: 600 为基准, 全部走 CSS 变量, 由各根布局加载的主题 CSS 决定取值
        // (官网 globals.css 深海军蓝 / cross/globals.css 跨境亮蓝), 两树互不覆盖。
        // 50/100 仅跨境树使用(storefront 原静态值), 官网树未引用、保持字面量即可。
        brand: {
          50: "#eff6ff",
          100: "#dbeafe",
          200: "var(--c-brand-200)",
          300: "var(--c-brand-300)",
          400: "var(--c-brand-400)",
          500: "var(--c-brand-500)",
          600: "var(--c-brand-600)",
          700: "var(--c-brand-700)",
          800: "var(--c-brand-800)",
          DEFAULT: "var(--c-brand-600)",
        },
        // 强调色: 暖琥珀 (仅用于价格/徽章高亮, 克制)
        accent: {
          DEFAULT: "var(--c-accent)",
          light: "var(--c-accent-light)",
          dark: "var(--c-accent-dark)",
        },
        // 危险色: 表单错误态等 (深浅主题各取值, 见 globals.css)
        danger: "var(--c-danger)",
        // 深色展示带(AI 原生/MCP 终端): 三套主题下都固定为深底浅字
        inkbg: "var(--c-ink-bg)",
        inkfg: "var(--c-ink-fg)",
        inkmuted: "var(--c-ink-muted)",
        inkline: "var(--c-ink-line)",
        inkpanel: "var(--c-ink-panel)",
        inkok: "var(--c-ink-ok)",
        inkwarn: "var(--c-ink-warn)",
      },
      fontFamily: {
        // 通过 CSS 变量引用 next/font 注入的字体 (见 layout.tsx)
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        // 阴影同样变量化: 深主题黑影塑形, 浅主题柔和蓝灰影
        card: "var(--shadow-card)",
        "card-hover": "var(--shadow-card-hover)",
        "glow-sm": "var(--shadow-glow-sm)",
        glow: "var(--shadow-glow)",
      },
      maxWidth: {
        container: "1200px",
      },
      keyframes: {
        // staggered 入场动效 (SSR 友好, 纯 CSS)
        "fade-in-up": {
          "0%": { opacity: "0", transform: "translateY(16px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        // Radix Accordion 展开动画: 高度由 radix 注入的 CSS 变量驱动
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "fade-in-up": "fade-in-up 0.6s ease-out both",
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
