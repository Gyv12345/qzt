import { defineConfig } from 'vitest/config'

// 前端测试基线:纯函数在 node 环境运行;组件测试文件内用
// // @vitest-environment jsdom 切换。
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
    globals: true,
    env: { TZ: 'UTC' },
  },
})
