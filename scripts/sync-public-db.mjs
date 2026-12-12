// 构建前把 db.json 复制到 public/，让静态托管（GitHub Pages）也能带上一份初始数据
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const source = path.join(root, 'db.json')
const targetDir = path.join(root, 'public')
const target = path.join(targetDir, 'db.json')

if (!fs.existsSync(source)) {
  console.error('未找到 db.json，跳过同步')
  process.exit(0)
}

fs.mkdirSync(targetDir, { recursive: true })
fs.copyFileSync(source, target)
console.log('已同步 db.json -> public/db.json')