import { execFile, execFileSync } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)

/** 从 Windows 系统代理设置里取代理地址，本机访问 GitHub 需要它 */
function detectSystemProxy() {
  if (process.env.HTTPS_PROXY || process.env.https_proxy) return {}
  if (process.platform !== 'win32') return {}
  try {
    const out = execFileSync(
      'reg',
      ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'],
      { encoding: 'utf8' }
    )
    if (!/ProxyEnable\s+REG_DWORD\s+0x1/i.test(out)) return {}
    const match = out.match(/ProxyServer\s+REG_SZ\s+(.+)/i)
    if (!match) return {}
    let server = match[1].trim()
    // 形如 http=127.0.0.1:7897;https=127.0.0.1:7897 时取 https 那条
    if (server.includes('=')) {
      const pairs = Object.fromEntries(
        server.split(';').map((part) => {
          const [scheme, value] = part.split('=')
          return [scheme?.trim().toLowerCase(), value?.trim()]
        })
      )
      server = pairs.https || pairs.http || ''
    }
    if (!server) return {}
    const proxy = /^https?:\/\//.test(server) ? server : `http://${server}`
    return { HTTPS_PROXY: proxy, HTTP_PROXY: proxy }
  } catch {
    return {}
  }
}

async function git(root, args, env) {
  const started = Date.now()
  try {
    const { stdout, stderr } = await run('git', args, {
      cwd: root,
      env: { ...process.env, ...env, GIT_TERMINAL_PROMPT: '0' },
      timeout: 120000,
      maxBuffer: 10 * 1024 * 1024,
    })
    return {
      cmd: `git ${args.join(' ')}`,
      ok: true,
      ms: Date.now() - started,
      output: `${stdout}${stderr}`.trim(),
    }
  } catch (err) {
    return {
      cmd: `git ${args.join(' ')}`,
      ok: false,
      ms: Date.now() - started,
      output: `${err.stdout || ''}${err.stderr || ''}${err.message || ''}`.trim(),
    }
  }
}

/**
 * 把数据写回 db.json，提交并推送到远端，推送后由 GitHub Actions 自动部署。
 * @param {object} options
 * @param {string} options.root 项目根目录
 * @param {object} options.data 完整数据库对象
 * @param {(dbPath: string, data: object) => void} options.write 写入函数（复用 api.mjs 里的原子写）
 */
export async function publishDb({ root, data, write }) {
  const dbPath = path.join(root, 'db.json')
  write(dbPath, data)

  const env = detectSystemProxy()
  const steps = []

  const add = await git(root, ['add', 'db.json'], env)
  steps.push(add)
  if (!add.ok) return { ok: false, changed: false, steps, error: '暂存 db.json 失败' }

  const staged = await git(root, ['diff', '--cached', '--quiet', '--', 'db.json'], env)
  // diff --quiet 有差异时退出码为 1，被 promisify 当成失败
  const hasChange = !staged.ok

  if (!hasChange) {
    return { ok: true, changed: false, steps, error: '' }
  }

  const stamp = new Date().toLocaleString('zh-CN', { hour12: false })
  const commit = await git(root, ['commit', '-m', `chore: 更新 db.json（${stamp}）`], env)
  steps.push(commit)
  if (!commit.ok) return { ok: false, changed: true, steps, error: '提交失败' }

  const remotesRaw = await git(root, ['remote'], env)
  const remotes = remotesRaw.ok ? remotesRaw.output.split(/\r?\n/).filter(Boolean) : []
  const targets = ['github', 'origin'].filter((name) => remotes.includes(name))
  if (targets.length === 0) {
    return { ok: false, changed: true, steps, error: '没有配置 github 或 origin 远端' }
  }

  const pushed = []
  for (const name of targets) {
    const result = await git(root, ['push', name, 'HEAD:main'], env)
    steps.push({ ...result, cmd: `git push ${name} HEAD:main` })
    pushed.push({ name, ok: result.ok })
  }

  const failed = pushed.filter((item) => !item.ok)
  return {
    ok: failed.length === 0,
    changed: true,
    pushed,
    steps,
    error: failed.length ? `${failed.map((item) => item.name).join('、')} 推送失败` : '',
  }
}