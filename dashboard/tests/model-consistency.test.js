import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import snapshot from '../src/engine/modelSnapshot.json' with { type: 'json' }
import { SYSTEMS, describeScenario, computeCausalCascade, compareStrategies } from '../src/engine/analysisModel.js'
import { BASE_RATES_6, interpolateBaseRates, cascadeIterate, calcCityState, judgeCollapse, cityCollapsed, selfTest } from '../src/engine/realTimeEngine.js'

const load = magnitude => JSON.parse(readFileSync(new URL(`../public/data/dashboard_M${magnitude.toFixed(1)}.json`, import.meta.url), 'utf8'))

test('six bundled data files retain their audited identity and reproduce all 24 step15 outputs', () => {
  for (const record of snapshot.snapshots) {
    const bytes = readFileSync(new URL(`../public/data/dashboard_M${record.magnitude.toFixed(1)}.json`, import.meta.url))
    assert.equal(createHash('sha256').update(bytes).digest('hex'), record.sha256)
    const dashboard = JSON.parse(bytes)
    const described = describeScenario(dashboard)
    assert.equal(described.valid, true, described.warnings.join('; '))
    assert.deepEqual(computeCausalCascade(record.base), record.causal)
    for (const { key } of SYSTEMS) {
      assert.equal(described.rows.find(row => row.key === key).after, record.causal[key])
    }
  }
})

test('M5.5 remains above all four set thresholds, rather than inheriting an M5.5 collapse label', () => {
  const scenario = describeScenario(load(5.5))
  assert.equal(scenario.valid, true)
  assert.equal(scenario.cityBreached, false)
  assert.deepEqual(scenario.breachedSystems, [])
})

test('M6.0 story preserves rescue 44.81% before dependencies and 33.32% after against 40%', () => {
  const scenario = describeScenario(load(6))
  const rescue = scenario.rows.find(row => row.key === 'rescue')
  assert.deepEqual({ base: rescue.base, after: rescue.after, threshold: rescue.threshold, drop: rescue.drop }, {
    base: 0.4481, after: 0.3332, threshold: 0.4, drop: 0.1149,
  })
  assert.deepEqual(scenario.breachedSystems, ['救援'])
  assert.equal(scenario.cityBreached, true)
})

test('iterative method is separately checked against the actual Python CascadeModel references', () => {
  assert.deepEqual(selfTest(), [])
  for (const record of snapshot.snapshots) {
    const base = interpolateBaseRates(record.magnitude)
    assert.deepEqual(base, record.base)
    assert.deepEqual(cascadeIterate(base), record.iterativeReference)
    assert.match(calcCityState(record.magnitude).method, /不同方法/)
  }
  assert.equal(calcCityState(6).cascade.rescue, 0.3119)
  assert.notEqual(calcCityState(6).cascade.rescue, describeScenario(load(6)).rows[2].after)
})

test('baseline values are shared while the causal and iterative stages stay distinguishable', () => {
  assert.equal(BASE_RATES_6.find(row => row.mag === 5.5).medical, 0.6455)
  assert.equal(BASE_RATES_6.find(row => row.mag === 6).rescue, 0.4481)
  const interpolated = interpolateBaseRates(5.75)
  assert.equal(interpolated.medical, (0.6455 + 0.6009) / 2)
  assert.equal(interpolated.rescue, (0.5996 + 0.4481) / 2)
})

test('a value exactly at a threshold is not below it; missing values remain unknown', () => {
  assert.equal(judgeCollapse(0.4, 'rescue'), false)
  assert.equal(judgeCollapse(0.3999, 'rescue'), true)
  assert.equal(judgeCollapse(undefined, 'rescue'), null)
  assert.equal(cityCollapsed({ medical: 0.9, rescue: 0.9, transport: 0.9 }), null)
})

test('missing or non-finite scenario data cannot become a normal result or a recommendation', () => {
  for (const missing of [null, {}, { meta: { magnitude: 6 } }]) {
    assert.equal(describeScenario(missing).valid, false)
    assert.equal(describeScenario(missing).cityBreached, null)
    assert.equal(compareStrategies(missing).available, false)
    assert.equal(compareStrategies(missing).recommendedKey, null)
  }
  const dashboard = load(6)
  dashboard.cascade.systems.rescue.cascade_ratio = Number.NaN
  assert.equal(describeScenario(dashboard).rows[2].after, null)
  assert.equal(compareStrategies(dashboard).available, false)
})

test('mixed baselines, changed thresholds and contradictory flags are blocked', () => {
  for (const corrupt of [
    d => { d.charts.collapse.medical_ratio = 0.2676 },
    d => { d.cascade.systems.rescue.collapse_threshold = 0.3 },
    d => { d.cascade.systems.rescue.collapsed = false },
    d => { d.cascade.systems.rescue.cascade_ratio = 0.3119 },
  ]) {
    const dashboard = load(6)
    corrupt(dashboard)
    const described = describeScenario(dashboard)
    assert.equal(described.valid, false)
    assert.equal(described.cityBreached, null)
    assert.equal(compareStrategies(dashboard).recommendedKey, null)
  }
})

test('strategy trial uses the current snapshot before every treatment and preserves original data', () => {
  const dashboard = load(6)
  const original = JSON.stringify(dashboard)
  const result = compareStrategies(dashboard, { budget: 3.5, objective: 'rescue' })
  assert.equal(result.available, true)
  assert.match(result.method, /一阶假设/)
  assert.ok(result.assumptions.some(text => text.includes('未经验证')))
  for (const strategy of result.strategies) {
    for (const row of strategy.rows) assert.equal(row.before, snapshot.snapshots[2].causal[row.key])
  }
  const baseline = result.strategies.find(row => row.key === 'baseline')
  assert.equal(baseline.rows[0].before, 0.4943)
  assert.notEqual(baseline.rows[0].before, dashboard.prevention.strategies[0].medical_ratio_before)
  assert.equal(JSON.stringify(dashboard), original)
})

test('assumed costs are traceable unit sums and unaffordable packages are excluded from selection', () => {
  const result = compareStrategies(load(6), { budget: 2, objective: 'medical' })
  assert.deepEqual(result.strategies.map(row => [row.key, row.cost, row.affordable]), [
    ['baseline', 0, true], ['A', 2, true], ['B', 1.5, true], ['C', 3.5, false],
  ])
  assert.equal(result.recommendedKey, 'A')
  assert.equal(compareStrategies(load(6), { budget: 0, objective: 'medical' }).recommendedKey, 'baseline')
})

test('the objective changes the recommendation; C is not hardcoded as optimal', () => {
  assert.equal(compareStrategies(load(6), { budget: 3.5, objective: 'rescue' }).recommendedKey, 'A')
  assert.equal(compareStrategies(load(6), { budget: 3.5, objective: 'medical' }).recommendedKey, 'C')
  assert.equal(compareStrategies(load(6), { budget: 3.5, objective: 'balanced' }).recommendedKey, 'A')
  assert.equal(compareStrategies(load(5.5), { budget: 3.5, objective: 'rescue' }).recommendedKey, 'baseline')
})

test('M6.0 road and medical packages yield explicit same-stage trial results, not legacy prevention results', () => {
  const result = compareStrategies(load(6), { budget: 3.5, objective: 'medical' })
  const a = result.strategies.find(row => row.key === 'A')
  const b = result.strategies.find(row => row.key === 'B')
  const c = result.strategies.find(row => row.key === 'C')
  assert.equal(a.rows.find(row => row.key === 'medical').after, 0.6246)
  assert.equal(a.rows.find(row => row.key === 'rescue').after, 0.452)
  assert.equal(b.rows.find(row => row.key === 'rescue').after, 0.3333)
  assert.equal(c.rows.find(row => row.key === 'medical').after, 0.6271)
  assert.deepEqual(a.breachedSystems, [])
  assert.deepEqual(b.breachedSystems, ['救援'])
  assert.match(a.evidenceState, /未经实证/)
})

test('interventions cap ratios at one and cannot generate negative gains in these assumptions', () => {
  for (const record of snapshot.snapshots) {
    const result = compareStrategies(load(record.magnitude), { budget: 3.5, objective: 'balanced' })
    for (const strategy of result.strategies) for (const row of strategy.rows) {
      assert.ok(row.after >= row.before && row.after <= 1)
    }
  }
})

test('invalid budgets, objectives and engine inputs fail without a recommendation', () => {
  for (const budget of [-1, Infinity, Number.NaN, '2']) {
    const result = compareStrategies(load(6), { budget })
    assert.equal(result.available, false)
    assert.equal(result.recommendedKey, null)
  }
  assert.equal(compareStrategies(load(6), { objective: 'unknown' }).available, false)
  assert.throws(() => interpolateBaseRates(Number.NaN), TypeError)
  assert.throws(() => interpolateBaseRates(6, []), TypeError)
  assert.throws(() => computeCausalCascade({ medical: 0.8 }), TypeError)
  assert.throws(() => cascadeIterate({ medical: 0.8 }), TypeError)
})
