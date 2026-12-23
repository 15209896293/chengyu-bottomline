// Share in-flight requests between the map and the task view.
export function createScenarioCache(fetcher = (...args) => fetch(...args)) {
  const requests = new Map()
  function load(magnitude, full = false, refresh = false) {
    const key = `${full ? 'dashboard' : 'overview'}_M${Number(magnitude).toFixed(1)}`
    if (refresh) requests.delete(key)
    if (!requests.has(key)) {
      const request = Promise.resolve().then(async () => {
        const response = await fetcher(`${import.meta.env?.BASE_URL || '/'}data/${key}.json`)
        if (!response.ok) throw new Error(`加载 M${Number(magnitude).toFixed(1)} 数据失败: ${response.status}`)
        return response.json()
      }).catch(error => {
        if (requests.get(key) === request) requests.delete(key)
        throw error
      })
      requests.set(key, request)
    }
    return requests.get(key)
  }
  function invalidate(magnitude, full = false) {
    requests.delete(`${full ? 'dashboard' : 'overview'}_M${Number(magnitude).toFixed(1)}`)
  }
  return { load, invalidate }
}

export const scenarioData = createScenarioCache()
