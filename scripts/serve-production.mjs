import { copyFile, mkdir, stat } from 'node:fs/promises'
import { createReadStream, existsSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { startWatch } from './poll-news.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '..')
const distDir = path.join(projectRoot, 'dist')
const seedDataPath = path.join(projectRoot, 'public/data/live-incidents.json')
const dataDir = path.resolve(process.env.LIVE_DATA_DIR ?? path.join(projectRoot, '.runtime-data'))
const liveDataPath = path.resolve(process.env.LIVE_DATA_OUTPUT_PATH ?? path.join(dataDir, 'live-incidents.json'))
const port = Number(process.env.PORT ?? 4173)

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}

async function ensureRuntimeData() {
  await mkdir(path.dirname(liveDataPath), { recursive: true })

  if (!existsSync(liveDataPath) && existsSync(seedDataPath)) {
    await copyFile(seedDataPath, liveDataPath)
  }
}

function sendText(response, statusCode, text, contentType = 'text/plain; charset=utf-8') {
  response.writeHead(statusCode, {
    'Cache-Control': 'no-store',
    'Content-Type': contentType,
  })
  response.end(text)
}

async function sendFile(response, filePath, cacheControl = 'public, max-age=31536000, immutable') {
  const fileStat = await stat(filePath)

  if (!fileStat.isFile()) {
    sendText(response, 404, 'Not found')
    return
  }

  response.writeHead(200, {
    'Cache-Control': cacheControl,
    'Content-Length': fileStat.size,
    'Content-Type': mimeTypes[path.extname(filePath)] ?? 'application/octet-stream',
  })
  createReadStream(filePath).pipe(response)
}

async function handleRequest(request, response) {
  const url = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`)

  if (url.pathname === '/healthz') {
    sendText(response, 200, 'ok')
    return
  }

  if (url.pathname === '/data/live-incidents.json') {
    await sendFile(response, liveDataPath, 'no-store')
    return
  }

  const decodedPath = decodeURIComponent(url.pathname)
  const staticPath = path.resolve(distDir, `.${decodedPath === '/' ? '/index.html' : decodedPath}`)

  if (!staticPath.startsWith(distDir)) {
    sendText(response, 403, 'Forbidden')
    return
  }

  try {
    await sendFile(response, staticPath)
  } catch {
    await sendFile(response, path.join(distDir, 'index.html'), 'no-cache')
  }
}

await ensureRuntimeData()

const server = createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    console.error(`[server] ${error.stack || error.message}`)
    sendText(response, 500, 'Internal server error')
  })
})

server.listen(port, () => {
  console.log(`[server] serving dist on http://0.0.0.0:${port}`)
  console.log(`[server] live data path: ${liveDataPath}`)
})

startWatch({ outputPath: liveDataPath }).catch((error) => {
  console.error(`[poll-news] production watcher failed: ${error.stack || error.message}`)
})
