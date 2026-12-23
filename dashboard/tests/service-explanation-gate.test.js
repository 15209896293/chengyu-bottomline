import test from 'node:test'
import assert from 'node:assert/strict'
import { createExplanationGate } from '../src/services/analysisApi.js'

test('changing budget evidence rejects an in-flight old explanation but allows the new one', async () => {
  const gate = createExplanationGate()
  const oldResponse = Promise.withResolvers()
  const oldRequest = gate.run(() => oldResponse.promise)
  // The evidence watcher invalidates only the AI response when budget/strategy changes.
  gate.invalidate()
  const newRequest = gate.run(async () => ({ answer: '当前预算下的解释', evidenceIds: ['scenario'] }))
  oldResponse.resolve({ answer: '旧预算下的解释', evidenceIds: ['scenario'] })
  assert.equal(await oldRequest, null)
  assert.equal((await newRequest).answer, '当前预算下的解释')
})

test('an error from an invalidated explanation cannot overwrite the current task message', async () => {
  const gate = createExplanationGate()
  const response = Promise.withResolvers()
  const request = gate.run(() => response.promise)
  gate.invalidate()
  response.reject(new Error('旧情景的模型请求失败'))
  assert.equal(await request, null)
})

test('latest explanation keeps genuine errors visible', async () => {
  const gate = createExplanationGate()
  await assert.rejects(gate.run(async () => { throw new Error('当前请求失败') }), /当前请求失败/)
})
