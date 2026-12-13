import { createServer } from 'node:http'
import { readFile, readdir } from 'node:fs/promises'
import { extname } from 'node:path'
import { pathToFileURL } from 'node:url'
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.png': 'image/png',
}

export async function preview(port = 4173) {
  const app = '/snowlake/'
  const files = new Set(['index.html', ...(await readdir('dist/assets')).map((f) => 'assets/' + f)])
  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0]
    if (path === '/' || path === '/snowlake') return res.writeHead(302, { Location: app }).end()
    const file = path === app ? 'index.html' : path.slice(app.length)
    if (!path.startsWith(app) || !files.has(file)) return res.writeHead(404).end()
    try {
      const data = await readFile('dist/' + file)
      res.writeHead(200, { 'Content-Type': types[extname(file)], 'Content-Length': data.length })
      res.end(data)
    } catch {
      res.writeHead(500).end()
    }
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', resolve)
  })
  const url = 'http://127.0.0.1:' + server.address().port + app
  console.log(url)
  return { url, server }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await preview(Number(process.env.PORT || 4173))
