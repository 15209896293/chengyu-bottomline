import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright'

let server, browser
const url = 'http://127.0.0.1:5198/chengyu-bottomline/'
const names = ['认识现状', '设定地震', '连锁影响', '准备方案', '参数与不确定性', '分析依据与范围', '极端情景检查']

before(async () => {
  server = await createServer({ server: { host: '127.0.0.1', port: 5198, strictPort: true } })
  await server.listen()
  const channel = process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined)
  browser = await chromium.launch({ headless: true, ...(channel ? { channel } : {}) })
})

after(async () => {
  await browser?.close()
  await server?.close()
})

async function openPage(width) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, acceptDownloads: true })
  page.testErrors = []
  page.on('pageerror', error => page.testErrors.push(error.message))
  await page.route('**/*', route => {
    const target = new URL(route.request().url())
    if (target.hostname.endsWith('.is.autonavi.com')) {
      return route.fulfill({ contentType: 'image/png', body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=', 'base64'
      ) })
    }
    return target.origin === 'http://127.0.0.1:5198' ? route.continue() : route.abort()
  })
  await page.goto(url)
  await page.locator('.analysis-stage:visible').waitFor()
  return page
}

async function switchMode(page, name) {
  await page.getByRole('navigation', { name: '分析导航' }).getByRole('button', { name }).click()
  await page.locator('.analysis-stage[aria-label="' + name + '分析视图"]:visible').waitFor()
}

test('seven views render at desktop, tablet and mobile widths', { timeout: 180000 }, async () => {
  for (const width of [1559, 1024, 390]) {
    const page = await openPage(width)
    try {
      for (const name of names) {
        await switchMode(page, name)
        const stage = page.locator('.analysis-stage:visible')
        await stage.locator(':scope > *').first().waitFor()
        const layout = await page.evaluate(() => ({
          viewport: innerWidth,
          document: document.documentElement.scrollWidth,
          scrollable: !!document.querySelector('main'),
        }))
        assert.ok(layout.document <= layout.viewport + 1, name + ' document overflow at ' + width + ': ' + JSON.stringify(layout))
        assert.ok(layout.scrollable)
        if (['设定地震', '连锁影响', '准备方案', '参数与不确定性', '分析依据与范围'].includes(name)) {
          await stage.locator('[_echarts_instance_] canvas').first().waitFor()
          const charts = await stage.locator('[_echarts_instance_]').evaluateAll(elements =>
            elements.filter(e => e.getClientRects().length).map(e => {
              const canvas = e.querySelector('canvas')
              const rect = e.getBoundingClientRect()
              const canvasRect = canvas?.getBoundingClientRect()
              return !!canvas && canvas.width > 0 && canvas.height > 0 &&
                canvasRect.width <= rect.width + 2 && canvasRect.height <= rect.height + 2
            })
          )
          assert.ok(charts.length > 0 && charts.every(Boolean), name + ' has an empty or clipped chart')
        }
        assert.deepEqual(page.testErrors, [], name + ' raised an uncaught error')
      }
    } finally { await page.close() }
  }
})

test('magnitude playback pauses, resumes, finishes and resets', { timeout: 45000 }, async () => {
  const page = await openPage(1559)
  try {
    await switchMode(page, '设定地震')
    await page.locator('.scrubber-controls').getByRole('button', { name: '播放' }).click()
    await page.waitForFunction(() => document.querySelector('.scrubber-value')?.textContent === '5.5')
    await page.locator('.scrubber-controls').getByRole('button', { name: '暂停' }).click()
    const paused = await page.locator('.scrubber-value').textContent()
    await page.waitForTimeout(1700)
    assert.equal(await page.locator('.scrubber-value').textContent(), paused)
    await page.locator('.scrubber-controls').getByRole('button', { name: '播放' }).click()
    await page.waitForFunction(() => document.querySelector('.scrubber-value')?.textContent === '7.5', null, { timeout: 20000 })
    await page.locator('.scrubber-controls').getByRole('button', { name: '重置' }).click()
    await page.waitForFunction(() => document.querySelector('.scrubber-value')?.textContent === '5.0')
  } finally { await page.close() }
})

test('time evolution stays open, budget filters plans and report downloads', { timeout: 60000 }, async () => {
  const page = await openPage(1024)
  try {
    await switchMode(page, '连锁影响')
    const evolution = page.getByRole('region', { name: '假设时间演化' })
    await evolution.waitFor()
    await evolution.getByRole('button', { name: '播放' }).click()
    await evolution.getByRole('button', { name: '暂停' }).click()
    await switchMode(page, '准备方案')
    await page.getByLabel('假设预算').fill('0')
    assert.ok(await page.locator('.strategy-card.unavailable').count() > 0)
    await page.locator('.strategy-card.unavailable').first().click()
    await page.getByText('该措施包超出当前假设预算', { exact: false }).waitFor()
    await page.getByRole('button', { name: '预览报告', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '推演报告预览' })
    await dialog.waitFor()
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: '下载 HTML 报告' }).click(),
    ])
    assert.ok(download.suggestedFilename().endsWith('.html'))
    await dialog.getByRole('button', { name: '关闭报告预览' }).click()
  } finally { await page.close() }
})

test('failed scenario can be retried and rapid switching keeps the latest selection', { timeout: 60000 }, async () => {
  const page = await browser.newPage()
  let fail = true
  await page.route('**/data/overview_M6.0.json', route => fail ? route.fulfill({ status: 503 }) : route.continue())
  try {
    await page.goto(url)
    await page.getByRole('alert').filter({ hasText: '当前情景暂不可用' }).waitFor()
    fail = false
    await page.getByRole('button', { name: '重新读取' }).click()
    await page.locator('.analysis-stage:visible').waitFor()
    const magnitude = page.getByLabel('设定震级')
    await magnitude.selectOption('5')
    await magnitude.selectOption('7.5')
    await magnitude.selectOption('6.5')
    await page.locator('.analysis-stage:visible').waitFor()
    assert.equal(await magnitude.inputValue(), '6.5')
    await page.getByText('M6.5 情景', { exact: true }).waitFor()
  } finally { await page.close() }
})

test('map supports wheel zoom and zoom buttons', { timeout: 30000 }, async () => {
  const page = await openPage(1559)
  try {
    const map = page.locator('.leaflet-map').first()
    await map.locator('img.leaflet-tile').first().waitFor()
    await page.waitForLoadState('networkidle')
    const level = () => map.locator('img.leaflet-tile').evaluateAll(images =>
      Math.max(...images.map(image => Number(new URL(image.src).searchParams.get('z'))))
    )
    const initial = await level()
    await map.hover()
    await page.mouse.wheel(0, -60)
    await page.waitForFunction(z => [...document.querySelectorAll('.leaflet-map img.leaflet-tile')]
      .some(image => Number(new URL(image.src).searchParams.get('z')) > z), initial)
    await page.waitForTimeout(600)
    const zoomed = await level()
    await map.locator('.leaflet-control-zoom-out').click()
    await page.waitForFunction(z => {
      const images = [...document.querySelectorAll('.leaflet-map img.leaflet-tile')]
      return images.length && images.every(image => Number(new URL(image.src).searchParams.get('z')) < z)
    }, zoomed)
    const reduced = await level()
    await map.locator('.leaflet-control-zoom-in').click()
    await page.waitForFunction(z => [...document.querySelectorAll('.leaflet-map img.leaflet-tile')]
      .some(image => Number(new URL(image.src).searchParams.get('z')) > z), reduced)
    assert.deepEqual(page.testErrors, [])
  } finally { await page.close() }
})
