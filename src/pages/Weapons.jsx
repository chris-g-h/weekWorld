import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import Modal from '../components/Modal.jsx'
import { WEAPON_COLUMNS } from '../constants.js'
import { useDb } from '../store.jsx'

const EMPTY_FORM = {
  weapon: '',
  weaponType: '',
  weaponAttr: '',
  food1: '',
  food2: '',
  drink1: '',
  drink2: '',
}

/** 表格上方的筛选条件，key 同时也是下拉选项的分类 */
const FILTER_DEFS = [
  { key: 'weaponType', label: '种类', all: '全部种类' },
  { key: 'weaponAttr', label: '属性', all: '全部属性' },
  { key: 'food', label: '食物', all: '全部食物' },
  { key: 'drink', label: '饮品', all: '全部饮品' },
]

export default function Weapons() {
  const { db, optionsBy, createItem, updateItem, removeItem } = useDb()
  const navigate = useNavigate()

  const [keyword, setKeyword] = useState('')
  const [filters, setFilters] = useState({ weaponType: '', weaponAttr: '', food: '', drink: '' })
  const [form, setForm] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const hasFilter = Boolean(
    keyword.trim() || filters.weaponType || filters.weaponAttr || filters.food || filters.drink
  )

  const rows = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return db.weapons.filter((row) => {
      if (filters.weaponType && row.weaponType !== filters.weaponType) return false
      if (filters.weaponAttr && row.weaponAttr !== filters.weaponAttr) return false
      if (filters.food && row.food1 !== filters.food && row.food2 !== filters.food) return false
      if (filters.drink && row.drink1 !== filters.drink && row.drink2 !== filters.drink) return false
      if (!kw) return true
      return WEAPON_COLUMNS.some((col) => String(row[col.key] || '').toLowerCase().includes(kw))
    })
  }, [db.weapons, keyword, filters])

  function resetFilters() {
    setKeyword('')
    setFilters({ weaponType: '', weaponAttr: '', food: '', drink: '' })
  }

  function openCreate() {
    setForm({ ...EMPTY_FORM })
    setEditingId(null)
    setFormError('')
  }

  function openEdit(row) {
    setForm({
      weapon: row.weapon || '',
      weaponType: row.weaponType || '',
      weaponAttr: row.weaponAttr || '',
      food1: row.food1 || '',
      food2: row.food2 || '',
      drink1: row.drink1 || '',
      drink2: row.drink2 || '',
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
    if (!form.weapon.trim()) {
      setFormError('请先选择武器')
      return
    }
    setSaving(true)
    setFormError('')
    const payload = {
      weapon: form.weapon,
      weaponType: form.weaponType,
      weaponAttr: form.weaponAttr,
      food1: form.food1,
      food2: form.food2,
      drink1: form.drink1,
      drink2: form.drink2,
    }
    const ok = editingId
      ? await updateItem('weapons', editingId, payload)
      : await createItem('weapons', payload)
    setSaving(false)
    if (ok) {
      setForm(null)
      setEditingId(null)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setDeleting(true)
    const ok = await removeItem('weapons', pendingDelete.id)
    setDeleting(false)
    if (ok) setPendingDelete(null)
  }

  function goDiet(category, name) {
    navigate(`/diets?category=${category}&name=${encodeURIComponent(name)}`)
  }

  return (
    <section className="panel">
      <div className="toolbar">
        <div className="filters-row">
          <input
            className="input search"
            placeholder="搜索武器、食物或饮品…"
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
                {optionsBy(item.key).map((option) => (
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
        <button type="button" className="btn primary" onClick={openCreate}>
          ＋ 新增
        </button>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              {WEAPON_COLUMNS.map((col) => (
                <th key={col.key}>{col.label}</th>
              ))}
              <th className="col-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="empty" colSpan={WEAPON_COLUMNS.length + 1}>
                  {db.weapons.length === 0
                    ? '还没有武器资料，点击右上角「新增」开始录入。'
                    : '没有匹配的记录，换个关键词试试。'}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  {WEAPON_COLUMNS.map((col) => {
                    const value = row[col.key]
                    if (!value) {
                      return (
                        <td key={col.key}>
                          <span className="muted">—</span>
                        </td>
                      )
                    }
                    if (col.key === 'weapon') {
                      return (
                        <td key={col.key}>
                          <span className="cell-strong">{value}</span>
                        </td>
                      )
                    }
                    if (!col.diet) {
                      return (
                        <td key={col.key}>
                          <span className={`badge ${col.key}`}>{value}</span>
                        </td>
                      )
                    }
                    return (
                      <td key={col.key}>
                        <button
                          type="button"
                          className="cell-link"
                          title={`查看「${value}」的饮食资料`}
                          onClick={() => goDiet(col.source, value)}
                        >
                          {value}
                        </button>
                      </td>
                    )
                  })}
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
        共 {db.weapons.length} 条记录
        {hasFilter ? `，筛选出 ${rows.length} 条` : ''}
      </div>

      <Modal
        open={Boolean(form)}
        title={editingId ? '编辑武器资料' : '新增武器资料'}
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
          {WEAPON_COLUMNS.map((col) => {
            const value = form?.[col.key] ?? ''
            const options = optionsBy(col.source || col.key)
            return (
              <label className="field" key={col.key}>
                <span className="field-label">
                  {col.label}
                  {col.key === 'weapon' ? <em>*</em> : null}
                </span>
                <select
                  className="input"
                  value={value}
                  onChange={(event) => setForm((prev) => ({ ...prev, [col.key]: event.target.value }))}
                >
                  <option value="">请选择{col.label}</option>
                  {options.map((option) => (
                    <option key={option.id} value={option.name}>
                      {option.name}
                    </option>
                  ))}
                </select>
                {options.length === 0 ? (
                  <span className="hint">「{col.label}」还没有可选项，可先去「下拉数据」添加。</span>
                ) : null}
              </label>
            )
          })}
          {formError ? <p className="form-error">{formError}</p> : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        message={`确定删除「${pendingDelete?.weapon || ''}」这条武器资料吗？删除后不可恢复。`}
        onCancel={() => (deleting ? null : setPendingDelete(null))}
        onConfirm={confirmDelete}
        busy={deleting}
      />
    </section>
  )
}