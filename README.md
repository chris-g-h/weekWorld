# 七日世界 · 后台管理

一个不用数据库的简易后台管理系统，前端 React + Vite，数据全部存在项目根目录的 `db.json` 里。

## 启动

双击 `启动.cmd`，或手动执行：

```bash
npm install     # 首次运行
npm run dev     # 开发模式，默认 http://127.0.0.1:5178/
```

生产模式（构建后用 Node 起服务，接口与静态页面同一个进程）：

```bash
npm run build
npm run serve   # http://127.0.0.1:5178/
```

## 在线访问（GitHub Pages）

- 站点：https://chris-g-h.github.io/weekWorld/
- 代码：Gitee `https://gitee.com/AkiYafei/week-world.git`、GitHub `https://github.com/chris-g-h/weekWorld.git` 双远程，`git push github main` / `git push origin main`
- 推送 `main` 后由 `.github/workflows/deploy.yml` 自动构建并部署，约 1～2 分钟生效
- Pages 上没有 Node 后端，页面自动进入**静态模式**：数据来自打包进去的 `db.json`，改动只存在浏览器 localStorage，可在「系统设置」里导出 `db.json` 提交回仓库来更新全员数据

构建时 `prebuild` 会把 `db.json` 复制成 `public/db.json` 再打包，所以仓库里的数据改了，重新部署就会同步到线上。

## 一键发布（导出并发布）

在本机 `npm run dev` 下打开「系统设置」，点「导出并发布」会依次：

1. 下载 `db.json` 到本地备份
2. `POST /api/publish`：把当前数据写回项目根目录的 `db.json`
3. `git add db.json` → `git diff --cached` → `git remote` → `git commit` → `git rev-list` → `git push github` / `git push origin`
4. 推送触发 GitHub Actions，自动重新部署 Pages（约 1～2 分钟）

「发布日志」会把上面每条 git 命令、耗时和执行结果都列出来：没有改动时明确写「跳过 commit / push」；`LF will be replaced by CRLF` 这类自动换行提示会被过滤掉，不会看着像报错。

如果 `db.json` 没有新改动，但本地还有没推送的提交，点发布会把它们一并推到 github / origin，日志里会注明推了几个提交。

实现位置：`server/publish.mjs`（git 操作，自动读取 Windows 系统代理）、`server/api.mjs`（`POST /api/publish` 路由）。因为要操作本地仓库，这个按钮只在本地服务端模式下可用，Pages 上是禁用状态。

## 用 Python 发布（不依赖浏览器）

不想开网页时，双击 `发布.cmd` 或在项目目录执行：

```bash
python publish.py            # git add db.json → commit → push github/origin
python publish.py --dry-run  # 只看有没有变化
python publish.py --watch    # 监听 db.json，改完自动推送（默认 3 秒轮询）
python publish.py --api      # 走 GitHub REST API 上传，需要 GITHUB_TOKEN 环境变量
```

- 默认走 git，复用本机已保存的 GitHub 凭据，会自动读取 Windows 系统代理
- `--api` 适合没有装 git 的机器，`export GITHUB_TOKEN=xxx`（只需该仓库 Contents 读写权限）后即可上传
- 脚本只用标准库，Python 3.8+ 即可运行
- 局限和页面按钮一样：必须跑在持有凭据的那台机器上

## 六个菜单

| 菜单 | 说明 |
| --- | --- |
| 武器资料 | 表格列：武器、枪支种类、枪支属性、食物1、食物2、饮品1、饮品2。右上角「新增」弹出七个下拉菜单的表单，其中食物1/食物2 共用同一份食物清单、饮品1/饮品2 共用同一份饮品清单；点击表格里的食物/饮品名称会跳到饮食资料并自动筛选；支持按种类/属性/食物/饮品筛选、搜索、编辑、删除 |
| 饮食资料 | 食物、饮品两类明细数据（分类、名称、效果、稀缺材料），支持按分类和效果筛选、搜索、新增、编辑、删除 |
| 模组资料 | 一条记录 = 一个模组 + 一种后缀。表格列：部位、模组名称、后缀、核心效果、获取来源、备注（「后缀词条」列已移除）。已按 32 个后缀（生存/异能/暴烈/精准/通用/月兆/月守/御空/坠星/盈律/虚实/蛮荒/幻境/抗争/共振 及各自的「异能」版，加灼烧、电涌、冰霜漩涡、猎人标记、重装阵地、不稳定爆弹、快枪手、弹射、碎弹）与 88 个模组做全排列，共 2904 条；按部位/后缀筛选后可勾选、全选筛选结果批量删除不存在的组合。支持分页（每页 50/100/200）、搜索、新增、编辑、删除 |
| 所需模组 | 两个下拉：模组（按部位分组，格式「模组名 · 后缀」，可用搜索框缩小范围）和等级（1-18 级，18 级标记为闪光）。选中后点「添加」进入清单，清单里可逐条改等级或移除；点「保存」写入浏览器 localStorage（key：`week-world-needed-mods`），刷新页面自动恢复，不上传服务端 |
| 下拉数据 | 维护上面所有下拉菜单的可选项，额外显示每个选项被多少条武器或模组资料引用，删除有引用的选项会提示；支持勾选多条（含表头全选当前筛选结果）后批量删除 |
| 系统设置 | 显示各表记录数，「导出并发布」一键写回 db.json 并提交推送到双远端（触发 Pages 部署），「导出 JSON」仅下载备份，「刷新」重新从服务端读取数据 |

## 数据结构（db.json）

```json
{
  "options": [{ "id": "opt-w-1", "category": "weapon", "name": "大白鲨" }],
  "weapons": [{ "id": "wpn-1", "weapon": "大白鲨", "weaponType": "手枪", "weaponAttr": "不稳定爆弹", "food1": "畸变带骨香肠", "food2": "", "drink1": "星尘能量饮料", "drink2": "" }],
  "diets":   [{ "id": "diet-1", "category": "food", "name": "畸变带骨香肠", "effect": "BOSS伤害提高", "materials": "变异羊肚菌、牛奶", "note": "" }],
  "mods":    [{ "id": "mod-1", "slot": "全部位", "name": "生命强化", "suffix": "生存", "effect": "生命值上限 +12%", "source": "各收容井 / 拟态商店", "note": "任何部位都能装" }]
}
```

- `category` 取值：`weapon`（武器）/ `weaponType`（枪支种类）/ `weaponAttr`（枪支属性）/ `food`（食物）/ `drink`（饮品）/ `modSlot`（模组部位）/ `modSuffix`（模组后缀）
- `weapons` 里存的是选项名称（字符串），和 `options` 的 `name` 对应；`food1`、`food2` 都从 `food` 里选，`drink1`、`drink2` 都从 `drink` 里选
- `mods` 的 `slot`、`suffix` 同样存选项名称，分别对应 `options` 里的 `modSlot`、`modSuffix`

## 批量导入

- `node scripts/seed-weapons.mjs` 按脚本内的清单重建武器、枪支种类、枪支属性三类下拉选项和全部武器记录
- `node scripts/seed-diets.mjs` 按脚本内的清单重建食物、饮品两类下拉选项和全部饮食资料
- `node scripts/seed-mods.mjs` 按脚本内的清单重建模组部位、模组后缀两类下拉选项和全部模组资料

三个脚本互不影响，改完清单重跑即可。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/db` | 读取整库 |
| GET | `/api/:coll` | 读取集合（coll = weapons / diets / options） |
| POST | `/api/:coll` | 新增，自动生成 id |
| PUT | `/api/:coll/:id` | 修改 |
| DELETE | `/api/:coll/:id` | 删除 |
| POST | `/api/:coll/bulk-delete` | 批量删除，body：`{"ids":["id1","id2"]}` |

写入采用「临时文件 + 重命名」，并对并发写做串行化，避免 `db.json` 被写坏。

## 目录

```
admin/
├─ db.json                  # 数据（直接编辑也生效，刷新页面即可）
├─ index.html
├─ vite.config.js           # 开发服务器 + /api 中间件
├─ server.mjs               # 生产模式服务器（静态资源 + /api）
├─ server/api.mjs           # 增删改查逻辑，dev 与 prod 共用
├─ scripts/
│  ├─ seed-weapons.mjs      # 批量导入武器数据
│  └─ seed-diets.mjs        # 批量导入食物饮品数据
└─ src/
   ├─ App.jsx               # 侧边栏布局与路由
   ├─ store.jsx             # 全局数据与增删改查封装
   ├─ api.js                # 请求封装
   ├─ constants.js          # 分类定义
   ├─ styles.css
   ├─ components/           # Modal、ConfirmDialog
   └─ pages/                # Weapons、Diets、Options
```