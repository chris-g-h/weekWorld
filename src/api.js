const BASE = '/api'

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
  all: () => request('/db'),
  list: (collection) => request(`/${collection}`),
  create: (collection, payload) =>
    request(`/${collection}`, { method: 'POST', body: JSON.stringify(payload) }),
  update: (collection, id, payload) =>
    request(`/${collection}/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  remove: (collection, id) =>
    request(`/${collection}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  removeMany: (collection, ids) =>
    request(`/${collection}/bulk-delete`, { method: 'POST', body: JSON.stringify({ ids }) }),
}