import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { DbProvider, useDb } from './store.jsx'
import Weapons from './pages/Weapons.jsx'
import Diets from './pages/Diets.jsx'
import Mods from './pages/Mods.jsx'
import NeededMods from './pages/NeededMods.jsx'
import Options from './pages/Options.jsx'
import Settings from './pages/Settings.jsx'

const NAV = [
  { to: '/weapons', label: '武器资料', desc: '维护武器与配餐搭配，点击食物/饮品可跳到饮食资料' },
  { to: '/diets', label: '饮食资料', desc: '维护食物1、食物2、饮品1、饮品2 的详细数据' },
  { to: '/mods', label: '模组资料', desc: '按部位维护模组本体，记录核心效果、备注，支持按部位与后缀筛选' },
  { to: '/needed', label: '所需模组', desc: '自选需要的模组与 1-18 级（18 级为闪光），保存到本机浏览器' },
  { to: '/options', label: '下拉数据', desc: '维护各表格下拉菜单的可选项' },
  { to: '/settings', label: '系统设置', desc: '导出数据备份，查看数据来源' },
]

function Shell() {
  const { loading, error, notice, clearError } = useDb()
  const location = useLocation()
  const current = NAV.find((item) => location.pathname.startsWith(item.to)) || NAV[0]

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">七</span>
          <span>
            七日世界
            <small>后台管理</small>
          </span>
        </div>
        <nav className="nav">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">数据源：db.json</div>
      </aside>

      <main className="main">
        <header className="page-head">
          <h1>{current.label}</h1>
          <p>{current.desc}</p>
        </header>

        {error ? (
          <div className="banner danger">
            <span>{error}</span>
            <button type="button" className="banner-close" onClick={clearError}>
              ×
            </button>
          </div>
        ) : null}

        {loading ? (
          <div className="panel loading">数据加载中…</div>
        ) : (
          <Routes>
            <Route path="/" element={<Navigate to="/weapons" replace />} />
            <Route path="/weapons" element={<Weapons />} />
            <Route path="/diets" element={<Diets />} />
            <Route path="/mods" element={<Mods />} />
            <Route path="/needed" element={<NeededMods />} />
            <Route path="/options" element={<Options />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/weapons" replace />} />
          </Routes>
        )}
      </main>

      {notice ? <div className="toast">{notice}</div> : null}
    </div>
  )
}

export default function App() {
  return (
    <DbProvider>
      <Shell />
    </DbProvider>
  )
}