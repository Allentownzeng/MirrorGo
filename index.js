/**
 * 镜速 MirrorGo — DSH bundle：
 *   1. 把「GitHub 镜像转换 + 本地测速」作为随包 skill 提供给 Agent（skill 脚本用 Python）。
 *   2. Host 半注册一个本地测速路由，供输入框面板同源调用（用 Node 原生 fetch，零依赖）。
 */
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

// BUNDLED_SKILL_RANK = 600（与 dsh-skill 内部常量一致，避免依赖内部包）
const BUNDLED_SKILL_RANK = 600

const PROVIDER_NAME = 'mirror-go'
const SKILL_BODY_URL = new URL('./assets/SKILL.md', import.meta.url)
const RESOURCE_BASE = {
  kind: 'directory',
  path: fileURLToPath(new URL('./assets/', import.meta.url)),
}
const INVOCATION = { modelInvocable: true, userInvocable: true }
const DESCRIPTION = '镜速 MirrorGo：把 GitHub 链接转换成国内镜像并测速，找出当前网络下最快/可用的镜像并复制。当用户给出 github.com 链接、抱怨 GitHub 下载慢/打不开、要求镜像/加速/mirror/ghproxy，或想不靠 AI 反复转换链接时使用。本地测速，零依赖 Python 脚本。'

const CANDIDATE = {
  name: PROVIDER_NAME,
  description: DESCRIPTION,
  invocation: INVOCATION,
  provider: PROVIDER_NAME,
  source: 'bundled',
  resourceBase: RESOURCE_BASE,
  rank: BUNDLED_SKILL_RANK,
  locator: SKILL_BODY_URL,
}

const provider = {
  name: PROVIDER_NAME,
  list: () => Promise.resolve([CANDIDATE]),
  async get() {
    return {
      name: CANDIDATE.name,
      description: CANDIDATE.description,
      invocation: CANDIDATE.invocation,
      provider: CANDIDATE.provider,
      source: CANDIDATE.source,
      resourceBase: RESOURCE_BASE,
      content: await readFile(SKILL_BODY_URL, 'utf8'),
    }
  },
}

// ---- 面板测速用的候选池（与 gh-mirror.py / client.js 保持一致；只增不删）----
const UA = 'Mozilla/5.0 (compatible; gh-mirror-speedtest/1.0)'
const DL_PREFIXES = [
  'https://ghproxy.net/', 'https://gh-proxy.com/', 'https://moeyy.cn/gh-proxy/',
  'https://github.akams.cn/', 'https://ghfast.top/', 'https://ghproxy.cn/',
  'https://ghproxy.cc/', 'https://ghproxy.link/', 'https://gh-proxy.net/',
  'https://github.moeyy.xyz/', 'https://ghproxy-9d2.pages.dev/', 'https://gh.llkk.cc/',
  'https://hub.fastgit.org/', 'https://gh-proxy.org/', 'https://proxy.ghproxy.cn/',
  'https://ghp.li/', 'https://ghproxy.my/', 'https://download.fastgit.org/',
  'https://ghfile.geeknote.cn/',
]
const WEB_MIRRORS = [
  'bgithub.xyz', 'kkgithub.com', 'gitclone.com', 'github.ur1.fun',
  'github.com.cnpmjs.org', 'ghfast.top', 'github.moeyy.xyz', 'gitcode.net',
  'hub.fastgit.xyz', 'bgithub.me', 'hub.gitmirror.com', 'u2g.apskun.com',
]
// v0.1.5：高校/云厂商 GitHub Release 镜像（白名单制，只对 releases/download 链接有效）
const RELEASE_MIRRORS = [
  'https://mirrors.tuna.tsinghua.edu.cn/github-release/',
  'https://mirrors.aliyun.com/github/releases/',
  'https://mirrors.ustc.edu.cn/github-release/',
  'https://mirrors.bfsu.edu.cn/github-release/',
]

function isWebPage(url) {
  const page = /^https?:\/\/(www\.)?github\.com\//i.test(url)
  const download = /releases\/download|\/archive\/|\.git($|\?|#)|raw\.githubusercontent\.com/i.test(url)
  return page && !download
}

function convert(raw) {
  let url = String(raw || '').trim()
  if (!url) return null
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url
  if (isWebPage(url)) {
    const rest = url.replace(/^https?:\/\/(www\.)?github\.com\/?/i, '')
    return { kind: 'web', type: '网页浏览 · 镜像域名', links: WEB_MIRRORS.map((m) => 'https://' + m + '/' + rest) }
  }
  const links = DL_PREFIXES.map((p) => p + url)
  if (/github\.com\/[^/]+\/[^/]+\/releases\/download\//i.test(url)) {
    const rest = url.replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    links.push(...RELEASE_MIRRORS.map((p) => p + rest))
  }
  return { kind: 'download', type: '文件下载 · 加速前缀', links }
}

async function measure(url, timeoutMs) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  const start = Date.now()
  try {
    const resp = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal, redirect: 'follow' })
    // 读第一块数据才算真通，避免只测到连接建立
    if (resp.body) {
      const reader = resp.body.getReader()
      await reader.read()
      reader.releaseLock?.()
    }
    return { ok: true, ms: Date.now() - start }
  } catch {
    return { ok: false, ms: Date.now() - start }
  } finally {
    clearTimeout(timer)
  }
}

function sendJson(res, status, obj) {
  try {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(obj))
  } catch { /* 连接可能已断开 */ }
}

export const name = 'mirror-go'
export const inject = ['skills']

export function apply(ctx) {
  ctx.skills.registerProvider(() => provider)

  // Host 半：本地测速路由。浏览器面板同源 fetch，绕过跨域。
  // 必须用 ctx.inject 声明 webServer 依赖：
  //  ① Cordis 要求访问服务前先 inject，直接读 ctx.webServer 会抛
  //     "cannot get property webServer without inject"；
  //  ② 重启后加载顺序可能让 webServer 晚于本插件注册，inject 会等它就绪再执行，
  //     避免路由注册不上；回调上下文 webCtx 持有正确 inject，访问不再报错。
  // 无 webServer 的 profile（纯 CLI）回调不执行，skill 仍正常、路由静默跳过。
  ctx.inject(['webServer'], (webCtx) => webCtx.effect(() => {
    const off = webCtx.webServer.register({
      kind: 'exact',
      path: '/mirror-go/speedtest',
      // 本机回环上的只读测速接口：无副作用、无敏感数据。用 anonymous 避免面板
      // 因会话凭据细节拿不到结果；Connection 的 source 检查仍会生效。
      auth: 'anonymous',
      handler: async (req, res) => {
        try {
          const url = new URL(req.url || '/', 'http://localhost')
          const raw = url.searchParams.get('url') || ''
          const timeout = Math.min(30, Math.max(1, Number(url.searchParams.get('timeout')) || 8)) * 1000
          const result = convert(raw)
          if (!result) return sendJson(res, 400, { error: '请提供 GitHub 链接' })

          const site = await measure('https://github.com', timeout)
          const measured = await Promise.all(result.links.map((u) => measure(u, timeout)))
          let rows = result.links.map((u, i) => ({
            url: u, ok: measured[i].ok, ms: measured[i].ms, i,
          }))
          rows.sort((a, b) => (Number(b.ok) - Number(a.ok)) || (a.ms - b.ms))
          const best = rows.find((r) => r.ok) || null
          const fastestI = best ? best.i : -1

          const payload = {
            input: String(raw).trim(),
            kind: result.kind,
            type: result.type,
            github_site: { reachable: site.ok, ms: site.ok ? site.ms : null },
            fastest: best ? best.url : null,
            all_reachable: Boolean(best),
            results: rows.slice().sort((a, b) => a.i - b.i).map((r) => ({
              url: r.url,
              ok: r.ok,
              ms: r.ok ? r.ms : null,
              fastest: r.i === fastestI,
              label: !r.ok ? '超时/不可达' : (r.i === fastestI ? r.ms + 'ms · 最快' : r.ms + 'ms'),
            })),
          }
          return sendJson(res, 200, payload)
        } catch (err) {
          return sendJson(res, 500, { error: String(err?.message ?? err) })
        }
      },
    })
    return typeof off === 'function' ? off : (off?.dispose ? () => off.dispose() : undefined)
  }, 'mirror-go: speedtest route'))
}
