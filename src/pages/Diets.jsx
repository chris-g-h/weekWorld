import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import Modal from '../components/Modal.jsx'
import { DIET_CATEGORIES, labelOf } from '../constants.js'
import { useDb } from '../store.jsx'

const EMPTY_FORM = { category: 'food', name: '', effect: '', materials: '' }

export default function Diets() {
  const { db, createItem, updateItem, removeItem } = useDb()
  const [params, setParams] = useSearchParams()

  const qCategory = params.get('category') || ''
  const qName = params.get('name') || ''

  const [category, setCategory] = useState(qCategory)
  const [effect, setEffect] = useState('')
  const [keyword, setKeyword] = useState(qName)

  const [form, setForm] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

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

  function openCreate() {
    setForm({ ...EMPTY_FORM, category: category || 'food' })
    setEditingId(null)
    setFormError('')
  }

  /** 从武器资料点过来但这条饮食还没有资料时，直接用带过来的名字开新建表单 */
  function createFromQuery() {
    setForm({
      ...EMPTY_FORM,
      category: qCategory || 'food',
      name: qName,
    })
    setEditingId(null)
    setFormError('')
  }

  function openEdit(row) {
    setForm({
      category: row.category || 'food',
      name: row.name || '',
      effect: row.effect || '',
      materials: row.materials || '',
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
      setFormError('名称不能为空')
      return
    }
    setSaving(true)
    setFormError('')
    const payload = {
      category: form.category,
      name: form.name.trim(),
      effect: form.effect.trim(),
      materials: form.materials.trim(),
    }
    const ok = editingId
      ? await updateItem('diets', editingId, payload)
      : await createItem('diets', payload)
    setSaving(false)
    if (ok) {
      setForm(null)
      setEditingId(null)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setDeleting(true)
    const ok = await removeItem('diets', pendingDelete.id)
    setDeleting(false)
    if (ok) setPendingDelete(null)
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
          <button type="button" className="btn primary" onClick={openCreate}>
            ＋ 新增
          </button>
        </div>
      </div>

      {qName && rows.length === 0 ? (
        <div className="banner info">
          <span>
            「{qName}」还没有饮食资料，可以现在补一条，作用与稀缺材料直接填在这个表单里。
          </span>
          <button type="button" className="btn primary btn-sm" onClick={createFromQuery}>
            新建「{qName}」
          </button>
        </div>
      ) : null}

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th style={{ width: 96 }}>分类</th>
              <th style={{ width: 140 }}>名称</th>
              <th style={{ width: 220 }}>效果</th>
              <th style={{ width: 220 }}>稀缺材料</th>
              <th className="col-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="empty" colSpan={5}>
                  {db.diets.length === 0 ? '还没有饮食资料，点击右上角「新增」开始录入。' : '没有匹配的记录。'}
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
                  <td>{row.materials || <span className="muted">—</span>}</td>
                  <td className="col-actions">
                    <button type="button" className="btn btn-sm ghost" onClick={() => openEdit(row)}>
                      编辑
                    </button>
                    <button type="button" className="btn btn-sm danger" onClick={() => setPendingDelete(row)}>
                      删除
                    </button>
                  </td>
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

      <Modal
        open={Boolean(form)}
        title={editingId ? '编辑饮食资料' : '新增饮食资料'}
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
              分类<em>*</em>
            </span>
            <select
              className="input"
              value={form?.category ?? 'food1'}
              onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))}
            >
              {DIET_CATEGORIES.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">
              名称<em>*</em>
            </span>
            <input
              className="input"
              placeholder="例如：畸变带骨香肠"
              value={form?.name ?? ''}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
          </label>
          <label className="field">
            <span className="field-label">效果</span>
            <input
              className="input"
              placeholder="例如：枪械伤害提高"
              value={form?.effect ?? ''}
              onChange={(event) => setForm((prev) => ({ ...prev, effect: event.target.value }))}
            />
          </label>
          <label className="field">
            <span className="field-label">稀缺材料</span>
            <input
              className="input"
              placeholder="例如：变异小麦、小麦、玉米油"
              value={form?.materials ?? ''}
              onChange={(event) => setForm((prev) => ({ ...prev, materials: event.target.value }))}
            />
          </label>
          {formError ? <p className="form-error">{formError}</p> : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        message={`确定删除「${pendingDelete?.name || ''}」这条饮食资料吗？删除后不可恢复。`}
        onCancel={() => (deleting ? null : setPendingDelete(null))}
        onConfirm={confirmDelete}
        busy={deleting}
      />
    </section>
  )
}