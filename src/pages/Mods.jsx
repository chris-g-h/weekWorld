import { useEffect, useMemo, useRef, useState } from 'react'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import Modal from '../components/Modal.jsx'
import { MOD_COLUMNS, MOD_KEYWORD_ALIASES, MOD_KEYWORDS } from '../constants.js'
import { useDb } from '../store.jsx'

const EMPTY_FORM = {
  slot: '',
  name: '',
  suffix: '',
  effect: '',
  source: '',
  note: '',
}

const FILTER_DEFS = [
  { key: 'slot', label: '部位', all: '全部部位' },
  { key: 'suffix', label: '后缀', all: '全部后缀' },
]

const PAGE_SIZES = [50, 100, 200]

export default function Mods() {
  const { db, optionsBy, createItem, updateItem, removeItem, removeMany } = useDb()

  const [keyword, setKeyword] = useState('')
  const [filters, setFilters] = useState({ slot: '', suffix: '' })
  const [tag, setTag] = useState('')
  const [form, setForm] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [selected, setSelected] = useState(() => new Set())
  const [pendingBulkDelete, setPendingBulkDelete] = useState(false)
  const [bulkDeleting, setBulkDeleting] = useState(false)
  const headCheckbox = useRef(null)

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(100)

  const isWeaponSlot = filters.slot === '武器'
  const hasFilter = Boolean(keyword.trim() || filters.slot || filters.suffix || (isWeaponSlot && tag))

  const rows = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return db.mods.filter((row) => {
      if (filters.slot && row.slot !== filters.slot) return false
      if (filters.suffix && row.suffix !== filters.suffix) return false
      if (filters.slot === '武器' && tag) {
        const text = `${row.name || ''}${row.effect || ''}${row.note || ''}`
        const terms = [tag, ...(MOD_KEYWORD_ALIASES[tag] || [])]
        if (!terms.some((term) => text.includes(term))) return false
      }
      if (!kw) return true
      return MOD_COLUMNS.some((col) => String(row[col.key] || '').toLowerCase().includes(kw))
    })
  }, [db.mods, keyword, filters, tag])

  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageRows = useMemo(
    () => rows.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [rows, currentPage, pageSize]
  )

  const allSelected = rows.length > 0 && rows.every((row) => selected.has(row.id))
  const someSelected = rows.some((row) => selected.has(row.id))

  useEffect(() => {
    if (headCheckbox.current) {
      headCheckbox.current.indeterminate = someSelected && !allSelected
    }
  }, [someSelected, allSelected])

  // 记录被删除后，把已失效的选中项清掉
  useEffect(() => {
    setSelected((prev) => {
      if (prev.size === 0) return prev
      const alive = new Set(db.mods.map((row) => row.id))
      const next = new Set([...prev].filter((id) => alive.has(id)))
      return next.size === prev.size ? prev : next
    })
  }, [db.mods])

  function toggleRow(id) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function togglePage() {
    setSelected((prev) => {
      const next = new Set(prev)
      const pageIds = pageRows.map((row) => row.id)
      const pageAllSelected = pageIds.length > 0 && pageIds.every((id) => next.has(id))
      pageIds.forEach((id) => (pageAllSelected ? next.delete(id) : next.add(id)))
      return next
    })
  }

  function toggleAllFiltered() {
    setSelected((prev) => {
      const next = new Set(prev)
      if (allSelected) rows.forEach((row) => next.delete(row.id))
      else rows.forEach((row) => next.add(row.id))
      return next
    })
  }

  function resetFilters() {
    setKeyword('')
    setFilters({ slot: '', suffix: '' })
    setTag('')
    setPage(1)
  }

  async function confirmBulkDelete() {
    const ids = [...selected]
    if (ids.length === 0) return
    setBulkDeleting(true)
    const ok = await removeMany('mods', ids)
    setBulkDeleting(false)
    if (ok) {
      setSelected(new Set())
      setPendingBulkDelete(false)
    }
  }

  function openCreate() {
    setForm({ ...EMPTY_FORM, slot: filters.slot || '', suffix: filters.suffix || '' })
    setEditingId(null)
    setFormError('')
  }

  function openEdit(row) {
    setForm({
      slot: row.slot || '',
      name: row.name || '',
      suffix: row.suffix || '',
      effect: row.effect || '',
      source: row.source || '',
      note: row.note || '',
    })
    setEditingId(row.id)
    setFormError('')
  }

  function closeForm() {
    if (saving) return
    setForm(null)
    setEditingId(null)
    setFormError('')
  }

  async function submit() {
    if (!form) return
    if (!form.name.trim()) {
      setFormError('模组名称不能为空')
      return
    }
    if (!form.slot) {
      setFormError('请选择部位')
      return
    }
    setSaving(true)
    setFormError('')
    const payload = {
      slot: form.slot,
      name: form.name.trim(),
      suffix: form.suffix.trim(),
      effect: form.effect.trim(),
      source: form.source.trim(),
      note: form.note.trim(),
    }
    const ok = editingId
      ? await updateItem('mods', editingId, payload)
      : await createItem('mods', payload)
    setSaving(false)
    if (ok) {
      setForm(null)
      setEditingId(null)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setDeleting(true)
    const ok = await removeItem('mods', pendingDelete.id)
    setDeleting(false)
    if (ok) setPendingDelete(null)
  }

  return (
    <section className="panel">
      <div className="toolbar">
        <div className="filters-row">
          <input
            className="input search"
            placeholder="搜索模组名、效果或来源…"
            value={keyword}
            onChange={(event) => {
              setKeyword(event.target.value)
              setPage(1)
            }}
          />
          {FILTER_DEFS.map((item) => (
            <label className="filter-item" key={item.key}>
              <span>{item.label}</span>
              <select
                className="input filter-select"
                value={filters[item.key]}
                onChange={(event) => {
                  const value = event.target.value
                  setFilters((prev) => ({ ...prev, [item.key]: value }))
                  if (item.key === 'slot' && value !== '武器') setTag('')
                  setPage(1)
                }}
              >
                <option value="">{item.all}</option>
                {optionsBy(item.key === 'slot' ? 'modSlot' : 'modSuffix').map((option) => (
                  <option key={option.id} value={option.name}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {isWeaponSlot ? (
            <label className="filter-item">
              <span>关键词</span>
              <select
                className="input filter-select"
                value={tag}
                onChange={(event) => {
                  setTag(event.target.value)
                  setPage(1)
                }}
              >
                <option value="">全部关键词</option>
                {MOD_KEYWORDS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {hasFilter ? (
            <button type="button" className="btn ghost btn-sm" onClick={resetFilters}>
              重置
            </button>
          ) : null}
        </div>
        <div className="toolbar-right">
          <button type="button" className="btn primary" onClick={openCreate}>
            ＋ 新增
          </button>
        </div>
      </div>

      {selected.size > 0 ? (
        <div className="bulk-bar">
          <span>
            已选中 <b>{selected.size}</b> 条
            {allSelected ? '（当前筛选结果已全选）' : ''}
          </span>
          <div className="bulk-actions">
            {rows.length > pageRows.length && !allSelected ? (
              <button type="button" className="btn ghost btn-sm" onClick={toggleAllFiltered}>
                全选筛选结果（{rows.length}）
              </button>
            ) : null}
            <button type="button" className="btn ghost btn-sm" onClick={() => setSelected(new Set())}>
              取消选择
            </button>
            <button
              type="button"
              className="btn danger btn-sm"
              onClick={() => setPendingBulkDelete(true)}
            >
              批量删除
            </button>
          </div>
        </div>
      ) : null}

      <div className="table-wrap">
        <table className="table mods-table">
          <thead>
            <tr>
              <th className="col-check">
                <input
                  ref={headCheckbox}
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAllFiltered}
                  disabled={rows.length === 0}
                  aria-label="全选当前筛选结果"
                />
              </th>
              <th style={{ width: 92 }}>部位</th>
              <th style={{ width: 160 }}>模组名称</th>
              <th style={{ width: 120 }}>后缀</th>
              <th>核心效果</th>
              <th style={{ width: 170 }}>获取来源</th>
              <th style={{ width: 150 }}>备注</th>
              <th className="col-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td className="empty" colSpan={8}>
                  {db.mods.length === 0
                    ? '还没有模组资料，点击右上角「新增」开始录入。'
                    : '没有匹配的记录。'}
                </td>
              </tr>
            ) : (
              pageRows.map((row) => {
                const isSelected = selected.has(row.id)
                return (
                  <tr key={row.id} className={isSelected ? 'row-selected' : undefined}>
                    <td className="col-check">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleRow(row.id)}
                        aria-label={`选择 ${row.name} ${row.suffix}`}
                      />
                    </td>
                    <td>
                      <span className="badge modSlot">{row.slot}</span>
                    </td>
                    <td>
                      <span className="cell-strong">{row.name}</span>
                    </td>
                    <td>
                      <span className="badge modSuffix">{row.suffix}</span>
                    </td>
                    <td className="cell-note">{row.effect || <span className="muted">—</span>}</td>
                    <td>{row.source || <span className="muted">—</span>}</td>
                    <td>{row.note || <span className="muted">—</span>}</td>
                    <td className="col-actions">
                      <button
                        type="button"
                        className="btn btn-sm ghost"
                        onClick={() => openEdit(row)}
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm danger"
                        onClick={() => setPendingDelete(row)}
                      >
                        删除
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
          共 {db.mods.length} 条记录
          {hasFilter ? `，筛选出 ${rows.length} 条` : ''}
        </span>
        <span className="pager-actions">
          <select
            className="input filter-select"
            value={pageSize}
            onChange={(event) => {
              setPageSize(Number(event.target.value))
              setPage(1)
            }}
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                每页 {size} 条
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn ghost btn-sm"
            onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            disabled={currentPage <= 1}
          >
            上一页
          </button>
          <span className="pager-info">
            {currentPage} / {pageCount}
          </span>
          <button
            type="button"
            className="btn ghost btn-sm"
            onClick={() => setPage((prev) => Math.min(pageCount, prev + 1))}
            disabled={currentPage >= pageCount}
          >
            下一页
          </button>
          <button
            type="button"
            className="btn ghost btn-sm"
            onClick={togglePage}
            disabled={pageRows.length === 0}
          >
            {pageRows.length > 0 && pageRows.every((row) => selected.has(row.id))
              ? '取消本页'
              : '选中本页'}
          </button>
        </span>
      </div>

      <Modal
        open={Boolean(form)}
        title={editingId ? '编辑模组资料' : '新增模组资料'}
        onClose={closeForm}
        footer={
          <>
            <button type="button" className="btn ghost" onClick={closeForm} disabled={saving}>
              取消
            </button>
            <button type="button" className="btn primary" onClick={submit} disabled={saving}>
              {saving ? '保存中…' : '保存'}
            </button>
          </>
        }
      >
        <div className="form">
          <label className="field">
            <span className="field-label">
              部位<em>*</em>
            </span>
            <select
              className="input"
              value={form?.slot ?? ''}
              onChange={(event) => setForm((prev) => ({ ...prev, slot: event.target.value }))}
            >
              <option value="">请选择部位</option>
              {optionsBy('modSlot').map((option) => (
                <option key={option.id} value={option.name}>
                  {option.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">
              模组名称<em>*</em>
            </span>
            <input
              className="input"
              placeholder="例如：瞬态过载"
              value={form?.name ?? ''}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
          </label>
          <label className="field">
            <span className="field-label">后缀</span>
            <select
              className="input"
              value={form?.suffix ?? ''}
              onChange={(event) => setForm((prev) => ({ ...prev, suffix: event.target.value }))}
            >
              <option value="">请选择后缀</option>
              {optionsBy('modSuffix').map((option) => (
                <option key={option.id} value={option.name}>
                  {option.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">核心效果</span>
            <textarea
              className="input"
              placeholder="例如：电涌异常持续时间-60%，电涌伤害+20%"
              value={form?.effect ?? ''}
              onChange={(event) => setForm((prev) => ({ ...prev, effect: event.target.value }))}
            />
          </label>
          <label className="field">
            <span className="field-label">获取来源</span>
            <input
              className="input"
              placeholder="例如：巨楔·盖娅"
              value={form?.source ?? ''}
              onChange={(event) => setForm((prev) => ({ ...prev, source: event.target.value }))}
            />
          </label>
          <label className="field">
            <span className="field-label">备注</span>
            <input
              className="input"
              placeholder="例如：电涌流毕业向"
              value={form?.note ?? ''}
              onChange={(event) => setForm((prev) => ({ ...prev, note: event.target.value }))}
            />
          </label>
          {formError ? <p className="form-error">{formError}</p> : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        message={`确定删除「${pendingDelete?.name || ''}·${pendingDelete?.suffix || ''}」这条模组资料吗？删除后不可恢复。`}
        onCancel={() => (deleting ? null : setPendingDelete(null))}
        onConfirm={confirmDelete}
        busy={deleting}
      />

      <ConfirmDialog
        open={pendingBulkDelete}
        title="批量删除模组资料"
        message={`确定删除选中的 ${selected.size} 条模组资料吗？删除后不可恢复。`}
        confirmText={`删除 ${selected.size} 条`}
        onCancel={() => (bulkDeleting ? null : setPendingBulkDelete(false))}
        onConfirm={confirmBulkDelete}
        busy={bulkDeleting}
      />
    </section>
  )
}