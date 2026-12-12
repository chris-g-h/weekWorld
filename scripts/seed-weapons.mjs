/**
 * 批量导入武器资料：
 *   node scripts/seed-weapons.mjs
 * 会重建 weapon / weaponType / weaponAttr 三类下拉选项与全部武器记录，
 * 食物、饮品相关的选项和饮食资料保持不变。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dbPath = path.join(root, 'db.json')

const TYPES = ['手枪', '霰弹枪', '冲锋枪', '步枪', '狙击枪', '机枪', '弓弩']

const ATTRS = [
  '不稳定爆弹',
  '快枪手',
  '猎人标记',
  '重装阵地',
  '电涌',
  '灼烧',
  '弹射',
  '冰霜漩涡',
  '碎弹',
]

// [名称, 种类, 属性]
const WEAPONS = [
  ['大白鲨', '手枪', '不稳定爆弹'],
  ['临别礼', '手枪', '快枪手'],
  ['危险品', '手枪', '不稳定爆弹'],

  ['厄运宣告', '霰弹枪', '猎人标记'],
  ['金钱雨', '霰弹枪', '重装阵地'],
  ['腐蚀', '霰弹枪', '电涌'],
  ['焚灭之引', '霰弹枪', '灼烧'],

  ['外层空间', '冲锋枪', '电涌'],
  ['暴怒之源', '冲锋枪', '快枪手'],
  ['熊来了', '冲锋枪', '弹射'],
  ['小白鲨', '冲锋枪', '不稳定爆弹'],
  ['全息共振', '冲锋枪', '猎人标记'],
  ['附加规则', '冲锋枪', '重装阵地'],

  ['凝望深渊', '步枪', '冰霜漩涡'],
  ['最后勇气', '步枪', '碎弹'],
  ['天外来客', '步枪', '冰霜漩涡'],
  ['静默归途', '步枪', '冰霜漩涡'],
  ['电子云', '步枪', '电涌'],

  ['绝响', '狙击枪', '碎弹'],
  ['正中靶心', '狙击枪', '猎人标记'],
  ['栗鸳', '狙击枪', '弹射'],
  ['寻路者', '狙击枪', '冰霜漩涡'],
  ['章鱼烤圈圈', '狙击枪', '灼烧'],

  ['食猎者', '机枪', '快枪手'],
  ['矛盾回忆', '机枪', '碎弹'],
  ['要爆炸', '机枪', '灼烧'],
  ['火树银花', '机枪', '不稳定爆弹'],

  ['临界脉冲', '弓弩', '电涌'],
  ['复合弩', '弓弩', '不稳定爆弹'],
  ['无处可逃', '弓弩', '弹射'],
]

const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'))
const oldWeaponCount = Array.isArray(db.weapons) ? db.weapons.length : 0

// 保留食物/饮品等其它选项，重建武器相关三类
const kept = (db.options || []).filter(
  (option) => !['weapon', 'weaponType', 'weaponAttr'].includes(option.category)
)

const weaponOptions = WEAPONS.map(([name], index) => ({
  id: `opt-w-${index + 1}`,
  category: 'weapon',
  name,
}))
const typeOptions = TYPES.map((name, index) => ({
  id: `opt-wt-${index + 1}`,
  category: 'weaponType',
  name,
}))
const attrOptions = ATTRS.map((name, index) => ({
  id: `opt-wa-${index + 1}`,
  category: 'weaponAttr',
  name,
}))

db.options = [...weaponOptions, ...typeOptions, ...attrOptions, ...kept]

db.weapons = WEAPONS.map(([name, type, attr], index) => ({
  id: `wpn-${index + 1}`,
  weapon: name,
  weaponType: type,
  weaponAttr: attr,
  food1: '',
  food2: '',
  drink1: '',
  drink2: '',
}))

const tmp = `${dbPath}.tmp`
fs.writeFileSync(tmp, `${JSON.stringify(db, null, 2)}\n`, 'utf8')
fs.renameSync(tmp, dbPath)

console.log(`武器记录：${oldWeaponCount} 条 → ${db.weapons.length} 条`)
console.log(`下拉选项：${db.options.length} 个（武器 ${weaponOptions.length} / 种类 ${typeOptions.length} / 属性 ${attrOptions.length}）`)
console.log(`饮食资料：${db.diets.length} 条（未改动）`)