import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, resolve } from 'node:path'

const PORT = Number.parseInt(process.env.PORT || '8080', 10)
const HOST = '0.0.0.0'
const DIST_DIR = resolve(process.cwd(), 'dist')

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.vtt': 'text/vtt; charset=utf-8',
  '.srt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
}

function getCacheHeader(relPath) {
  if (relPath.startsWith('assets/')) {
    return 'public, max-age=31536000, immutable'
  }
  if (
    relPath === 'index.html' ||
    relPath === 'sw.js' ||
    relPath === 'manifest.webmanifest' ||
    relPath === 'manifest.json'
  ) {
    return 'no-cache'
  }
  return 'public, max-age=86400'
}

const server = createServer((req, res) => {
  const rawUrl = (req.url || '/').split('?')[0]
  let decodedPath = '/'
  try {
    decodedPath = decodeURIComponent(rawUrl)
  } catch {
    res.writeHead(400)
    res.end('Bad Request')
    return
  }

  const safePath = normalize(decodedPath).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^[/\\]+/, '')
  let filePath = join(DIST_DIR, safePath)

  // Security check: keep inside DIST_DIR
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403)
    res.end('Forbidden')
    return
  }

  let servedRel = safePath
  if (!safePath || !existsSync(filePath) || statSync(filePath).isDirectory()) {
    filePath = join(DIST_DIR, 'index.html')
    servedRel = 'index.html'
  }

  if (!existsSync(filePath)) {
    res.writeHead(404)
    res.end('Not Found')
    return
  }

  const ext = extname(filePath).toLowerCase()
  const mime = MIME_TYPES[ext] || 'application/octet-stream'
  const stat = statSync(filePath)

  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': stat.size,
    'Cache-Control': getCacheHeader(servedRel),
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff',
  })

  if (req.method === 'HEAD') {
    res.end()
    return
  }

  createReadStream(filePath).pipe(res)
})

server.listen(PORT, HOST, () => {
  console.log(`SinoDrama serving dist/ on http://${HOST}:${PORT}`)
})
