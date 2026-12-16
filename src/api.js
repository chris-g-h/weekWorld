const BASE = '/api'
const STORAGE_KEY = 'week-world-db'
const DIRTY_KEY = 'week-world-db-dirty'
const STATIC_URL = `${import.meta.env.BASE_URL}db.json`

/**
 * server：有 Node 后端（npm run dev / serve），数据写入 db.json
 * static：纯静态托管（GitHub Pages），没有后端，改动只能存在浏览器 localStorage，
 *         只有存在「未导出的本地改动」时才会优先用缓存，否则一律读最新的 db.json
 */
let mode = 'unknown'
let cache = null

// 只在本地或 http 环境探测后端接口，纯静态托管（https + 非本地域名）直接走静态模式，避免多余的 404 请求
const canProbeApi = () =>
  typeof window !== 'undefined' &&
  (window.location.protocol === 'http:' ||
    ['localhost', '127.0.0.1'].includes(window.location.hostname))

const clone = (value) => JSON.parse(JSON.stringify(value))

function saveCache() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cache))
    window.localStorage.setItem(DIRTY_KEY, '1')
  } catch (err) {
    // 隐私模式或超出配额时忽略，页面仍可继续操作
  }
}

/** 静态模式下浏览器里是否有还没导回仓库的改动 */
export const hasLocalChanges = () => {
  try {
    return window.localStorage.getItem(DIRTY_KEY) === '1'
  } catch (err) {
    return false
  }
}

function readCachedDb() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch (err) {
    return null
  }
}

function nextId(collection) {
  const prefix = { weapons: 'wpn', diets: 'diet', options: 'opt' }[collection] || 'item'
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

async function loadStaticDb() {
  // 只有存在未导出的本地改动时才用缓存，避免页面一直卡在旧快照上
  const saved = readCachedDb()
  if (saved && hasLocalChanges()) return saved

  const res = await fetch(STATIC_URL, { cache: 'no-store' })
  if (!res.ok) {
    if (saved) return saved
    throw new Error('读取静态数据失败，请确认 db.json 已随页面一起发布')
  }
  const fresh = await res.json()
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh))
    window.localStorage.removeItem(DIRTY_KEY)
  } catch (err) {
    // 存不下就算了，页面照常用内存里的数据
  }
  return fresh
}

async function ensureStatic() {
  if (!cache) cache = await loadStaticDb()
  return cache
}

async function request(url, options = {}) {
  const res = await fetch(`${BASE}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  const text = await res.text()
  const data = text ? JSON.parse(text) : null
  if (!res.ok) {
    throw new Error(data?.error || `请求失败（${res.status}）`)
  }
  return data
}

export const api = {
  /** 当前数据模式：server / static */
  getMode: () => mode,

  all: async () => {
    if (mode !== 'static' && canProbeApi()) {
      try {
        const data = await request('/db')
        mode = 'server'
        return data
      } catch (err) {
        mode = 'static'
      }
    } else if (mode === 'unknown') {
      mode = 'static'
    }
    return clone(await ensureStatic())
  },

  list: async (collection) => {
    if (mode === 'static') return clone((await ensureStatic())[collection] || [])
    return request(`/${collection}`)
  },

  create: async (collection, payload) => {
    if (mode === 'static') {
      const db = await ensureStatic()
      const item = { id: nextId(collection), ...payload }
      db[collection] = [...(db[collection] || []), item]
      saveCache()
      return clone(item)
    }
    return request(`/${collection}`, { method: 'POST', body: JSON.stringify(payload) })
  },

  update: async (collection, id, payload) => {
    if (mode === 'static') {
      const db = await ensureStatic()
      const list = db[collection] || []
      const index = list.findIndex((item) => item.id === id)
      if (index === -1) throw new Error('记录不存在，可能已在其他页面删除')
      list[index] = { ...list[index], ...payload, id }
      saveCache()
      return clone(list[index])
    }
    return request(`/${collection}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  },

  remove: async (collection, id) => {
    if (mode === 'static') {
      const db = await ensureStatic()
      db[collection] = (db[collection] || []).filter((item) => item.id !== id)
      saveCache()
      return { ok: true }
    }
    return request(`/${collection}/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  removeMany: async (collection, ids) => {
    if (mode === 'static') {
      const db = await ensureStatic()
      const before = (db[collection] || []).length
      const drop = new Set(ids)
      db[collection] = (db[collection] || []).filter((item) => !drop.has(item.id))
      saveCache()
      return { ok: true, removed: before - db[collection].length }
    }
    return request(`/${collection}/bulk-delete`, { method: 'POST', body: JSON.stringify({ ids }) })
  },

  /** 清空本地改动，回到随页面发布的 db.json */
  resetLocal: async () => {
    window.localStorage.removeItem(STORAGE_KEY)
    window.localStorage.removeItem(DIRTY_KEY)
    cache = null
    return clone(await ensureStatic())
  },

  /**
   * 本地服务端专用：把数据写回 db.json、提交并推送到远端（推送后 GitHub Actions 自动部署）
   * 失败时抛出的 error 上带 result，里面有每一步的命令输出
   */
  publish: async (data) => {
    const res = await fetch(`${BASE}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data }),
    })
    const text = await res.text()
    let payload = null
    try {
      payload = text ? JSON.parse(text) : null
    } catch (err) {
      payload = { ok: false, error: '服务端返回了非 JSON 内容，可能发布接口不可用' }
    }
    if (!res.ok || !payload?.ok) {
      const error = new Error(payload?.error || `发布失败（${res.status}）`)
      error.result = payload
      throw error
    }
    return payload
  },
}