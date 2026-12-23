// Reuse parsed geometry when users move between map views.
export function createGeoCache(limit = 5) {
  const entries = new Map()
  function load(url, fetcher) {
    if (entries.has(url)) {
      const request = entries.get(url)
      entries.delete(url)
      entries.set(url, request)
      return request
    }
    const request = Promise.resolve().then(() => fetcher(url)).catch(error => {
      if (entries.get(url) === request) entries.delete(url)
      throw error
    })
    entries.set(url, request)
    if (entries.size > limit) entries.delete(entries.keys().next().value)
    return request
  }
  return { load }
}

export const geoData = createGeoCache()
