#!/usr/bin/env node
/**
 * 生产产物静态服务器（零依赖）：用于本地核对 dist / 版本化部署目录。
 *  - 静态文件按 MIME 返回；
 *  - 非文件路径回退 index.html（Vue history 路由 /patrol 可直接访问）；
 *  - 发布清单与 route.json 不缓存，便于模拟发布切换。
 *
 * 用法：node scripts/serve-dist.mjs <dir> [port] [host]
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist'))
const port = Number(process.argv[3] ?? 4173)
const host = process.argv[4] ?? '127.0.0.1'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
}

function sendFile(res, filePath, status = 200, cache = true) {
  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Not Found')
      return
    }
    const ext = path.extname(filePath).toLowerCase()
    const headers = { 'Content-Type': MIME[ext] ?? 'application/octet-stream' }
    if (!cache || ext === '.json') headers['Cache-Control'] = 'no-store'
    res.writeHead(status, headers)
    res.end(data)
  })
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://${host}:${port}`)
  const pathname = decodeURIComponent(url.pathname)
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '')
  let filePath = path.join(dir, safePath)

  if (!filePath.startsWith(dir)) {
    res.writeHead(403)
    res.end('Forbidden')
    return
  }

  fs.stat(filePath, (statError, stat) => {
    if (!statError && stat.isFile()) {
      sendFile(res, filePath)
      return
    }
    // 目录或不存在：若是带扩展名的静态资源，直接 404（让恢复链路真实看到 404）；
    // 其余路径按 SPA 回退到 index.html。
    if (path.extname(pathname)) {
      sendFile(res, filePath, 404)
      return
    }
    sendFile(res, path.join(dir, 'index.html'))
  })
})

server.listen(port, host, () => {
  console.log(`[serve-dist] ${dir} on http://${host}:${port}`)
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)))
}
