import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    env: { REPLYR_EMBED: '0', REPLYR_LLM_BASE_URL: '', REPLYR_LLM_MODEL: '' },
    testTimeout: 30000,
  },
})
