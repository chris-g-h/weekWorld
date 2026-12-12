import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApiHandler } from './server/api.mjs'

const root = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.join(root, 'dist')
const dbPath = path.join(root, 'db.json')
const port = Number(process.env.PORT) || 5178

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

const api = createApiHandler(dbPath)

const server = http.createServer((req, res) => {
  api(req, res, () => {
    const url = new URL(req.url || '/', 'http://localhost')
    let filePath = path.join(distDir, decodeURIComponent(url.pathname))
    if (!filePath.startsWith(distDir)) {
      res.statusCode = 403
      return res.end('Forbidden')
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html')
    }
    if (!fs.existsSync(filePath)) {
      res.statusCode = 404
      return res.end('请先执行 npm run build 生成 dist 目录')
    }
    res.setHeader('Content-Type', MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream')
    fs.createReadStream(filePath).pipe(res)
  })
})

server.listen(port, '127.0.0.1', () => {
  console.log(`七日世界后台管理已启动： http://127.0.0.1:${port}`)
})