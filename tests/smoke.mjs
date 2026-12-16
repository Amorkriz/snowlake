import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from '../scripts/preview.mjs'

const external = process.env.SNOWLAKE_URL
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: ['--enable-webgl', '--enable-unsafe-swiftshader'],
})
let server
async function testPage(url, { offline = false, touch = false } = {}) {
  const page = await browser.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 1360, height: 800 },
    hasTouch: touch,
    isMobile: touch,
    acceptDownloads: true,
  })
  const errors = [],
    requests = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 250))
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) requests.push(req.url())
  })
  if (offline) await page.context().setOffline(true)
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
  try {
    await page.locator('#boot').waitFor({ state: 'hidden', timeout: 70000 })
    assert.equal(await page.evaluate(() => !!document.querySelector('canvas').getContext('webgl2')), true)
    const source = await page.content()
    assert.doesNotMatch(source, /github\.com|amorkriz/i)
    assert.match(source, /three\.js authors/i)
    assert.match(await page.locator('#place').textContent(), /跟拍/)
    assert(!requests.some((f) => /\.(mp4|png)$/.test(f)), 'The film and original PNGs should load on demand')
    if (offline) assert.equal(requests.length, 0)
    console.log(
      'Loaded',
      offline ? 'offline' : touch ? 'touch' : 'desktop',
      requests.length,
      'network requests',
    )
    if (process.env.SNOWLAKE_SHOTS)
      await page.screenshot({
        path: process.env.SNOWLAKE_SHOTS + '-' + (offline ? 'offline' : touch ? 'touch' : 'desktop') + '.jpg',
        quality: 93,
      })
    const key = (k) => page.keyboard.press(k)
    const click = (s) => (touch ? page.tap(s) : page.click(s))
    const place = async (word) =>
      page.waitForFunction((t) => document.querySelector('#place').textContent.includes(t), word, {
        timeout: 9000,
      })
    if (touch) {
      await click('#mobF')
      await place('飞行')
      await click('#mobF')
      await click('#mapBtn')
      await page.locator('.trip').nth(4).tap()
      await page.waitForSelector('#context:not([hidden])')
      assert.match(await page.locator('#context').textContent(), /风铃/)
      await click('#context')
    } else {
      await key('e')
      await key('v')
      await place('第一人称')
      await key('f')
      await place('飞行')
      await key('r')
      await key('c')
      await page.waitForSelector('body.filmlook', { state: 'attached', timeout: 5000 })
      await page.mouse.click(230, 178)
      await page.waitForSelector('body:not(.filmlook)', { state: 'attached', timeout: 5000 })
      await key('3')
      await click('#context')
      await place('舟行')
      await key('e')
      await key('4')
      await key('e')
      assert.match(await page.locator('#context').textContent(), /点亮/)
      await key('2')
      await key('e')
      await page.waitForFunction(() => document.querySelector('#movie').currentTime > 0.25, null, {
        timeout: 30000,
      })
      await key('Escape')
      await key('r')
      await key('w')
      await key('g')
      await key('t')
      const [photo] = await Promise.all([page.waitForEvent('download'), key('p')])
      assert.match(photo.suggestedFilename(), /\.png$/)
    }
    assert.deepEqual(errors, [])
  } catch (e) {
    console.error(errors)
    throw e
  } finally {
    await page.close()
  }
}
try {
  const site = external ? { url: external } : await preview(0)
  server = site.server
  await testPage(site.url)
  await testPage(site.url, { touch: true })
  if (!external) await testPage(pathToFileURL('offline/snowlake.html').href, { offline: true })
  console.log('Snowlake checks passed')
} finally {
  await browser.close()
  server?.close()
}
