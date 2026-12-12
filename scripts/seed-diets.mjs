/**
 * 批量导入食物 / 饮品数据：
 *   node scripts/seed-diets.mjs
 * 会重建「食物」「饮品」两类下拉选项和全部饮食资料记录，
 * 武器、枪支种类、枪支属性相关数据保持不变。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dbPath = path.join(root, 'db.json')

const DIETS = [
  {
    category: 'food',
    name: '畸变带骨香肠',
    effect: 'BOSS伤害提高',
    materials: '变异羊肚菌、牛奶',
  },
  {
    category: 'food',
    name: '星辰炸肉',
    effect: '猎人标记状态伤害提高',
    materials: '变异胡椒、熊肉 ｜ 变异熊肉、牛奶、卷心菜',
  },
  {
    category: 'food',
    name: '肉排罐头',
    effect: '碎弹伤害提高',
    materials: '变异黄瓜、熊肉 ｜ 变异熊肉',
  },
  {
    category: 'food',
    name: '碎裂面包',
    effect: '枪械伤害提高',
    materials: '变异小麦、小麦、玉米油',
  },
  {
    category: 'food',
    name: '惊喜春卷',
    effect: '随机元素伤害提高，低血翻倍',
    materials: '变异小麦、卷心菜、玉米油',
  },
  {
    category: 'food',
    name: '银河千层',
    effect: '空中元素伤害提高',
    materials: '变异小麦、黄油',
  },
  {
    category: 'drink',
    name: '星尘能量饮料',
    effect: '二段跳',
    materials: '藏红花、芦荟',
  },
  {
    category: 'drink',
    name: '异想天开饮',
    effect: '枪械伤害提高',
    materials: '变异藏红花 ｜ 变异芦荟 ｜ 变异黄莲花、黄油、冰块',
  },
  {
    category: 'drink',
    name: '奇思妙想饮',
    effect: '元素伤害提高',
    materials: '变异藏红花 ｜ 变异芦荟 ｜ 变异黄莲花、仙人掌 ｜ 雪茸、冰块',
  },
]

const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'))
const oldDietCount = Array.isArray(db.diets) ? db.diets.length : 0

// 保留武器三类选项，重建食物与饮品
const kept = (db.options || []).filter(
  (option) => !['food', 'food1', 'food2', 'drink', 'drink1', 'drink2'].includes(option.category)
)

const foodOptions = DIETS.filter((item) => item.category === 'food').map((item, index) => ({
  id: `opt-f-${index + 1}`,
  category: 'food',
  name: item.name,
}))
const drinkOptions = DIETS.filter((item) => item.category === 'drink').map((item, index) => ({
  id: `opt-d-${index + 1}`,
  category: 'drink',
  name: item.name,
}))

db.options = [...kept, ...foodOptions, ...drinkOptions]

db.diets = DIETS.map((item, index) => ({
  id: `diet-${index + 1}`,
  category: item.category,
  name: item.name,
  effect: item.effect,
  materials: item.materials,
  note: '',
}))

const tmp = `${dbPath}.tmp`
fs.writeFileSync(tmp, `${JSON.stringify(db, null, 2)}\n`, 'utf8')
fs.renameSync(tmp, dbPath)

console.log(`饮食资料：${oldDietCount} 条 → ${db.diets.length} 条（食物 ${foodOptions.length} / 饮品 ${drinkOptions.length}）`)
console.log(`下拉选项：${db.options.length} 个`)
console.log(`武器记录：${db.weapons.length} 条（未改动）`)