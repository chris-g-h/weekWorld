import fs from 'node:fs'
import path from 'node:path'
import { publishDb } from './publish.mjs'

/** 允许操作的数据集合 */
const COLLECTIONS = new Set(['weapons', 'diets', 'options', 'mods'])

const EMPTY_DB = () => ({ weapons: [], diets: [], options: [], mods: [] })

/** 读取 db.json，缺失或损坏时返回空结构 */
export function readDb(dbPath) {
  try {
    const raw = fs.readFileSync(dbPath, 'utf8').trim()
    if (!raw) return EMPTY_DB()
    const data = JSON.parse(raw)
    return {
      weapons: Array.isArray(data.weapons) ? data.weapons : [],
      diets: Array.isArray(data.diets) ? data.diets : [],
      options: Array.isArray(data.options) ? data.options : [],
      mods: Array.isArray(data.mods) ? data.mods : [],
    }
  } catch (err) {
    if (err.code === 'ENOENT') return EMPTY_DB()
    throw err
  }
}

/** 先写临时文件再重命名，避免写一半导致 db.json 损坏 */
export function writeDb(dbPath, data) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  const tmp = `${dbPath}.${process.pid}.tmp`
  fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  fs.renameSync(tmp, dbPath)
}

/** 串行化写操作，防止并发请求互相覆盖 */
let queue = Promise.resolve()
function enqueue(task) {
  const run = queue.then(task, task)
  queue = run.catch(() => {})
  return run
}

function genId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
}

function send(res, status, body) {
  const payload = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(payload)
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > 2 * 1024 * 1024) {
        reject(new Error('请求体过大'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim()
      if (!raw) return resolve({})
      try {
        const parsed = JSON.parse(raw)
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return reject(new Error('请求体应为 JSON 对象'))
        }
        resolve(parsed)
      } catch {
        reject(new Error('请求体不是合法 JSON'))
      }
    })
    req.on('error', reject)
  })
}

/**
 * 创建 /api 路由处理器，Vite 插件与生产服务器共用。
 * GET    /api/db             读取整库
 * GET    /api/:coll          读取集合
 * POST   /api/:coll          新增
 * PUT    /api/:coll/:id      修改
 * DELETE /api/:coll/:id      删除
 */
export function createApiHandler(dbPath) {
  return function apiHandler(req, res, next) {
    const url = new URL(req.url || '/', 'http://localhost')
    if (!url.pathname.startsWith('/api')) {
      if (typeof next === 'function') return next()
      return send(res, 404, { error: 'Not Found' })
    }

    const segs = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean)
    const method = (req.method || 'GET').toUpperCase()

    const run = async () => {
      if (segs.length === 0 || (segs.length === 1 && segs[0] === 'db')) {
        if (method !== 'GET') return send(res, 405, { error: '不支持的方法' })
        return send(res, 200, readDb(dbPath))
      }

      // 发布：POST /api/publish  把数据写回 db.json → git commit → push
      if (segs.length === 1 && segs[0] === 'publish') {
        if (method !== 'POST') return send(res, 405, { error: '不支持的方法' })
        const body = await readBody(req)
        const data = body.data && typeof body.data === 'object' ? body.data : readDb(dbPath)
        const result = await publishDb({
          root: path.dirname(dbPath),
          data: {
            weapons: Array.isArray(data.weapons) ? data.weapons : [],
            diets: Array.isArray(data.diets) ? data.diets : [],
            options: Array.isArray(data.options) ? data.options : [],
            mods: Array.isArray(data.mods) ? data.mods : [],
          },
          write: writeDb,
        })
        return send(res, result.ok ? 200 : 500, result)
      }

      const [coll, id] = segs
      if (!COLLECTIONS.has(coll)) {
        return send(res, 404, { error: `未知数据集合：${coll}` })
      }

      const db = readDb(dbPath)

      if (segs.length === 1) {
        if (method === 'GET') return send(res, 200, db[coll])
        if (method === 'POST') {
          const body = await readBody(req)
          const item = { ...body, id: String(body.id || genId()).trim() }
          if (!item.id) return send(res, 400, { error: 'id 不能为空' })
          db[coll].push(item)
          writeDb(dbPath, db)
          return send(res, 201, item)
        }
        return send(res, 405, { error: '不支持的方法' })
      }

      // 批量删除：POST /api/:coll/bulk-delete  { ids: [...] }
      if (segs.length === 2 && segs[1] === 'bulk-delete') {
        if (method !== 'POST') return send(res, 405, { error: '不支持的方法' })
        const body = await readBody(req)
        const ids = Array.isArray(body.ids) ? body.ids.map((value) => String(value)) : []
        if (ids.length === 0) return send(res, 400, { error: 'ids 不能为空' })
        const idSet = new Set(ids)
        const before = db[coll].length
        db[coll] = db[coll].filter((item) => !idSet.has(String(item.id)))
        const removed = before - db[coll].length
        writeDb(dbPath, db)
        return send(res, 200, { ok: true, removed })
      }

      const index = db[coll].findIndex((item) => String(item.id) === String(id))
      if (index === -1) return send(res, 404, { error: '记录不存在' })

      if (method === 'GET') return send(res, 200, db[coll][index])

      if (method === 'PUT' || method === 'PATCH') {
        const body = await readBody(req)
        db[coll][index] = { ...db[coll][index], ...body, id: db[coll][index].id }
        writeDb(dbPath, db)
        return send(res, 200, db[coll][index])
      }

      if (method === 'DELETE') {
        const [removed] = db[coll].splice(index, 1)
        writeDb(dbPath, db)
        return send(res, 200, { ok: true, removed })
      }

      return send(res, 405, { error: '不支持的方法' })
    }

    enqueue(run).catch((err) => {
      if (!res.headersSent) send(res, 500, { error: err.message || '服务端错误' })
    })
  }
}