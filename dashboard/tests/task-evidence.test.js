import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildTaskEvidence, renderTaskMarkdown } from '../src/engine/taskEvidence.js'

const load = magnitude => JSON.parse(readFileSync(new URL(`../public/data/dashboard_M${magnitude.toFixed(1)}.json`, import.meta.url), 'utf8'))
const task = overrides => ({ district: '蜀山区', budget: 2, objective: 'rescue', strategy: 'A', resourceEvidence: null, ...overrides })
const resources = () => ({
  kind: 'amap', magnitude: 6, district: '蜀山区',
  pois: {
    source: '高德 Web 服务 /v3/place/text', fetchedAt: '2026-12-22T08:00:00Z', coordinateSystem: 'GCJ-02（高德坐标）',
    query: { district: '蜀山区', keyword: '医院' },
    pois: [{ id: 'test-poi-1', name: '测试候选医院', location: '117.2,31.8', address: '测试数据' }],
  },
  routes: null,
})
const routeResult = () => ({
  source: '高德 Web 服务 /v3/direction/driving', fetchedAt: '2026-12-22T08:01:00Z', coordinateSystem: 'GCJ-02（高德坐标）', origin: '117.1,31.8',
  routes: [{ id: 'test-poi-1', name: '测试候选医院', location: '117.2,31.8', available: true, durationSeconds: 600, distanceMeters: 5000 }],
  limitation: '日常路线不证明震后通行。',
})

test('valid summary identifies the exact audited snapshot and source method', () => {
  const evidence = buildTaskEvidence(load(6), task())
  assert.equal(evidence.model.version, 'bundled-20260801-step15-v1')
  assert.equal(evidence.model.source, 'dashboard/public/data/dashboard_M6.0.json')
  assert.equal(evidence.model.method, '单次依赖折减（随包 step15 口径）')
  assert.equal(evidence.scenario.snapshotDate, '2026-08-01T09:16:58')
  assert.equal(evidence.scenario.magnitude, 6)
  assert.equal(evidence.scenario.scope, '合肥全市')
  assert.equal(evidence.scenario.focus, '蜀山区')
})

test('an unaffordable selected package is not adopted into the summary', () => {
  const evidence = buildTaskEvidence(load(6), task({ strategy: 'C' }))
  assert.equal(evidence.comparison.selected, null)
  assert.equal(evidence.comparison.recommendedKey, 'A')
  assert.match(renderTaskMarkdown(evidence), /尚未选中预算内的措施包/)
  assert.doesNotMatch(renderTaskMarkdown(evidence), /当前选中：道路与医疗组合/)
})

test('a selected package stays a selection, distinct from a rule-based recommendation', () => {
  const evidence = buildTaskEvidence(load(6), task({ strategy: 'B' }))
  assert.equal(evidence.comparison.selected.key, 'B')
  assert.equal(evidence.comparison.recommendedKey, 'A')
  assert.match(renderTaskMarkdown(evidence), /当前选中：医疗补点/)
})

test('an invalid scenario produces no exportable summary or numeric fallback', () => {
  assert.equal(buildTaskEvidence(null, task()), null)
  assert.equal(buildTaskEvidence({ meta: { magnitude: 6 } }, task()), null)
  assert.throws(() => renderTaskMarkdown(null), /没有可导出/)
})

test('relabelled magnitude, old date, or a different epicenter cannot inherit the audited version', () => {
  const relabelled = load(5.5)
  relabelled.meta.magnitude = 6
  assert.equal(buildTaskEvidence(relabelled, task()), null)
  const old = load(6)
  old.meta.generate_time = '2024-08-01T09:16:58'
  assert.equal(buildTaskEvidence(old, task()), null)
  const changed = load(6)
  changed.meta.epicenter.lat = 31.82
  assert.equal(buildTaskEvidence(changed, task()), null)
})

test('markdown includes exact rescue evidence, assumptions and realistic limits', () => {
  const evidence = buildTaskEvidence(load(6), task())
  const markdown = renderTaskMarkdown(evidence)
  assert.match(markdown, /44\.81% \| 33\.32% \| 40\.00%/)
  assert.match(markdown, /一阶假设|未经验证/)
  assert.match(markdown, /日常规划路线不证明震后通行/)
  assert.doesNotMatch(evidence.comparison.reason, /策略C最优|投资回报|回收期|城市已崩溃/)
  assert.doesNotMatch(markdown, /策略C最优|回收期|城市已崩溃/)
  assert.equal(Object.hasOwn(evidence.comparison.selected, 'roi'), false)
})

test('completed matching POI queries are adopted with their source and query time', () => {
  const resource = resources()
  const evidence = buildTaskEvidence(load(6), task({ resourceEvidence: resource }))
  assert.deepEqual(evidence.resources, resource)
  assert.notEqual(evidence.resources, resource)
  resource.pois.pois[0].name = '后续修改'
  assert.equal(evidence.resources.pois.pois[0].name, '测试候选医院')
})

test('resource evidence from a previous district or magnitude is discarded', () => {
  for (const override of [{ district: '包河区' }, { magnitude: 5.5 }, { kind: 'unknown' }]) {
    const resource = { ...resources(), ...override }
    assert.equal(buildTaskEvidence(load(6), task({ resourceEvidence: resource })).resources, null)
  }
})

test('a reset, empty, malformed or untraceable query is not shown as acquired online evidence', () => {
  for (const mutate of [
    r => { r.pois = null },
    r => { r.pois.pois = [] },
    r => { r.pois.pois[0].location = 'invalid' },
    r => { r.pois.query.district = '包河区' },
    r => { r.pois.source = '' },
    r => { r.pois.fetchedAt = 'unknown' },
    r => { r.pois.coordinateSystem = 'WGS84' },
  ]) {
    const resource = resources()
    mutate(resource)
    const evidence = buildTaskEvidence(load(6), task({ resourceEvidence: resource }))
    assert.equal(evidence.resources, null)
    assert.match(renderTaskMarkdown(evidence), /本次未取得已采用的在线资源查询证据/)
  }
})

test('whole-city scope uses the same canonical district emitted by ResourceCheck', () => {
  const resource = resources()
  resource.district = '合肥市'
  resource.pois.query.district = '合肥市'
  const evidence = buildTaskEvidence(load(6), task({ district: '', resourceEvidence: resource }))
  assert.equal(evidence.scenario.focus, '合肥全市')
  assert.equal(evidence.resources.district, '合肥市')
})

test('valid daily route results may be retained independently and malformed durations are rejected', () => {
  const resource = { ...resources(), pois: null, routes: routeResult() }
  assert.equal(buildTaskEvidence(load(6), task({ resourceEvidence: resource })).resources.routes.routes[0].durationSeconds, 600)
  resource.routes.routes[0].durationSeconds = -5
  assert.equal(buildTaskEvidence(load(6), task({ resourceEvidence: resource })).resources, null)
})

test('an unavailable route preserves query failure rather than fabricating zero travel time', () => {
  const resource = { ...resources(), pois: null, routes: routeResult() }
  Object.assign(resource.routes.routes[0], { available: false, durationSeconds: null, distanceMeters: null })
  const result = buildTaskEvidence(load(6), task({ resourceEvidence: resource }))
  assert.equal(result.resources.routes.routes[0].available, false)
  assert.equal(result.resources.routes.routes[0].durationSeconds, null)
})
