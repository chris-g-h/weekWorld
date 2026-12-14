import { useMemo, useState } from 'react'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { useDb } from '../store.jsx'

const STORAGE_KEY = 'week-world-needed-mods'
const LEVELS = Array.from({ length: 18 }, (_, index) => index + 1)

function levelLabel(level) {
  return Number(level) >= 18 ? '18 级（闪光）' : `${level} 级`
}

function readSaved() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return { items: [], savedAt: '' }
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return { items: parsed, savedAt: '' }
    return {
      items: Array.isArray(parsed.items) ? parsed.items : [],
      savedAt: parsed.savedAt || '',
    }
  } catch {
    return { items: [], savedAt: '' }
  }
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', { hour12: false })
}

export default function NeededMods() {
  const { db } = useDb()
  const boot = useMemo(readSaved, [])

  const [items, setItems] = useState(boot.items)
  const [savedAt, setSavedAt] = useState(boot.savedAt)
  const [dirty, setDirty] = useState(false)
  const [modId, setModId] = useState('')
  const [level, setLevel] = useState(18)
  const [keyword, setKeyword] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)

  const modIndex = useMemo(() => new Map(db.mods.map((mod) => [mod.id, mod])), [db.mods])

  const groups = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    const buckets = new Map()
    db.mods.forEach((mod) => {
      if (kw && !`${mod.slot}${mod.name}${mod.suffix}`.toLowerCase().includes(kw)) return
      const key = mod.slot || '未分组'
      if (!buckets.has(key)) buckets.set(key, [])
      buckets.get(key).push(mod)
    })
    return [...buckets.entries()].map(([slot, list]) => ({ slot, list }))
  }, [db.mods, keyword])

  const optionCount = groups.reduce((sum, group) => sum + group.list.length, 0)

  function addItem() {
    if (!modId) {
      setError('请先选择一个模组')
      return
    }
    const mod = modIndex.get(modId)
    if (!mod) {
      setError('该模组已不存在，请刷新后重选')
      return
    }
    setError('')
    setItems((prev) => {
      const index = prev.findIndex((item) => item.id === mod.id)
      if (index >= 0) {
        const next = [...prev]
        next[index] = { ...next[index], level }
        return next
      }
      return [
        ...prev,
        { id: mod.id, slot: mod.slot, name: mod.name, suffix: mod.suffix, level },
      ]
    })
    setDirty(true)
    setMessage('')
    setModId('')
  }

  function removeItem(id) {
    setItems((prev) => prev.filter((item) => item.id !== id))
    setDirty(true)
    setMessage('')
  }

  function changeLevel(id, nextLevel) {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, level: nextLevel } : item)))
    setDirty(true)
    setMessage('')
  }

  function save() {
    const payload = { savedAt: new Date().toISOString(), items }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
      setSavedAt(payload.savedAt)
      setDirty(false)
      setError('')
      setMessage(`已保存 ${items.length} 个模组到本机浏览器`)
    } catch {
      setError('保存失败：浏览器本地存储不可用')
    }
  }

  function clearAll() {
    setItems([])
    setDirty(true)
    setMessage('')
    setConfirmClear(false)
  }

  return (
    <section className="panel">
      <div className="toolbar">
        <div className="filters-row">
          <input
            className="input search"
            placeholder="搜索模组名或后缀，缩小下拉范围…"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
          <label className="filter-item">
            <span>模组</span>
            <select
              className="input filter-select needed-select"
              value={modId}
              onChange={(event) => setModId(event.target.value)}
            >
              <option value="">{optionCount > 0 ? '请选择模组' : '没有匹配的模组'}</option>
              {groups.map((group) => (
                <optgroup key={group.slot} label={group.slot}>
                  {group.list.map((mod) => (
                    <option key={mod.id} value={mod.id}>
                      {mod.name} · {mod.suffix}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="filter-item">
            <span>等级</span>
            <select
              className="input filter-select"
              value={level}
              onChange={(event) => setLevel(Number(event.target.value))}
            >
              {LEVELS.map((value) => (
                <option key={value} value={value}>
                  {levelLabel(value)}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn primary btn-sm" onClick={addItem}>
            ＋ 添加
          </button>
        </div>
        <div className="toolbar-right">
          <button type="button" className="btn ghost" onClick={() => setConfirmClear(true)} disabled={items.length === 0}>
            清空
          </button>
          <button type="button" className="btn primary" onClick={save} disabled={!dirty}>
            {dirty ? '保存' : '已保存'}
          </button>
        </div>
      </div>

      {error ? <p className="needed-tip danger">{error}</p> : null}
      {message ? <p className="needed-tip">{message}</p> : null}

      <div className="table-wrap">
        <table className="table needed-table">
          <thead>
            <tr>
              <th style={{ width: 60 }}>序号</th>
              <th style={{ width: 58 }}>部位</th>
              <th style={{ width: 120 }}>模组</th>
              <th style={{ width: 74 }}>后缀</th>
              <th style={{ width: 168 }}>等级</th>
              <th className="col-flex">核心效果</th>
              <th className="col-actions" style={{ width: 78 }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td className="empty" colSpan={7}>
                  还没有选模组。用上方的「模组」「等级」两个下拉选好后点「添加」。
                </td>
              </tr>
            ) : (
              items.map((item, index) => {
                const live = modIndex.get(item.id)
                return (
                  <tr key={item.id}>
                    <td>{index + 1}</td>
                    <td>
                      <span className="badge modSlot">{item.slot || '—'}</span>
                    </td>
                    <td>
                      <span className="cell-strong">{item.name}</span>
                      {live ? null : <span className="muted">（模组已删除）</span>}
                    </td>
                    <td>
                      <span className="badge modSuffix">{item.suffix || '—'}</span>
                    </td>
                    <td>
                      <select
                        className="input filter-select"
                        value={item.level}
                        onChange={(event) => changeLevel(item.id, Number(event.target.value))}
                      >
                        {LEVELS.map((value) => (
                          <option key={value} value={value}>
                            {levelLabel(value)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="cell-note">{live?.effect || <span className="muted">—</span>}</td>
                    <td className="col-actions">
                      <button type="button" className="btn btn-sm danger" onClick={() => removeItem(item.id)}>
                        移除
                      </button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="table-foot pager">
        <span>
          已选 <b>{items.length}</b> 个模组
          {dirty ? '，有未保存的改动' : savedAt ? `，上次保存 ${formatTime(savedAt)}` : '，尚未保存'}
        </span>
        <span className="pager-info">数据存在本机浏览器（localStorage），不上传服务器</span>
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="清空所需模组"
        message={`确定清空当前 ${items.length} 个已选模组吗？清空后记得点「保存」才会写入本机。`}
        confirmText="清空"
        onCancel={() => setConfirmClear(false)}
        onConfirm={clearAll}
      />
    </section>
  )
}