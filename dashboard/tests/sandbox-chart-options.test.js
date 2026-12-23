import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildTornadoOption, buildConfidenceOption, buildCollapseOption, buildDistributionOption } from '../src/engine/sandboxChartOptions.js'

const scenario = JSON.parse(readFileSync(new URL('../public/data/dashboard_M6.0.json', import.meta.url), 'utf8')).sensitivity
const report = JSON.parse(readFileSync(new URL('../public/data/sensitivity_report.json', import.meta.url), 'utf8'))
const magnitudes = [5, 5.5, 6, 6.5, 7, 7.5]

test('tornado preserves data, active highlighting and compact layout', () => {
  assert.equal(buildTornadoOption(null), null)
  const first = scenario.tornado[0]
  const option = buildTornadoOption(scenario.tornado, first.param, 390)
  assert.equal(option.grid.left, 108)
  assert.equal(buildTornadoOption(scenario.tornado, null, 1024).grid.left, 138)
  assert.deepEqual(option.yAxis.data, scenario.tornado.map(row => row.label))
  assert.equal(option.yAxis.axisLabel.formatter(first.label, 0), '{a|' + first.label + '}')
  assert.deepEqual(option.series[0].data[0], [0, first.base_resilience, first.low_resilience])
  assert.ok(option.tooltip.formatter({ dataIndex: 0 }).includes(first.base_resilience.toFixed(4)))
})

test('confidence intervals retain values and tooltip precision', () => {
  assert.equal(buildConfidenceOption(null), null)
  const ci = scenario.system_confidence_intervals
  const option = buildConfidenceOption(ci)
  assert.deepEqual(option.series[0].data[0].value, [0, ci[0].p5, ci[0].p95, ci[0].mean])
  assert.ok(option.tooltip.formatter({ dataIndex: 0 }).includes(ci[0].std.toFixed(4)))
})

test('collapse chart uses the global report when available and preserves scenario fallback', () => {
  const option = buildCollapseOption(scenario, report, 6, magnitudes)
  assert.deepEqual(option.xAxis.data, magnitudes.map(m => 'M' + m.toFixed(1)))
  assert.deepEqual(option.series[0].data.map(row => row.value),
    magnitudes.map(m => report.monte_carlo.collapse_probabilities['M' + m.toFixed(1)] || 0))
  const fallback = buildCollapseOption(scenario, null, 6, magnitudes)
  assert.deepEqual(fallback.series[0].data.map(row => row.value), [0, 0, scenario.collapse_probability, 0, 0, 0])
})

test('distribution uses sorted bins and global median without mutating source data', () => {
  assert.equal(buildDistributionOption(null, null), null)
  const before = JSON.stringify(report)
  const option = buildDistributionOption(scenario, report)
  const dist = report.monte_carlo.threshold_magnitude_distribution
  const count = option.series[0].data.reduce((sum, row) => sum + row.value, 0)
  assert.equal(count, dist.values.length)
  assert.equal(option.series[0].markLine.data[0].xAxis, 'M' + dist.median.toFixed(1))
  assert.equal(JSON.stringify(report), before)
})
