import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { existsSync } from 'node:fs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const vite = resolve(root, 'node_modules/vite/bin/vite.js')
if (!existsSync(vite)) {
  console.error('请先在 dashboard 目录执行 npm ci，或双击项目根目录的“启动城域底线.cmd”。')
  process.exitCode = 1
} else {
  const children = []
  let stopping = false
  function stop(code = 0) {
    if (stopping) return
    stopping = true
    for (const child of children) if (child.exitCode === null) child.kill()
    process.exitCode = code
  }
  for (const args of [ ['server/index.mjs'], [vite, '--host', '127.0.0.1'] ]) {
    const child = spawn(process.execPath, args, { cwd: root, stdio: 'inherit', windowsHide: true })
    children.push(child)
    child.on('error', error => { console.error('本地进程启动失败：', error.code || '未知错误'); stop(1) })
    child.on('exit', code => { if (!stopping) stop(code || 0) })
  }
  process.on('SIGINT', () => stop())
  process.on('SIGTERM', () => stop())
  console.log('城域底线本地入口：http://127.0.0.1:5173/chengyu-bottomline/')
  console.log('同时运行页面和分析服务；按 Ctrl+C 停止。高德与 AI 凭据未配置时，仍可进行离线情景推演。')
}
