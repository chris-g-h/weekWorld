/** 下拉数据的分类，也是饮食资料、模组资料、下拉数据页的分类 */
export const CATEGORIES = [
  { key: 'weapon', label: '武器' },
  { key: 'weaponType', label: '枪支种类' },
  { key: 'weaponAttr', label: '枪支属性' },
  { key: 'food', label: '食物' },
  { key: 'drink', label: '饮品' },
  { key: 'modSlot', label: '模组部位' },
  { key: 'modSuffix', label: '模组后缀' },
]

/** 每个分类在武器资料 / 模组资料里对应哪些字段 */
export const CATEGORY_SLOTS = {
  weapon: ['weapon'],
  weaponType: ['weaponType'],
  weaponAttr: ['weaponAttr'],
  food: ['food1', 'food2'],
  drink: ['drink1', 'drink2'],
  modSlot: ['slot'],
  modSuffix: ['suffix'],
}

/** 武器资料表格的列定义：source 表示该列的下拉取自哪个分类 */
export const WEAPON_COLUMNS = [
  { key: 'weapon', label: '武器' },
  { key: 'weaponType', label: '枪支种类' },
  { key: 'weaponAttr', label: '枪支属性' },
  { key: 'food1', label: '食物1', source: 'food', diet: true },
  { key: 'food2', label: '食物2', source: 'food', diet: true },
  { key: 'drink1', label: '饮品1', source: 'drink', diet: true },
  { key: 'drink2', label: '饮品2', source: 'drink', diet: true },
]

/** 模组资料表格的列定义 */
export const MOD_COLUMNS = [
  { key: 'slot', label: '部位', source: 'modSlot', width: 96 },
  { key: 'name', label: '模组名称', width: 160 },
  { key: 'suffix', label: '后缀', source: 'modSuffix', width: 140 },
  { key: 'effect', label: '核心效果' },
  { key: 'source', label: '获取来源', width: 160 },
  { key: 'note', label: '备注', width: 150 },
]

/** 武器模组的关键词（伤害属性），部位选「武器」时用来筛核心效果 */
export const MOD_KEYWORDS = [
  '灼烧',
  '电涌',
  '冰霜漩涡',
  '猎人标记',
  '重装阵地',
  '不稳定爆弹',
  '快枪手',
  '弹射',
  '碎弹',
]

/** 关键词的模糊匹配别名：备注里常写成「冰霜模组」，用别名也能命中 */
export const MOD_KEYWORD_ALIASES = {
  冰霜漩涡: ['冰霜'],
}

/** 饮食资料只包含食物与饮品 */
export const DIET_CATEGORIES = CATEGORIES.filter((item) => item.key === 'food' || item.key === 'drink')

const LABELS = [
  ...CATEGORIES,
  ...WEAPON_COLUMNS.map((column) => ({ key: column.key, label: column.label })),
  ...MOD_COLUMNS.map((column) => ({ key: column.key, label: column.label })),
]

export function labelOf(key) {
  return LABELS.find((item) => item.key === key)?.label || key
}

export function isDietCategory(key) {
  return key === 'food' || key === 'drink'
}