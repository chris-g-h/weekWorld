import { useState } from 'react'
import { api, hasLocalChanges } from '../api.js'
import { useDb } from '../store.jsx'

function downloadJson(data) {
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
  return Math.round(text.length / 1024)
}

export default function Settings() {
  const { db, mode, refresh, loading } = useDb()
  const [exporting, setExporting] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [tip, setTip] = useState('')
  const [logs, setLogs] = useState([])

  const isServer = mode !== 'static'
  const localChanges = mode === 'static' && hasLocalChanges()

  async function exportJson() {
    setExporting(true)
    setTip('')
    try {
      // 先拉一次最新数据，避免页面数据比 db.json 旧
      const data = await api.all()
      const kb = downloadJson(data)
      setTip(`已导出 db.json（${kb} KB）`)
    } catch (err) {
      setTip(`导出失败：${err.message || '未知错误'}`)
    } finally {
      setExporting(false)
    }
  }

  async function publishAll() {
    setPublishing(true)
    setTip('')
    setLogs([])
    try {
      const data = await api.all()
      const kb = downloadJson(data)
      const result = await api.publish(data)
      setLogs(result.steps || [])
      const pushedNames = (result.pushed || []).filter((item) => item.ok).map((item) => item.name)
      if (!result.changed && pushedNames.length > 0) {
        setTip(
          `已导出 db.json（${kb} KB）。db.json 没有新改动，但本地有 ${result.ahead || 0} 个提交未推送，已一并推送到 ${pushedNames.join('、')}`
        )
      } else if (!result.changed) {
        setTip(`已导出 db.json（${kb} KB），本地与远端一致，没有需要提交或推送的内容`)
      } else {
        setTip(
          `已导出并发布（${kb} KB）：db.json 已更新，提交并推送到 ${pushedNames.join('、') || '远端'}，GitHub Actions 会自动部署`
        )
      }
      await refresh()
    } catch (err) {
      setLogs(err.result?.steps || [])
      setTip(`发布失败：${err.message || '未知错误'}`)
      await refresh()
    } finally {
      setPublishing(false)
    }
  }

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

  const stats = [
    { label: '武器记录', value: db.weapons.length },
    { label: '饮食记录', value: db.diets.length },
    { label: '模组记录', value: db.mods.length },
    { label: '下拉选项', value: db.options.length },
    { label: '选项分类', value: new Set(db.options.map((item) => item.category)).size },
  ]

  return (
    <>
      {mode === 'static' ? (
        <div className="banner info">
          <span>
            静态模式（GitHub Pages）：没有 Node 后端，改动只保存在当前浏览器的 localStorage，换设备或清缓存会丢失，改完记得导出 db.json 提交回仓库。
            {localChanges
              ? '（当前浏览器里有未导出的改动，页面会优先显示这份本地数据；点「恢复」可丢弃它回到仓库版本）'
              : '（当前显示的是随页面发布的最新 db.json）'}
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
            <strong>导出并发布</strong>
            <p>
              下载 db.json → 覆盖本项目里的 db.json → 自动提交并推送到 GitHub / Gitee，推送后 GitHub Actions
              会自动构建部署到 Pages。
              {isServer ? '' : '（需要在本机 npm run dev 下使用，静态托管页面无法操作本地仓库）'}
            </p>
          </div>
          <button
            type="button"
            className="btn primary"
            onClick={publishAll}
            disabled={publishing || !isServer}
            title={isServer ? '' : '请在本机运行 npm run dev 后使用'}
          >
            {publishing ? '发布中…' : '导出并发布'}
          </button>
        </div>
        <div className="setting-row">
          <div className="setting-text">
            <strong>仅导出 JSON</strong>
            <p>只下载 db.json 到本地做备份，不改动仓库。</p>
          </div>
          <button type="button" className="btn ghost" onClick={exportJson} disabled={exporting}>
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

      {logs.length > 0 ? (
        <section className="panel publish-log">
          <div className="publish-log-head">
            <strong>发布日志</strong>
            <span className="muted">每次执行 git 命令的结果</span>
          </div>
          {logs.map((step, index) => (
            <div
              className={`publish-step${step.ok ? '' : ' failed'}${step.note ? ' note' : ''}`}
              key={`${step.cmd}-${index}`}
            >
              <div className="publish-cmd">
                <span className={`dot ${step.ok ? 'ok' : 'fail'}`} />
                {step.note ? <span className="muted">{step.cmd.replace(/^#\s*/, '')}</span> : <code>{step.cmd}</code>}
                {step.ms ? <span className="muted">{(step.ms / 1000).toFixed(1)}s</span> : null}
              </div>
              {step.output ? <pre>{step.output}</pre> : null}
            </div>
          ))}
        </section>
      ) : null}
    </>
  )
}