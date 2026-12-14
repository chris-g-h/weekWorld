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

/** 换行符警告是 git 的自动转换提示，不是错误，日志里去掉免得看着像失败 */
function cleanOutput(text) {
  return String(text || '')
    .split(/\r?\n/)
    .filter((line) => !/LF will be replaced by CRLF|CRLF will be replaced by LF/i.test(line))
    .join('\n')
    .trim()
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
      output: cleanOutput(`${stdout}${stderr}`),
    }
  } catch (err) {
    return {
      cmd: `git ${args.join(' ')}`,
      ok: false,
      ms: Date.now() - started,
      output: cleanOutput(`${err.stdout || ''}${err.stderr || ''}${err.message || ''}`),
    }
  }
}

/** 不是真的执行了 git，只是往日志里写一行说明，方便看懂流程 */
function note(text, output = '') {
  return { cmd: text, ok: true, ms: 0, output, note: true }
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
  if (!add.ok) return { ok: false, changed: false, pushed: [], steps, error: '暂存 db.json 失败' }

  // diff --quiet 有差异时退出码为 1，被 promisify 当成失败，这里要当成「有改动」
  const diff = await git(root, ['diff', '--cached', '--quiet', '--', 'db.json'], env)
  const hasChange = !diff.ok
  steps.push({
    cmd: 'git diff --cached --quiet -- db.json',
    ok: true,
    ms: diff.ms,
    output: hasChange ? '有改动，继续 commit' : '无改动',
  })

  const remotesRaw = await git(root, ['remote'], env)
  const remotes = remotesRaw.ok ? remotesRaw.output.split(/\r?\n/).filter(Boolean) : []
  const targets = ['github', 'origin'].filter((name) => remotes.includes(name))
  steps.push({ ...remotesRaw, cmd: 'git remote', output: remotes.join('\n') || '（没有配置任何远端）' })
  if (targets.length === 0) {
    return { ok: false, changed: hasChange, pushed: [], steps, error: '没有配置 github 或 origin 远端' }
  }

  if (hasChange) {
    const stamp = new Date().toLocaleString('zh-CN', { hour12: false })
    const commit = await git(root, ['commit', '-m', `chore: 更新 db.json（${stamp}）`], env)
    steps.push(commit)
    if (!commit.ok) return { ok: false, changed: true, pushed: [], steps, error: '提交失败' }
  } else {
    steps.push(note('# db.json 与上次提交一致，跳过 commit'))
  }

  // 本地领先远端多少提交：没有新数据改动时，靠它判断要不要顺手把待推送提交推上去
  let ahead = 0
  for (const name of targets) {
    const count = await git(root, ['rev-list', '--count', `${name}/main..HEAD`], env)
    steps.push(count)
    if (count.ok) ahead = Math.max(ahead, Number(count.output.trim()) || 0)
  }

  if (!hasChange && ahead === 0) {
    steps.push(note('# 本地与远端一致，无需推送'))
    return { ok: true, changed: false, pushed: [], steps, error: '' }
  }

  if (!hasChange) {
    steps.push(note(`# db.json 无改动，但本地有 ${ahead} 个提交未推送，一并推送`))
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
    changed: hasChange,
    ahead,
    pushed,
    steps,
    error: failed.length ? `${failed.map((item) => item.name).join('、')} 推送失败` : '',
  }
}