import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createApiHandler } from './server/api.mjs'

const dbPath = path.resolve(process.cwd(), 'db.json')

export default defineConfig({
  // GitHub Pages 部署在 https://<user>.github.io/weekWorld/，构建时把资源路径改成子目录
  base: process.env.GITHUB_PAGES ? '/weekWorld/' : '/',
  plugins: [
    react(),
    {
      name: 'local-db-api',
      configureServer(server) {
        server.middlewares.use(createApiHandler(dbPath))
      },
    },
  ],
  server: {
    port: 5178,
    host: '127.0.0.1',
    strictPort: false,
    open: false,
  },
})