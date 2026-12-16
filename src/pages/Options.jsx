import { useEffect, useMemo, useRef, useState } from 'react'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import Modal from '../components/Modal.jsx'
import { CATEGORIES, CATEGORY_SLOTS, labelOf } from '../constants.js'
import { useDb } from '../store.jsx'

const EMPTY_FORM = { category: 'weapon', name: '', effect: '', materials: '' }

// 食物 / 饮品这两类选项会同时维护一条饮食资料
const DIET_KEYS = ['food', 'drink']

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

  // 食物 / 饮品对应的饮食资料，用于在表格里展示效果
  const dietOf = (option) =>
    DIET_KEYS.includes(option.category)
      ? db.diets.find((row) => row.category === option.category && row.name === option.name)
      : null

  const rows = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return db.options.filter((option) => {
      if (category && option.category !== category) return false
      if (!kw) return true
      const diet = DIET_KEYS.includes(option.category)
        ? db.diets.find((row) => row.category === option.category && row.name === option.name)
        : null
      return (
        String(option.name || '').toLowerCase().includes(kw) ||
        String(diet?.effect || '').toLowerCase().includes(kw)
      )
    })
  }, [db.options, db.diets, category, keyword])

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
    const dietCount = targets.filter((option) => DIET_KEYS.includes(option.category)).length
    const dietNote = dietCount > 0 ? `，其中 ${dietCount} 个食物 / 饮品在饮食资料里的记录也会一起删除` : ''
    return used > 0
      ? `将删除 ${targets.length} 个选项${dietNote}，其中 ${used} 个已被武器资料或模组资料引用，删除后这些记录对应位置会变成空值。确定继续吗？`
      : `确定删除选中的 ${targets.length} 个选项${dietNote}吗？删除后不可恢复。`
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
    // 食物 / 饮品选项被删除时，连带删掉它们在饮食资料里的记录
    const dietTargets = db.options.filter(
      (option) => ids.includes(option.id) && DIET_KEYS.includes(option.category)
    )
    for (const option of dietTargets) {
      const linked = db.diets.filter(
        (row) => row.category === option.category && row.name === option.name
      )
      for (const row of linked) {
        await removeItem('diets', row.id)
      }
    }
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
    const diet = DIET_KEYS.includes(option.category)
      ? db.diets.find((row) => row.category === option.category && row.name === option.name)
      : null
    setForm({
      category: option.category || 'weapon',
      name: option.name || '',
      effect: diet?.effect || '',
      materials: diet?.materials || '',
    })
    setEditingId(option.id)
    setFormError('')
  }

  function closeForm() {
    if (saving) return
    setForm(null)
    setEditingId(null)
    setFormError('')
  }

  /** 食物 / 饮品：把效果、稀缺材料写进饮食资料，没有就新建一条 */
  async function syncDiet(name, effect, materials) {
    const target = db.diets.find((row) => row.category === form.category && row.name === name)
    if (target) {
      await updateItem('diets', target.id, { name, effect, materials })
    } else {
      await createItem('diets', { category: form.category, name, effect, materials })
    }
  }

  /** 食物 / 饮品改名时，同步武器资料里 food1~drink2 的引用 */
  async function renameWeaponReferences(oldName, nextName, category) {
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
      const isDietOption = DIET_KEYS.includes(form.category)
      if (isDietOption) {
        // 食物 / 饮品：效果与稀缺材料直接写进饮食资料（原名有记录则覆盖，改名则一起改）
        const effect = (form.effect || '').trim()
        const materials = (form.materials || '').trim()
        if (editingId && previous && previous.name !== name) {
          const oldDiet = db.diets.find(
            (row) => row.category === form.category && row.name === previous.name
          )
          if (oldDiet) {
            await updateItem('diets', oldDiet.id, { name, effect, materials })
          } else {
            await createItem('diets', { category: form.category, name, effect, materials })
          }
          await renameWeaponReferences(previous.name, name, form.category)
        } else {
          await syncDiet(name, effect, materials)
        }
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
    let ok = true
    if (DIET_KEYS.includes(pendingDelete.category)) {
      const linked = db.diets.filter(
        (row) => row.category === pendingDelete.category && row.name === pendingDelete.name
      )
      for (const row of linked) {
        ok = (await removeItem('diets', row.id)) && ok
      }
    }
    ok = (await removeItem('options', pendingDelete.id)) && ok
    setDeleting(false)
    if (ok) setPendingDelete(null)
  }

  const deleteMessage = pendingDelete
    ? DIET_KEYS.includes(pendingDelete.category)
      ? `确定删除${labelOf(pendingDelete.category)}「${pendingDelete.name}」吗？它在饮食资料里的效果与稀缺材料会一起删除，不可恢复。`
      : usageOf(pendingDelete) > 0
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
            placeholder="搜索名称、效果…"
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
              <th style={{ width: 180 }}>名称</th>
              <th>效果</th>
              <th style={{ width: 100 }}>被引用</th>
              <th className="col-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="empty" colSpan={6}>
                  {db.options.length === 0 ? '还没有下拉选项，点击右上角「新增」添加。' : '没有匹配的选项。'}
                </td>
              </tr>
            ) : (
              rows.map((option) => {
                const used = usageOf(option)
                const isSelected = selected.has(option.id)
                const diet = dietOf(option)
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
                      {diet ? (
                        <span className={diet.effect ? 'cell-effect' : 'muted'}>
                          {diet.effect || '未填效果'}
                        </span>
                      ) : (
                        <span className="muted">—</span>
                      )}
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
              disabled={Boolean(editingId)}
              onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))}
            >
              {CATEGORIES.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
            {editingId ? <span className="field-hint">归属分类不可修改，如需换类请删除后重建</span> : null}
          </label>
          <label className="field">
            <span className="field-label">
              {form?.category === 'food' ? '食物名称' : form?.category === 'drink' ? '饮品名称' : '选项名称'}
              <em>*</em>
            </span>
            <input
              className="input"
              placeholder={
                form?.category === 'food'
                  ? '例如：南瓜星空派'
                  : form?.category === 'drink'
                    ? '例如：星尘汽水'
                    : '例如：破晓步枪'
              }
              value={form?.name ?? ''}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
          </label>
          {form?.category === 'food' || form?.category === 'drink' ? (
            <>
              <label className="field">
                <span className="field-label">效果</span>
                <input
                  className="input"
                  placeholder="例如：饱食度 +40，耐力恢复 +15%"
                  value={form?.effect ?? ''}
                  onChange={(event) => setForm((prev) => ({ ...prev, effect: event.target.value }))}
                />
              </label>
              <label className="field">
                <span className="field-label">稀缺材料</span>
                <input
                  className="input"
                  placeholder="例如：星尘x2、幽光果x3"
                  value={form?.materials ?? ''}
                  onChange={(event) => setForm((prev) => ({ ...prev, materials: event.target.value }))}
                />
              </label>
            </>
          ) : null}
          {formError ? <p className="form-error">{formError}</p> : null}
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