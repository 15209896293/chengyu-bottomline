import test from 'node:test'
import assert from 'node:assert/strict'
import { createScenarioLoader } from '../src/engine/scenarioLoader.js'

const fixture = magnitude => ({ meta: { magnitude }, cascade: { systems: {} }, charts: { collapse: {} } })
test('late request cannot replace the newer scenario', async () => {
  const resolvers = new Map(), applied = [], finished = []
  const loader = createScenarioLoader({ fetcher: mag => new Promise(resolve => resolvers.set(mag, resolve)), onData: d => applied.push(d.meta.magnitude), onFinish: () => finished.push(true) })
  const old = loader.load(5.5), recent = loader.load(6)
  resolvers.get(6)(fixture(6)); await recent
  resolvers.get(5.5)(fixture(5.5)); await old
  assert.deepEqual(applied, [6]); assert.equal(finished.length, 1)
})

test('a late same-magnitude response cannot overwrite a refreshed cache', async () => {
  const resolvers = [], applied = []
  let calls = 0
  const loader = createScenarioLoader({
    fetcher: () => { calls++; return new Promise(resolve => resolvers.push(resolve)) },
    onData: data => applied.push(data.revision),
  })
  const old = loader.load(6)
  const fresh = loader.load(6, { refresh: true })
  resolvers[1]({ ...fixture(6), revision: 'fresh' })
  await fresh
  resolvers[0]({ ...fixture(6), revision: 'old' })
  await old
  await loader.load(6)
  assert.equal(calls, 2, 'the next read should use the refreshed cache')
  assert.deepEqual(applied, ['fresh', 'fresh'])
})
test('latest failure clears visible data and never emits stale fallback', async () => {
  let visible = fixture(6), error = null
  const loader = createScenarioLoader({ fetcher: async () => { throw new Error('网络不可用') }, onStart: () => { visible = null }, onData: d => { visible = d }, onError: e => { error = e.message } })
  await loader.load(6.5)
  assert.equal(visible, null); assert.match(error, /网络不可用/)
})
test('wrong-magnitude data is rejected; retry can recover', async () => {
  let count = 0, visible = null, error = null
  const loader = createScenarioLoader({ fetcher: async mag => ++count === 1 ? fixture(5) : fixture(mag), onData: d => { visible = d }, onError: e => { error = e.message } })
  await loader.load(6); assert.equal(visible, null); assert.match(error, /不一致/)
  await loader.load(6, { refresh: true }); assert.equal(visible.meta.magnitude, 6)
})
