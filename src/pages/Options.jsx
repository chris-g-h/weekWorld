import { useEffect, useMemo, useRef, useState } from 'react'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import Modal from '../components/Modal.jsx'
import { CATEGORIES, CATEGORY_SLOTS, labelOf } from '../constants.js'
import { useDb } from '../store.jsx'

const EMPTY_FORM = { category: 'weapon', name: '', alsoDiet: true }

export default function Options() {
  const { db, createItem, updateItem, removeItem, removeMany } = useDb()

  const [category, setCategory] = useState('')
  const [keyword, setKeyword] = useState('')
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

  // 统计某个选项在武器资料、模组资料里被引用的条数
  const usageOf = (option) => {
    const slots = CATEGORY_SLOTS[option.category] || [option.category]
    const countIn = (list) =>
      (list || []).filter((row) => slots.some((slot) => row[slot] === option.name)).length
    return countIn(db.weapons) + countIn(db.mods)
  }

  const rows = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return db.options.filter((option) => {
      if (category && option.category !== category) return false
      if (!kw) return true
      return String(option.name || '').toLowerCase().includes(kw)
    })
  }, [db.options, category, keyword])

  const allSelected = rows.length > 0 && rows.every((row) => selected.has(row.id))
  const someSelected = rows.some((row) => selected.has(row.id))

  useEffect(() => {
    if (headCheckbox.current) {
      headCheckbox.current.indeterminate = someSelected && !allSelected
    }
  }, [someSelected, allSelected])

  // 选项被删除后，把已失效的选中项清掉
  useEffect(() => {
    setSelected((prev) => {
      if (prev.size === 0) return prev
      const alive = new Set(db.options.map((option) => option.id))
      const next = new Set([...prev].filter((id) => alive.has(id)))
      return next.size === prev.size ? prev : next
    })
  }, [db.options])

  const bulkMessage = useMemo(() => {
    const targets = db.options.filter((option) => selected.has(option.id))
    if (targets.length === 0) return ''
    const used = targets.filter((option) => usageOf(option) > 0).length
    return used > 0
      ? `将删除 ${targets.length} 个选项，其中 ${used} 个已被武器资料或模组资料引用，删除后这些记录对应位置会变成空值。确定继续吗？`
      : `确定删除选中的 ${targets.length} 个选项吗？删除后不可恢复。`
  }, [db.options, db.weapons, db.mods, selected])

  function toggleRow(id) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAll() {
    setSelected((prev) => {
      const next = new Set(prev)
      if (allSelected) rows.forEach((row) => next.delete(row.id))
      else rows.forEach((row) => next.add(row.id))
      return next
    })
  }

  async function confirmBulkDelete() {
    const ids = [...selected]
    if (ids.length === 0) return
    setBulkDeleting(true)
    const ok = await removeMany('options', ids)
    setBulkDeleting(false)
    if (ok) {
      setSelected(new Set())
      setPendingBulkDelete(false)
    }
  }

  function openCreate() {
    setForm({ ...EMPTY_FORM, category: category || 'weapon' })
    setEditingId(null)
    setFormError('')
  }

  function openEdit(option) {
    setForm({ category: option.category || 'weapon', name: option.name || '', alsoDiet: false })
    setEditingId(option.id)
    setFormError('')
  }

  function closeForm() {
    if (saving) return
    setForm(null)
    setEditingId(null)
    setFormError('')
  }

  /** 食物 / 饮品改名时，同步饮食资料里的同名记录和武器资料里的 food1~drink2 引用 */
  async function renameDietReferences(oldName, nextName, category) {
    const dietRows = db.diets.filter((row) => row.name === oldName && row.category === category)
    for (const row of dietRows) {
      await updateItem('diets', row.id, { name: nextName })
    }
    const fields = category === 'food' ? ['food1', 'food2'] : ['drink1', 'drink2']
    const weaponRows = db.weapons.filter((row) => fields.some((field) => row[field] === oldName))
    for (const row of weaponRows) {
      const patch = {}
      for (const field of fields) {
        if (row[field] === oldName) patch[field] = nextName
      }
      await updateItem('weapons', row.id, patch)
    }
  }

  async function submit() {
    if (!form) return
    const name = form.name.trim()
    if (!name) {
      setFormError('名称不能为空')
      return
    }
    const duplicated = db.options.some(
      (option) =>
        option.category === form.category &&
        option.name === name &&
        option.id !== editingId
    )
    if (duplicated) {
      setFormError(`「${labelOf(form.category)}」下已存在同名选项`)
      return
    }
    setSaving(true)
    setFormError('')
    const payload = { category: form.category, name }
    const previous = editingId ? db.options.find((option) => option.id === editingId) : null
    const ok = editingId
      ? await updateItem('options', editingId, payload)
      : await createItem('options', payload)
    if (ok) {
      const isDietOption = form.category === 'food' || form.category === 'drink'
      // 新增食物 / 饮品：顺手在饮食资料里建一条同名记录，作用与材料留空待填
      if (!editingId && isDietOption && form.alsoDiet) {
        const exists = db.diets.some((row) => row.name === name && row.category === form.category)
        if (!exists) {
          await createItem('diets', { category: form.category, name, effect: '', materials: '' })
        }
      }
      // 改名：饮食资料和武器资料里按名字引用的地方一起改掉，避免变成孤儿数据
      if (editingId && isDietOption && previous && previous.name !== name) {
        await renameDietReferences(previous.name, name, form.category)
      }
    }
    setSaving(false)
    if (ok) {
      setForm(null)
      setEditingId(null)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setDeleting(true)
    const ok = await removeItem('options', pendingDelete.id)
    setDeleting(false)
    if (ok) setPendingDelete(null)
  }

  const deleteMessage = pendingDelete
    ? usageOf(pendingDelete) > 0
      ? `「${pendingDelete.name}」已被 ${usageOf(pendingDelete)} 条武器或模组资料引用，删除后这些记录对应位置会变成空值。确定继续吗？`
      : `确定删除「${pendingDelete.name}」吗？删除后不可恢复。`
    : ''

  return (
    <section className="panel">
      <div className="toolbar">
        <div className="filters">
          <button
            type="button"
            className={`chip${category === '' ? ' active' : ''}`}
            onClick={() => setCategory('')}
          >
            全部
          </button>
          {CATEGORIES.map((item) => (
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
          <input
            className="input search"
            placeholder="搜索选项名称…"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
          <button type="button" className="btn primary" onClick={openCreate}>
            ＋ 新增
          </button>
        </div>
      </div>

      {selected.size > 0 ? (
        <div className="bulk-bar">
          <span>
            已选中 <b>{selected.size}</b> 项
          </span>
          <div className="bulk-actions">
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
        <table className="table">
          <thead>
            <tr>
              <th className="col-check">
                <input
                  ref={headCheckbox}
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  disabled={rows.length === 0}
                  aria-label="全选当前筛选结果"
                />
              </th>
              <th style={{ width: 120 }}>分类</th>
              <th>名称</th>
              <th style={{ width: 120 }}>被引用</th>
              <th className="col-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="empty" colSpan={5}>
                  {db.options.length === 0 ? '还没有下拉选项，点击右上角「新增」添加。' : '没有匹配的选项。'}
                </td>
              </tr>
            ) : (
              rows.map((option) => {
                const used = usageOf(option)
                const isSelected = selected.has(option.id)
                return (
                  <tr key={option.id} className={isSelected ? 'row-selected' : undefined}>
                    <td className="col-check">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleRow(option.id)}
                        aria-label={`选择 ${option.name}`}
                      />
                    </td>
                    <td>
                      <span className={`badge ${option.category}`}>{labelOf(option.category)}</span>
                    </td>
                    <td>
                      <span className="cell-strong">{option.name}</span>
                    </td>
                    <td>
                      {used > 0 ? (
                        <span className="used">{used} 条</span>
                      ) : (
                        <span className="muted">未使用</span>
                      )}
                    </td>
                    <td className="col-actions">
                      <button type="button" className="btn btn-sm ghost" onClick={() => openEdit(option)}>
                        编辑
                      </button>
                      <button type="button" className="btn btn-sm danger" onClick={() => setPendingDelete(option)}>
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

      <div className="table-foot">
        共 {db.options.length} 个选项
        {category || keyword.trim() ? `，筛选出 ${rows.length} 个` : ''}
      </div>

      <Modal
        open={Boolean(form)}
        title={editingId ? '编辑下拉选项' : '新增下拉选项'}
        width={420}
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
              归属分类<em>*</em>
            </span>
            <select
              className="input"
              value={form?.category ?? 'weapon'}
              onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))}
            >
              {CATEGORIES.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">
              选项名称<em>*</em>
            </span>
            <input
              className="input"
              placeholder="例如：破晓步枪"
              value={form?.name ?? ''}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
          </label>
          {formError ? <p className="form-error">{formError}</p> : null}
          {!editingId && (form?.category === 'food' || form?.category === 'drink') ? (
            <label className="field-inline">
              <input
                type="checkbox"
                checked={form.alsoDiet !== false}
                onChange={(event) => setForm((prev) => ({ ...prev, alsoDiet: event.target.checked }))}
              />
              <span>同时在「饮食资料」里建一条同名记录，作用与稀缺材料留空待填</span>
            </label>
          ) : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        message={deleteMessage}
        onCancel={() => (deleting ? null : setPendingDelete(null))}
        onConfirm={confirmDelete}
        busy={deleting}
      />

      <ConfirmDialog
        open={pendingBulkDelete}
        title="批量删除选项"
        message={bulkMessage}
        confirmText={`删除 ${selected.size} 项`}
        onCancel={() => (bulkDeleting ? null : setPendingBulkDelete(false))}
        onConfirm={confirmBulkDelete}
        busy={bulkDeleting}
      />
    </section>
  )
}