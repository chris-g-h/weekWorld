import { useMemo, useState } from 'react'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import Modal from '../components/Modal.jsx'
import { MOD_COLUMNS } from '../constants.js'
import { useDb } from '../store.jsx'

const EMPTY_FORM = { slot: '', name: '', suffix: '', effect: '', source: '', note: '' }

const FILTER_DEFS = [
  { key: 'slot', label: '部位', all: '全部部位' },
  { key: 'suffix', label: '后缀', all: '全部后缀' },
]

export default function Mods() {
  const { db, optionsBy, createItem, updateItem, removeItem } = useDb()

  const [keyword, setKeyword] = useState('')
  const [filters, setFilters] = useState({ slot: '', suffix: '' })
  const [form, setForm] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const hasFilter = Boolean(keyword.trim() || filters.slot || filters.suffix)

  const rows = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return db.mods.filter((row) => {
      if (filters.slot && row.slot !== filters.slot) return false
      if (filters.suffix && row.suffix !== filters.suffix) return false
      if (!kw) return true
      return MOD_COLUMNS.some((col) => String(row[col.key] || '').toLowerCase().includes(kw))
    })
  }, [db.mods, keyword, filters])

  function resetFilters() {
    setKeyword('')
    setFilters({ slot: '', suffix: '' })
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
            onChange={(event) => setKeyword(event.target.value)}
          />
          {FILTER_DEFS.map((item) => (
            <label className="filter-item" key={item.key}>
              <span>{item.label}</span>
              <select
                className="input filter-select"
                value={filters[item.key]}
                onChange={(event) =>
                  setFilters((prev) => ({ ...prev, [item.key]: event.target.value }))
                }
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

      <div className="table-wrap">
        <table className="table mods-table">
          <thead>
            <tr>
              <th style={{ width: 96 }}>部位</th>
              <th style={{ width: 150 }}>模组名称</th>
              <th style={{ width: 130 }}>后缀</th>
              <th>核心效果</th>
              <th style={{ width: 150 }}>获取来源</th>
              <th style={{ width: 140 }}>词条建议</th>
              <th className="col-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="empty" colSpan={7}>
                  {db.mods.length === 0
                    ? '还没有模组资料，点击右上角「新增」开始录入。'
                    : '没有匹配的记录。'}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <span className="badge modSlot">{row.slot}</span>
                  </td>
                  <td>
                    <span className="cell-strong">{row.name}</span>
                  </td>
                  <td>{row.suffix || <span className="muted">—</span>}</td>
                  <td className="cell-note">{row.effect || <span className="muted">—</span>}</td>
                  <td>{row.source || <span className="muted">—</span>}</td>
                  <td>{row.note || <span className="muted">—</span>}</td>
                  <td className="col-actions">
                    <button type="button" className="btn btn-sm ghost" onClick={() => openEdit(row)}>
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
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="table-foot">
        共 {db.mods.length} 条记录
        {hasFilter ? `，筛选出 ${rows.length} 条` : ''}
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
            <span className="field-label">词条建议</span>
            <input
              className="input"
              placeholder="例如：电涌伤害 > 元素伤害 > 弹匣容量"
              value={form?.note ?? ''}
              onChange={(event) => setForm((prev) => ({ ...prev, note: event.target.value }))}
            />
          </label>
          {formError ? <p className="form-error">{formError}</p> : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        message={`确定删除「${pendingDelete?.name || ''}」这条模组资料吗？删除后不可恢复。`}
        onCancel={() => (deleting ? null : setPendingDelete(null))}
        onConfirm={confirmDelete}
        busy={deleting}
      />
    </section>
  )
}