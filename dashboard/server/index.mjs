import { loadProjectEnv, readConfig } from './env.mjs'
import { createApiServer } from './api.mjs'

loadProjectEnv()
const port = Number(process.env.ANALYSIS_API_PORT || 8787)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('ANALYSIS_API_PORT 需要有效端口号')
const server = createApiServer({ config: readConfig() })
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? `分析服务端口 ${port} 已被占用，请配置 ANALYSIS_API_PORT` : '分析服务启动失败')
  process.exitCode = 1
})
server.listen(port, '127.0.0.1', () => console.log(`城域底线分析服务：http://127.0.0.1:${port}（仅本机；能力状态见 /api/health）`))
