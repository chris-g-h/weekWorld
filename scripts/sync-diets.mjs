/**
 * 对齐「饮食资料」与「下拉数据」里的食物 / 饮品：
 *   node scripts/sync-diets.mjs            # 真正写入 db.json
 *   node scripts/sync-diets.mjs --dry-run  # 只打印将要做的改动
 *
 * 两个方向都补齐：
 *   1. 饮食资料有、下拉数据没有 → 补一个下拉选项（否则武器资料的下拉里选不到）
 *   2. 下拉数据有、饮食资料没有 → 补一条饮食资料（效果与稀缺材料留空待填）
 * 只处理 food / drink，其它分类不动；重复同名记录只统一保留第一条并给出提示。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dbPath = path.join(root, 'db.json')
const dryRun = process.argv.includes('--dry-run')
const DIET_KEYS = ['food', 'drink']

const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'))
db.options = Array.isArray(db.options) ? db.options : []
db.diets = Array.isArray(db.diets) ? db.diets : []

const prefix = { diets: 'diet', options: 'opt' }
function nextId(collection) {
  return `${prefix[collection]}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

const addedOptions = []
const addedDiets = []
const warnings = []

for (const kind of DIET_KEYS) {
  const dietRows = db.diets.filter((row) => row.category === kind)
  const optionRows = db.options.filter((row) => row.category === kind)

  // 1. 饮食资料 → 下拉数据
  for (const diet of dietRows) {
    const duplicated = optionRows.filter((row) => row.name === diet.name)
    if (duplicated.length > 1) warnings.push(`下拉数据里「${diet.name}」有 ${duplicated.length} 个重复选项`)
    if (duplicated.length === 0) {
      const option = { id: nextId('options'), category: kind, name: diet.name }
      db.options.push(option)
      optionRows.push(option)
      addedOptions.push(option)
    }
  }

  // 2. 下拉数据 → 饮食资料
  for (const option of optionRows) {
    const matched = db.diets.filter((row) => row.category === kind && row.name === option.name)
    if (matched.length > 1) warnings.push(`饮食资料里「${option.name}」有 ${matched.length} 条重复记录`)
    if (matched.length === 0) {
      const diet = {
        id: nextId('diets'),
        category: kind,
        name: option.name,
        effect: '',
        materials: '',
        note: '',
      }
      db.diets.push(diet)
      addedDiets.push(diet)
    }
  }
}

if (!dryRun && (addedOptions.length || addedDiets.length)) {
  const tmp = `${dbPath}.tmp`
  fs.writeFileSync(tmp, `${JSON.stringify(db, null, 2)}\n`, 'utf8')
  fs.renameSync(tmp, dbPath)
}

const flag = dryRun ? '（dry-run，未写入）' : ''
console.log(`补进下拉数据 ${addedOptions.length} 个${flag}`)
addedOptions.forEach((item) => console.log(`  + ${item.category === 'food' ? '食物' : '饮品'} · ${item.name}`))
console.log(`补进饮食资料 ${addedDiets.length} 条${flag}`)
addedDiets.forEach((item) => console.log(`  + ${item.category === 'food' ? '食物' : '饮品'} · ${item.name}（效果 / 材料待填）`))
if (warnings.length) {
  console.log('提示：')
  warnings.forEach((text) => console.log(`  - ${text}`))
}
if (!addedOptions.length && !addedDiets.length) console.log('两边已经一致，无需改动。')
console.log(`现状：下拉选项 ${db.options.length} 个（食物 ${db.options.filter((o) => o.category === 'food').length} / 饮品 ${db.options.filter((o) => o.category === 'drink').length}），饮食资料 ${db.diets.length} 条`)