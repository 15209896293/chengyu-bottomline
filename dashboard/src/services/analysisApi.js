async function request(path, body) {
  let response
  try {
    response = await fetch(`/api/${path}`, { method: body ? 'POST' : 'GET', headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(45000) })
  } catch { throw new Error('分析服务未连接或请求超时。请启动本地分析服务后重试。') }
  let data
  try { data = await response.json() } catch { throw new Error('分析服务未连接。请确认 /api 代理和本地分析服务已启动。') }
  if (!response.ok) throw new Error(data.error?.message || '本次未取得分析结果')
  return data
}

export const getAnalysisHealth = () => request('health')
export const searchAmapPois = (district, keyword) => request('amap/pois', { district, keyword })
export const compareAmapRoutes = (origin, candidates) => request('amap/routes', { origin, candidates, coordinateSystem: 'GCJ02' })
export const explainEvidence = (question, evidence) => request('explain', { question, evidence })

// Evidence can change while an upstream model is still responding. Discard both
// results and errors from superseded explanations without cancelling POI/routes.
export function createExplanationGate() {
  let version = 0
  return {
    invalidate() { version++ },
    async run(operation) {
      const requestedVersion = ++version
      try {
        const result = await operation()
        return requestedVersion === version ? result : null
      } catch (error) {
        if (requestedVersion !== version) return null
        throw error
      }
    },
  }
}
