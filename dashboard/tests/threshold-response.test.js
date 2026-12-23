import test from 'node:test'
import assert from 'node:assert/strict'
import { buildThresholdResponseOption } from '../src/engine/thresholdResponse.js'

test('threshold response preserves missing values and percentage units', () => {
  const option = buildThresholdResponseOption([5, 6, 7], [
    { mag: 5, medical: .601, rescue: .448, transport: .606, shelter: 1.2 },
    { mag: 7, medical: .2, rescue: .3, transport: .4, shelter: .5 },
  ], 1)
  assert.deepEqual(option.xAxis.data, ['M5.0', 'M6.0', 'M7.0'])
  assert.deepEqual(option.series[0].data, [60.1, null, 20])
  assert.deepEqual(option.series[3].data, [100, null, 50])
  assert.equal(option.series[0].symbolSize(0, { dataIndex: 1 }), 8)
  assert.equal(option.series[3].markLine.data[0].yAxis, 30)
  assert.equal(option.series[3].markLine.data[1].xAxis, 1)
})
