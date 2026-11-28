import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  // Reencaminha /api para o servidor (node server/index.js)
  server: { proxy: { '/api': 'http://localhost:3000' } },
})
