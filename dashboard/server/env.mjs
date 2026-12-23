import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

// Read only the two documented project locations. Values are never logged.
export function loadProjectEnv(env = process.env) {
  const dashboardRoot = fileURLToPath(new URL('../', import.meta.url))
  for (const file of [resolve(dashboardRoot, '../.env'), resolve(dashboardRoot, '.env')]) {
    let source
    try { source = readFileSync(file, 'utf8') } catch (error) {
      if (error.code === 'ENOENT') continue
      throw new Error('无法读取项目环境配置')
    }
    for (const line of source.split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
      if (!match || Object.hasOwn(env, match[1])) continue
      let value = match[2]
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1)
      else value = value.replace(/\s+#.*$/, '')
      env[match[1]] = value
    }
  }
  return env
}

export function readConfig(env = process.env) {
  const amapKey = (env.AMAP_API_KEY || env.AMAP_KEY || '').trim()
  const llmKey = (env.LLM_API_KEY || env.OPENAI_API_KEY || '').trim()
  const llmModel = (env.LLM_MODEL || env.OPENAI_MODEL || '').trim()
  const llmBase = (env.LLM_BASE_URL || env.OPENAI_BASE_URL || 'https://api.openai.com/v1').trim()
  let llmUrl = null
  try {
    const parsed = new URL(llmBase.replace(/\/$/, '') + '/chat/completions')
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)
    if ((parsed.protocol === 'https:' || (local && parsed.protocol === 'http:')) && !parsed.username && !parsed.password && !parsed.search && !parsed.hash) llmUrl = parsed.toString()
  } catch { /* Invalid configuration is exposed as unavailable, never as a URL. */ }
  return {
    amapKey,
    llmKey,
    llmModel,
    llmUrl,
    allowedOrigins: (env.API_ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean),
  }
}
