import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { createApiHandler } from './server/api.mjs'

const dbPath = path.resolve(process.cwd(), 'db.json')

export default defineConfig({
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