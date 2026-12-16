import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { DIET_CATEGORIES, labelOf } from '../constants.js'
import { useDb } from '../store.jsx'

export default function Diets() {
  const { db } = useDb()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()

  const qCategory = params.get('category') || ''
  const qName = params.get('name') || ''

  const [category, setCategory] = useState(qCategory)
  const [effect, setEffect] = useState('')
  const [keyword, setKeyword] = useState(qName)

  useEffect(() => {
    setCategory(qCategory)
    setKeyword(qName)
  }, [qCategory, qName])

  const effectOptions = useMemo(
    () => [...new Set(db.diets.map((row) => row.effect).filter(Boolean))],
    [db.diets]
  )

  const hasFilter = Boolean(category || effect || keyword.trim())

  const rows = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return db.diets.filter((row) => {
      if (category && row.category !== category) return false
      if (effect && row.effect !== effect) return false
      if (!kw) return true
      return [row.name, row.effect, row.materials].some((value) =>
        String(value || '').toLowerCase().includes(kw)
      )
    })
  }, [db.diets, category, effect, keyword])

  function clearFilters() {
    setCategory('')
    setEffect('')
    setKeyword('')
    setParams({}, { replace: true })
  }

  return (
    <section className="panel">
      {qCategory && qName ? (
        <div className="from-hint">
          <span>
            来自武器资料：<b>{labelOf(qCategory)}</b> · <b>{qName}</b>
          </span>
          <button type="button" className="btn ghost btn-sm" onClick={clearFilters}>
            查看全部
          </button>
        </div>
      ) : null}

      <div className="toolbar">
        <div className="filters">
          <button
            type="button"
            className={`chip${category === '' ? ' active' : ''}`}
            onClick={() => setCategory('')}
          >
            全部
          </button>
          {DIET_CATEGORIES.map((item) => (
            <button
              type="button"
              key={item.key}
              className={`chip${category === item.key ? ' active' : ''}`}
              onClick={() => setCategory(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="toolbar-right">
          <label className="filter-item">
            <span>效果</span>
            <select
              className="input filter-select"
              value={effect}
              onChange={(event) => setEffect(event.target.value)}
            >
              <option value="">全部效果</option>
              {effectOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <input
            className="input search"
            placeholder="搜索名称、效果、材料…"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
          {hasFilter ? (
            <button type="button" className="btn ghost btn-sm" onClick={clearFilters}>
              重置
            </button>
          ) : null}
        </div>
      </div>

      {qName && rows.length === 0 ? (
        <div className="banner info">
          <span>
            「{qName}」还没有饮食资料。饮食资料由「下拉数据」统一维护，去那里新增这条{qCategory === 'drink' ? '饮品' : '食物'}即可。
          </span>
          <button type="button" className="btn primary btn-sm" onClick={() => navigate('/options')}>
            去下拉数据添加
          </button>
        </div>
      ) : null}

      <p className="readonly-tip">
        饮食资料为只读视图：新增、修改、删除都在「下拉数据」里操作（分类选食物或饮品时可直接填效果与稀缺材料）。
      </p>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th style={{ width: 96 }}>分类</th>
              <th style={{ width: 160 }}>名称</th>
              <th style={{ width: 260 }}>效果</th>
              <th>稀缺材料</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="empty" colSpan={4}>
                  {db.diets.length === 0
                    ? '还没有饮食资料，去「下拉数据」新增食物或饮品时一起填写。'
                    : '没有匹配的记录。'}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <span className={`badge ${row.category}`}>{labelOf(row.category)}</span>
                  </td>
                  <td>
                    <span className="cell-strong">{row.name}</span>
                  </td>
                  <td>{row.effect || <span className="muted">—</span>}</td>
                  <td className="cell-note">{row.materials || <span className="muted">—</span>}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="table-foot">
        共 {db.diets.length} 条记录
        {hasFilter ? `，筛选出 ${rows.length} 条` : ''}
      </div>
    </section>
  )
}