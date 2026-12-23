import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createScenarioOverview, magnitudes } from '../build/scenarioOverview.mjs'
import { createScenarioCache } from '../src/services/scenarioData.js'
import { createGeoCache } from '../src/services/geoData.js'
import { describeScenario } from '../src/engine/analysisModel.js'

test('overviews preserve task evidence and omit large map geometries', () => {
  for (const magnitude of magnitudes) {
    const source = JSON.parse(readFileSync(new URL(`../public/data/dashboard_M${magnitude}.json`, import.meta.url), 'utf8'))
    const overview = createScenarioOverview(source)
    assert.deepEqual(describeScenario(overview), describeScenario(source))
    assert.deepEqual(overview.map_layers.hospitals, source.map_layers.hospitals)
    assert.deepEqual(Object.keys(overview.map_layers), ['hospitals'])
    assert.ok(JSON.stringify(overview).length < JSON.stringify(source).length / 5)
  }
})

test('shared requests deduplicate and failed requests can be retried', async () => {
  let calls = 0
  const cache = createScenarioCache(async () => {
    calls++
    if (calls === 1) throw new Error('network')
    return { ok: true, json: async () => ({ calls }) }
  })
  const first = cache.load(6)
  assert.equal(first, cache.load(6))
  await assert.rejects(first)
  assert.deepEqual(await cache.load(6), { calls: 2 })
  assert.deepEqual(await cache.load(6), { calls: 2 })
  assert.deepEqual(await cache.load(6, true), { calls: 3 })
  cache.invalidate(6)
  assert.deepEqual(await cache.load(6), { calls: 4 })
})

test('map geometry is shared across views, with bounded cache and retry on failure', async () => {
  const cache = createGeoCache(2)
  let calls = 0
  const fetcher = async url => { calls++; if (url === 'bad') throw new Error('network'); return { url } }
  assert.equal(cache.load('roads', fetcher), cache.load('roads', fetcher))
  await cache.load('roads', fetcher)
  await cache.load('districts', fetcher)
  await cache.load('roads', fetcher)
  await cache.load('fault', fetcher)
  assert.equal(calls, 3)
  await cache.load('districts', fetcher)
  assert.equal(calls, 4)
  await assert.rejects(cache.load('bad', fetcher))
  await assert.rejects(cache.load('bad', fetcher))
  assert.equal(calls, 6)
})
