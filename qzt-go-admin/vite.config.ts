import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 后端服务地址(qzt-go-server)
const backend = 'http://localhost:9000'

// 所有 API 统一走 /prod-api 前缀,与前端页面路由完全隔离
const apiProxy = {
  target: backend,
  changeOrigin: true,
  // 知识库协同编辑 WebSocket 走同源 /prod-api 代理时需开启 ws 升级
  ws: true,
  rewrite: (path: string) => path.replace(/^\/prod-api/, ''),
}

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // vendor 分包:业务代码发版不再让回访用户重下整份 ~3MB 主包
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return 'vendor-react'
          if (/node_modules\/@ant-design\/pro-(components|layout|form|table|card|field)/.test(id)) return 'vendor-pro'
          if (/node_modules\/(antd|@ant-design|rc-[^/]+)\//.test(id)) return 'vendor-antd'
          // 图表:echarts 全家 + 甘特图(仅大屏/报表/图表组件懒加载时下载)
          if (/node_modules\/(echarts|zrender|echarts-for-react|frappe-gantt)\//.test(id)) return 'vendor-charts'
          // Markdown 渲染/编辑器(知识库、公告、AI 回复等)
          if (/node_modules\/(@uiw|react-markdown|remark-[^/]+|rehype-[^/]+|micromark[^/]*|mdast-[^/]+|unified|hast-[^/]+|mdurl|markdown-table|decode-named-character-reference|character-entities[^/]*|devlop|bail|is-plain-obj|trough|vfile[^/]*|unist-[^/]+|zwitch|longest-streak|ccount|escape-string-regexp|html-url-attributes|space-separated-tokens|comma-separated-tokens|property-information|style-to-object|style-to-js|inline-style-parser|trim-lines)\//.test(id)) return 'vendor-markdown'
          // 富文本/协同编辑(文档编辑器)
          if (/node_modules\/(@tiptap|prosemirror-[^/]+|orderedmap|rope-sequence|w3c-keyname|lib0|yjs|y-prosemirror|y-protocols|isomorphic\\.js|@codemirror|crelt|style-mod|w3c-keyname)\//.test(id)) return 'vendor-editor'
          // 流程图(审批设计器/工作流)
          if (/node_modules\/(@xyflow|dagre|graphlib|lodash\\.\\w+)\//.test(id)) return 'vendor-flow'
          if (/node_modules\/dayjs\//.test(id)) return 'vendor-dayjs'
          return undefined
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/prod-api': apiProxy,
    },
  },
  preview: {
    proxy: {
      '/prod-api': apiProxy,
    },
  },
})
