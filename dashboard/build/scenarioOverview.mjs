import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

export const magnitudes = ['5.0', '5.5', '6.0', '6.5', '7.0', '7.5']

// Keep the source snapshots intact. The overview omits large map geometries.
export function createScenarioOverview(source) {
  const { meta, kpi, charts, prevention, cascade, time_evolution, sensitivity } = source
  return { meta, kpi, charts, prevention, cascade, time_evolution, sensitivity,
    map_layers: { hospitals: source.map_layers?.hospitals || [] } }
}

export function scenarioOverviewPlugin() {
  let directory
  function overview(magnitude) {
    const source = JSON.parse(readFileSync(resolve(directory, `dashboard_M${magnitude}.json`), 'utf8'))
    return JSON.stringify(createScenarioOverview(source))
  }
  return {
    name: 'scenario-overview',
    configResolved(config) { directory = resolve(config.root, 'public/data') },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const match = req.url?.match(/\/data\/overview_M(\d\.\d)\.json(?:\?.*)?$/)
        if (!match || !magnitudes.includes(match[1])) return next()
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(overview(match[1]))
      })
    },
    generateBundle() {
      for (const magnitude of magnitudes) {
        this.emitFile({ type: 'asset', fileName: `data/overview_M${magnitude}.json`, source: overview(magnitude) })
      }
    },
  }
}
