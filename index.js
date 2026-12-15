/**
 * 镜速 MirrorGo — DSH bundle：把「GitHub 镜像转换与本地测速」作为随包 skill 提供给 Agent。
 * 通过 ctx.skills.registerProvider() 注册，正文与脚本随包分发。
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

export const name = 'mirror-go'
export const inject = ['skills']

export function apply(ctx) {
  ctx.skills.registerProvider(() => provider)
}
