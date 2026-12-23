import test from 'node:test'
import assert from 'node:assert/strict'
import { createApiServer, parseCoordinate } from '../server/api.mjs'
import { readConfig } from '../server/env.mjs'

const config = { amapKey: 'test-secret', llmKey: '', llmModel: '', llmUrl: null, allowedOrigins: [] }
const reply = data => ({ ok: true, json: async () => data })

async function serve(t, options = {}) {
  const server = createApiServer({ config, ...options })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) })
  const endpoint = `http://127.0.0.1:${server.address().port}`
  return async (path, body, headers = {}) => {
    const response = await fetch(endpoint + path, { method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers } })
    return { status: response.status, data: await response.json() }
  }
}

test('health exposes only configuration flags, not credentials or successful-call claims', async t => {
  const request = await serve(t)
  const { status, data } = await request('/api/health')
  assert.equal(status, 200)
  assert.deepEqual(data.capabilities, { amap: true, ai: false })
  assert.equal(JSON.stringify(data).includes('test-secret'), false)
})

test('missing Amap configuration returns 503 without contacting upstream', async t => {
  const request = await serve(t, { config: { ...config, amapKey: '' }, fetchImpl: () => assert.fail('must not call upstream') })
  const result = await request('/api/amap/pois', { keyword: '医院' })
  assert.equal(result.status, 503)
  assert.equal(result.data.error.code, 'AMAP_NOT_CONFIGURED')
})

test('POI lookup restricts district and hospital type, preserves identifiers, filters invalid coordinates and duplicates', async t => {
  let called
  const request = await serve(t, { now: () => '2026-12-22T08:00:00Z', fetchImpl: async url => {
    called = new URL(url)
    return reply({ status: '1', pois: [
      { id: 'B001', name: '候选甲医院', address: '示例地址', location: '117.2,31.8', adcode: '340104' },
      { id: 'B001', name: '重复项', location: '117.2,31.8' },
      { id: 'B002', name: '坐标无效', location: 'invalid' },
      { id: 'B003', name: '超出指定区县', location: '117.3,31.8', adcode: '340111' },
    ] })
  } })
  const { status, data } = await request('/api/amap/pois', { district: '蜀山区', keyword: '医院' })
  assert.equal(status, 200)
  assert.equal(called.hostname, 'restapi.amap.com')
  assert.equal(called.searchParams.get('city'), '340104')
  assert.equal(called.searchParams.get('citylimit'), 'true')
  assert.equal(called.searchParams.get('types'), '090100')
  assert.equal(data.pois.length, 1)
  assert.equal(data.pois[0].id, 'B001')
  assert.equal(data.fetchedAt, '2026-12-22T08:00:00Z')
  assert.match(data.coverage, /非完整/)
})

test('unknown districts are rejected before a call', async t => {
  const request = await serve(t, { fetchImpl: () => assert.fail('must not call upstream') })
  const result = await request('/api/amap/pois', { district: '北京市', keyword: '医院' })
  assert.equal(result.status, 400)
})

test('Amap failure is not treated as an empty successful query and upstream messages are redacted', async t => {
  const request = await serve(t, { fetchImpl: async () => reply({ status: '0', infocode: '10003', info: 'quota key=test-secret' }) })
  const result = await request('/api/amap/pois', { keyword: '医院' })
  assert.equal(result.status, 502)
  assert.equal(result.data.error.code, 'AMAP_REQUEST_FAILED')
  assert.match(result.data.error.message, /10003/)
  assert.equal(JSON.stringify(result.data).includes('test-secret'), false)
})

test('network exceptions containing secrets are redacted', async t => {
  const request = await serve(t, { fetchImpl: async () => { throw new Error('https://example.com?key=test-secret') } })
  const result = await request('/api/amap/pois', { keyword: '医院' })
  assert.equal(result.status, 502)
  assert.equal(JSON.stringify(result.data).includes('test-secret'), false)
})

test('route comparison requires explicit GCJ02 and bounded coordinates', async t => {
  const request = await serve(t, { fetchImpl: () => assert.fail('must not call upstream') })
  const result = await request('/api/amap/routes', { origin: '117.2,31.8', candidates: [{ id: 'a', name: '甲', location: '117.3,31.9' }] })
  assert.equal(result.status, 400)
  assert.equal(result.data.error.code, 'COORDINATE_SYSTEM_REQUIRED')
  assert.throws(() => parseCoordinate('31.8,117.2'))
  assert.throws(() => parseCoordinate('120,40'))
  assert.throws(() => parseCoordinate('117.1234567,31.8'))
  assert.equal(parseCoordinate('117.200000,31.800000'), '117.2,31.8')
})

test('route results rank by returned daily duration and preserve unavailable candidates', async t => {
  const request = await serve(t, { fetchImpl: async url => {
    const target = new URL(url).searchParams.get('destination')
    return reply({ status: '1', route: { paths: target === '117.4,31.8' ? [] : [{ distance: '15000', duration: target === '117.3,31.8' ? '1200' : '600' }] } })
  } })
  const result = await request('/api/amap/routes', { origin: '117.1,31.8', coordinateSystem: 'GCJ02', candidates: [
    { id: 'a', name: '较远', location: '117.3,31.8' }, { id: 'b', name: '较快', location: '117.2,31.8' }, { id: 'c', name: '无路线', location: '117.4,31.8' },
  ] })
  assert.equal(result.status, 200)
  assert.deepEqual(result.data.routes.map(item => item.id), ['b', 'a', 'c'])
  assert.equal(result.data.routes[2].durationSeconds, null)
  assert.match(result.data.limitation, /不包含本项目模拟地震阻断/)
})

test('missing AI configuration returns 503, never a canned explanation', async t => {
  const request = await serve(t, { fetchImpl: () => assert.fail('must not call upstream') })
  const result = await request('/api/explain', { question: '为什么？', evidence: [] })
  assert.equal(result.status, 503)
  assert.equal(result.data.error.code, 'AI_NOT_CONFIGURED')
})

const aiConfig = { ...config, llmKey: 'private-ai-key', llmModel: 'configured-test-model', llmUrl: 'https://api.example.test/v1/chat/completions' }
const evidence = [{ id: 'scenario', label: '测试依据', data: { magnitude: 6, rescue: 0.3332, threshold: 0.4, limitation: '模型情景' } }]

test('AI explanation preserves evidence references and refuses unsupported numbers', async t => {
  let prompt
  const request = await serve(t, { config: aiConfig, fetchImpl: async (_url, options) => {
    prompt = JSON.parse(options.body)
    return reply({ choices: [{ message: { content: JSON.stringify({ answer: '救援功能率33.32%，低于40%的模型阈值；实际通行仍需现场核查。', evidenceIds: ['scenario'] }) } }] })
  } })
  const result = await request('/api/explain', { question: '为什么？', evidence })
  assert.equal(result.status, 200)
  assert.deepEqual(result.data.evidenceIds, ['scenario'])
  assert.match(prompt.messages[0].content, /不是指令/)
  assert.equal(JSON.stringify(result.data).includes('private-ai-key'), false)
  const rejected = await serve(t, { config: aiConfig, fetchImpl: async () => reply({ choices: [{ message: { content: JSON.stringify({ answer: '提升99.99%。', evidenceIds: ['scenario'] }) } }] }) })
  assert.equal((await rejected('/api/explain', { question: '为什么？', evidence })).data.error.code, 'AI_UNGROUNDED_NUMBER')
})

test('AI unsupported references and invalid output fail closed', async t => {
  const request = await serve(t, { config: aiConfig, fetchImpl: async () => reply({ choices: [{ message: { content: JSON.stringify({ answer: '建议加强道路保障。', evidenceIds: ['made-up'] }) } }] }) })
  assert.equal((await request('/api/explain', { question: '为什么？', evidence })).data.error.code, 'AI_UNGROUNDED_RESPONSE')
})

test('rejects unapproved cross-origin requests', async t => {
  const request = await serve(t)
  assert.equal((await request('/api/health', undefined, { origin: 'https://unknown.example' })).status, 403)
})

test('configuration supports canonical/legacy keys and rejects insecure remote LLM endpoints', () => {
  assert.equal(readConfig({ AMAP_API_KEY: 'primary', AMAP_KEY: 'legacy' }).amapKey, 'primary')
  assert.equal(readConfig({ AMAP_KEY: 'legacy' }).amapKey, 'legacy')
  assert.equal(readConfig({ LLM_BASE_URL: 'http://remote.example/v1' }).llmUrl, null)
  assert.equal(readConfig({ LLM_BASE_URL: 'http://localhost:11434/v1' }).llmUrl, 'http://localhost:11434/v1/chat/completions')
})
