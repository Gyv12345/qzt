import { defineConfig } from 'vitest/config'

// 前端测试基线:纯函数(DOM 无关)默认 node 环境;组件测试文件内用
// // @vitest-environment jsdom 切换。
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
    globals: true,
    // 固定进程时区,时间格式化断言可复现
    env: { TZ: 'UTC' },
  },
})
