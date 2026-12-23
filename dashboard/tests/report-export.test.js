import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildTaskEvidence, createTaskDownload, renderTaskHtml, renderTaskReportBody, renderTaskText } from '../src/engine/taskEvidence.js'

const load = () => JSON.parse(readFileSync(new URL('../public/data/dashboard_M6.0.json', import.meta.url), 'utf8'))
const task = overrides => ({ district: '蜀山区', budget: 2, objective: 'rescue', strategy: 'A', resourceEvidence: null, ...overrides })
const report = overrides => buildTaskEvidence(load(), task(overrides))
function resource() {
  return { kind: 'amap', magnitude: 6, district: '蜀山区',
    pois: { source: '高德 Web 服务 /v3/place/text', fetchedAt: '2026-12-22T08:00:00Z', coordinateSystem: 'GCJ-02（高德坐标）', query: { district: '蜀山区', keyword: '医院' },
      pois: [{ id: 'fixture-poi', name: '测试候选医院', address: '测试地址，非真实查询', location: '117.2,31.8' }], coverage: '测试候选，不代表完整名录。' },
    routes: { source: '高德 Web 服务 /v3/direction/driving', fetchedAt: '2026-12-22T08:01:00Z', coordinateSystem: 'GCJ-02（高德坐标）', origin: '117.1,31.8',
      routes: [{ id: 'fixture-poi', name: '测试候选医院', location: '117.2,31.8', available: true, durationSeconds: 600, distanceMeters: 5000 }], limitation: '日常路线不证明震后通行。' } }
}

test('the default artifact is a self-contained Chinese HTML report that opens in a browser', () => {
  const file = createTaskDownload(report())
  assert.equal(file.filename, '城域底线_推演报告_M6.0.html')
  assert.equal(file.mimeType, 'text/html;charset=utf-8')
  assert.match(file.content, /^<!doctype html>/)
  assert.match(file.content, /<html lang="zh-CN">/)
  assert.match(file.content, /<meta charset="utf-8">/)
  assert.match(file.content, /<style>/)
  assert.doesNotMatch(file.content, /<(script|iframe)\b|<link\b|(?:src|href)\s*=/i)
})

test('HTML and plain text retain exact scenario numbers, selected treatment, and uncertainties', () => {
  const evidence = report()
  for (const rendered of [renderTaskHtml(evidence), renderTaskText(evidence)]) {
    for (const term of ['44.81%', '33.32%', '40.00%', '45.20%', '蜀山区', '2.0 亿元', '规则候选', '当前选中：道路加固', '数据版本', '单次依赖折减', '跨震级', '日常规划路线不证明震后通行']) assert.ok(rendered.includes(term), term)
    assert.doesNotMatch(rendered, /策略C最优|回收期|城市已崩溃/)
  }
})

test('the rule-based candidate and user choice remain distinct in the report', () => {
  const text = renderTaskText(report({ strategy: 'B' }))
  assert.match(text, /规则候选：道路加固/)
  assert.match(text, /当前选中：医疗补点/)
  assert.match(text, /不是实时灾情、实施指令或效果证明/)
  const unavailable = renderTaskText(report({ strategy: 'C' }))
  assert.match(unavailable, /尚未选中预算内的措施包/)
  assert.doesNotMatch(unavailable, /当前选中：道路与医疗组合/)
})

test('resources render as human-readable query and route records rather than raw JSON', () => {
  const evidence = report({ resourceEvidence: resource() })
  const text = renderTaskText(evidence)
  const html = renderTaskHtml(evidence)
  assert.match(text, /测试候选医院/)
  assert.match(text, /POI编号：fixture-poi/)
  assert.match(text, /预计 10\.0 分钟 \/ 5\.00 公里/)
  assert.match(html, /<th>预计日常驾车时间<\/th>/)
  assert.match(html, /2026-12-22T08:01:00Z/)
  assert.doesNotMatch(text, /"(?:pois|routes|coordinateSystem)"\s*:/)
  assert.doesNotMatch(html, /"(?:pois|routes|coordinateSystem)"\s*:/)
})

test('unavailable routes do not become zero-duration routes and absent evidence stays explicit', () => {
  const data = resource()
  Object.assign(data.routes.routes[0], { available: false, durationSeconds: null, distanceMeters: null })
  const text = renderTaskText(report({ resourceEvidence: data }))
  assert.match(text, /未取得可用路线，不能用零时间代替/)
  assert.doesNotMatch(text, /预计 0\.0 分钟/)
  assert.match(renderTaskHtml(report()), /本次未取得已采用的在线资源查询证据/)
})

test('all dynamic report HTML is escaped, including resource labels and page title', () => {
  const data = resource()
  const attack = '<img src=x onerror="alert(1)"><script>alert(2)</script>&'
  data.pois.pois[0].name = attack
  data.pois.pois[0].address = attack
  data.routes.routes[0].name = attack
  const evidence = report({ resourceEvidence: data })
  evidence.title = `报告</title>${attack}`
  evidence.findingText = attack
  evidence.model.source = attack
  evidence.comparison.reason = attack
  const html = renderTaskHtml(evidence)
  assert.doesNotMatch(html, /<img\b|<script\b|<\/title><img/i)
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/)
  assert.match(html, /&lt;script&gt;alert\(2\)&lt;\/script&gt;&amp;/)
  assert.ok(renderTaskText(evidence).includes(attack))
})

test('TXT and retained Markdown formats have explicit readable encodings and stable extensions', () => {
  const evidence = report()
  const txt = createTaskDownload(evidence, 'txt')
  assert.match(txt.filename, /\.txt$/)
  assert.equal(txt.mimeType, 'text/plain;charset=utf-8')
  assert.match(txt.content, /一、发现与依据/)
  assert.doesNotMatch(txt.content, /<table>|^# /m)
  const md = createTaskDownload(evidence, 'md')
  assert.match(md.filename, /\.md$/)
  assert.match(md.content, /^# 城域底线/)
  assert.throws(() => createTaskDownload(evidence, 'pdf'), /请选择 HTML、TXT 或 Markdown/)
})

test('invalid, incomplete or nonfinite evidence cannot produce any export artifact', () => {
  for (const renderer of [renderTaskHtml, renderTaskReportBody, renderTaskText, createTaskDownload]) {
    assert.throws(() => renderer(null), /没有可导出/)
    const evidence = report(); evidence.findings[0].after = NaN
    assert.throws(() => renderer(evidence), /没有可导出/)
    const invalid = report(); invalid.comparison.selected.rows[0].after = Infinity
    assert.throws(() => renderer(invalid), /比较结果不完整/)
  }
})
