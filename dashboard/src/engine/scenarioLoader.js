/** Only the latest requested scenario can update visible state, including errors. */
export function createScenarioLoader({ fetcher, onStart, onData, onError, onFinish }) {
  const cache = new Map()
  let requestId = 0
  async function load(magnitude, { refresh = false } = {}) {
    const id = ++requestId
    onStart?.()
    try {
      if (refresh) cache.delete(magnitude)
      let json = cache.get(magnitude)
      if (!json) {
        json = await fetcher(magnitude)
        // Superseded requests must not overwrite a newer refresh's cache.
        if (id !== requestId) return null
        if (json?.meta?.magnitude !== magnitude || !json?.cascade?.systems || !json?.charts?.collapse) {
          throw new Error('返回数据与所选情景不一致或缺少核心分析字段')
        }
        cache.set(magnitude, json)
      }
      if (id !== requestId) return null
      onData?.(json)
      return json
    } catch (error) {
      if (id === requestId) onError?.(error)
      return null
    } finally {
      if (id === requestId) onFinish?.()
    }
  }
  return { load }
}
