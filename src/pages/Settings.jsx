import { useState } from 'react'
import { api } from '../api.js'
import { useDb } from '../store.jsx'

export default function Settings() {
  const { db, mode, refresh, loading } = useDb()
  const [exporting, setExporting] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [tip, setTip] = useState('')

  async function resetLocal() {
    setResetting(true)
    setTip('')
    try {
      await api.resetLocal()
      await refresh()
      setTip('已恢复为仓库里的 db.json')
    } catch (err) {
      setTip(`恢复失败：${err.message || '未知错误'}`)
    } finally {
      setResetting(false)
    }
  }

  async function exportJson() {
    setExporting(true)
    setTip('')
    try {
      // 导出前先拉一次最新数据，避免页面数据比 db.json 旧
      const data = await api.all()
      const text = JSON.stringify(data, null, 2)
      const blob = new Blob([text], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'db.json'
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 2000)
      setTip(
        mode === 'static'
          ? `已导出 db.json（${Math.round(text.length / 1024)} KB），可以提交回仓库替换数据`
          : `已导出 db.json（${Math.round(text.length / 1024)} KB），覆盖回项目目录即可更新数据`
      )
    } catch (err) {
      setTip(`导出失败：${err.message || '未知错误'}`)
    } finally {
      setExporting(false)
    }
  }

  const stats = [
    { label: '武器记录', value: db.weapons.length },
    { label: '饮食记录', value: db.diets.length },
    { label: '下拉选项', value: db.options.length },
    { label: '选项分类', value: new Set(db.options.map((item) => item.category)).size },
  ]

  return (
    <>
      {mode === 'static' ? (
        <div className="banner info">
          <span>
            静态模式（GitHub Pages）：没有 Node 后端，改动只保存在当前浏览器的 localStorage，换设备或清缓存会丢失，改完记得导出 db.json 提交回仓库。
          </span>
        </div>
      ) : null}

      <div className="stat-grid">
        {stats.map((item) => (
          <div className="stat-card" key={item.label}>
            <b>{item.value}</b>
            <span>{item.label}</span>
          </div>
        ))}
      </div>

      <section className="panel">
        <div className="setting-row">
          <div className="setting-text">
            <strong>导出 JSON</strong>
            <p>把 db.json 里的全部数据（武器、饮食、下拉选项）打包成一个 JSON 文件下载到本地，可用于备份或迁移。</p>
          </div>
          <button type="button" className="btn primary" onClick={exportJson} disabled={exporting}>
            {exporting ? '导出中…' : '导出 JSON'}
          </button>
        </div>
        <div className="setting-row">
          <div className="setting-text">
            <strong>刷新数据</strong>
            <p>重新从服务端读取 db.json，手工改过文件后点这里同步到页面。</p>
          </div>
          <button type="button" className="btn ghost" onClick={refresh} disabled={loading}>
            {loading ? '刷新中…' : '刷新'}
          </button>
        </div>
        <div className="setting-row">
          <div className="setting-text">
            <strong>数据来源</strong>
            <p>
              {mode === 'static'
                ? '静态模式下的数据来自仓库里的 db.json（构建时打包进页面），修改后的数据存在浏览器中。'
                : '所有改动实时写入项目根目录的 db.json，可直接用编辑器打开查看。'}
            </p>
          </div>
          <code className="code-chip">{mode === 'static' ? 'localStorage + db.json' : 'admin/db.json'}</code>
        </div>
        {mode === 'static' ? (
          <div className="setting-row">
            <div className="setting-text">
              <strong>恢复仓库数据</strong>
              <p>清空本浏览器里的改动，重新读取随页面发布的 db.json。</p>
            </div>
            <button type="button" className="btn danger" onClick={resetLocal} disabled={resetting}>
              {resetting ? '恢复中…' : '恢复'}
            </button>
          </div>
        ) : null}
        {tip ? <p className="setting-tip">{tip}</p> : null}
      </section>
    </>
  )
}