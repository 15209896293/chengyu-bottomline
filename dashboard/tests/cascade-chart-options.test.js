import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCascadeResponseOption, createCascadeEvolutionOption } from '../src/engine/cascadeChartOptions.js'

test('response chart preserves values, missing data and thresholds', () => {
  const option = createCascadeResponseOption({
    magLabels: ['M5.0', 'M5.5'],
    chartData: [
      { medical: null, rescue: null, transport: null, shelter: null },
      { medical: 0.25, rescue: 0.4, transport: 0.6, shelter: 1 }
    ],
    thCollapse: { medical: 0.3, rescue: 0.4, transport: 0.5, shelter: 0.3 }
  })
  assert.deepEqual(option.xAxis.data, ['M5.0', 'M5.5'])
  assert.deepEqual(option.series[0].data, [null, 0.25])
  assert.deepEqual(option.series.map(s => s.markLine.data[0].yAxis), [0.3, 0.4, 0.5, 0.3])
  assert.match(option.tooltip.formatter([{ axisValue: 'M5.0', marker: '', seriesName: 'medical', value: null }]), /未读取/)
})

test('evolution chart preserves time series and current step marker', () => {
  const steps = [
    { label: '0h', desc: 'initial', systems: { medical: { ratio: 0.6, threshold: 0.3 } } },
    { label: '1h', desc: 'later', systems: { medical: { ratio: 0.2, threshold: 0.3 } } }
  ]
  const option = createCascadeEvolutionOption(steps, 1)
  assert.deepEqual(option.xAxis.data, ['0h', '1h'])
  assert.deepEqual(option.series[0].data, [0.6, 0.2])
  assert.equal(option.series[0].markLine.data[0].yAxis, 0.3)
  assert.equal(option.series[0].markLine.data[1].xAxis, 1)
  assert.match(option.tooltip.formatter([{ axisValue: '1h', dataIndex: 1, marker: '', seriesName: 'medical', value: 0.2 }]), /later.*20\.0%/)
})
