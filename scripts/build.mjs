import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { parse } from 'node:path'
import { build } from 'esbuild'
import sharp from 'sharp'

const offline = process.argv.includes('--offline')
const out = offline ? 'offline' : 'dist'
const names = [
  'ao.jpg',
  'bark.jpg',
  'brush.png',
  'memory.mp4',
  'oak.jpg',
  'peaks.png',
  'photo.jpg',
  'powder.jpg',
  'rock.jpg',
  'score.mp3',
  'silt.jpg',
  'snow.jpg',
  'treeline.png',
  'walker.png',
  'woodgroove.jpg',
]
const mime = { '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.png': 'image/png' }
const art = {},
  originals = {}
await rm(out, { recursive: true, force: true })
await mkdir(offline ? out : out + '/assets', { recursive: true })

async function emit(name, data) {
  const { name: stem, ext } = parse(name)
  const hash = createHash('sha256').update(data).digest('hex').slice(0, 16)
  const path = 'assets/' + stem + '-' + hash + ext
  await writeFile(out + '/' + path, data)
  return './' + path
}

// The public build streams the film and keeps the full PNG art available
// for explicit downloads. Offline mode keeps everything in one document.
for (const file of names) {
  const bytes = await readFile('assets/' + file)
  const { name, ext } = parse(file)
  if (offline) {
    art[name] = 'data:' + mime[ext] + ';base64,' + bytes.toString('base64')
  } else if (ext === '.png') {
    originals[name] = await emit(file, bytes)
    const web = await sharp(bytes)
      .webp({ quality: 93, alphaQuality: 100, effort: 5, smartSubsample: true })
      .toBuffer()
    art[name] = await emit(name + '.webp', web)
  } else art[name] = await emit(file, bytes)
}

const result = await build({
  entryPoints: ['src/world.js'],
  platform: 'browser',
  format: 'iife',
  target: 'es2020',
  minify: true,
  write: false,
  bundle: true,
  legalComments: 'inline',
  plugins: [
    {
      name: 'snowlake-assets',
      setup(builder) {
        builder.onResolve({ filter: /^snowlake:assets$/ }, () => ({
          path: 'manifest',
          namespace: 'snowlake',
        }))
        builder.onLoad({ filter: /.*/, namespace: 'snowlake' }, () => ({
          contents: 'export const ART=' + JSON.stringify(art) + ',originals=' + JSON.stringify(originals),
        }))
      },
    },
  ],
})
const js = result.outputFiles[0].text
const script = offline
  ? '<script>' + js.replaceAll('</script>', '<\\/script>') + '</script>'
  : '<script src="' + (await emit('snowlake.js', js)) + '"></script>'
const template = await readFile('src/index.html', 'utf8')
if (!template.includes('<!-- SNOWLAKE_APP -->')) throw new Error('Missing script placeholder')
const threeLicense = await readFile('node_modules/three/LICENSE', 'utf8')
// Use the project byline in distributed pages. Keep third-party notices verbatim.
const projectLicense = (await readFile('LICENSE', 'utf8')).replace(
  'Copyright (c) 2026 Amorkriz',
  'Copyright (c) 2026 Snowlake author',
)
const html = template
  .replace('<!-- SNOWLAKE_APP -->', () => script)
  .replace('THREE-LICENSE', () => 'Snowlake code\n' + projectLicense + '\nThree.js\n' + threeLicense)
const output = offline ? 'offline/snowlake.html' : 'dist/index.html'
await writeFile(output, html)
console.log('Built ' + output)
