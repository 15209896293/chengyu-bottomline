/** Read-only audit. Known legacy conflicts are reported, not rewritten or concealed. */
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import snapshot from '../src/engine/modelSnapshot.json' with { type: 'json' }
import { describeScenario, computeCausalCascade } from '../src/engine/analysisModel.js'
import { selfTest } from '../src/engine/realTimeEngine.js'

const dashboardRoot = fileURLToPath(new URL('../', import.meta.url))
const report = { modelVersion: snapshot.version, method: snapshot.mainMethod, checks: [], knownLegacyIssues: [], scientificValidation: '未验证' }
const hashes = new Set()
let failed = false
for (const record of snapshot.snapshots) {
  const name = `dashboard_M${record.magnitude.toFixed(1)}.json`
  const bytes = await readFile(resolve(dashboardRoot, 'public/data', name))
  const data = JSON.parse(bytes)
  const scenario = describeScenario(data)
  const sameFile = createHash('sha256').update(bytes).digest('hex') === record.sha256
  const recomputed = computeCausalCascade(record.base)
  const sameMethod = Object.entries(record.causal).every(([key, value]) => recomputed[key] === value)
  report.checks.push({ file: name, sourceIdentity: sameFile, scenarioConsistent: scenario.valid, causalFormulaMatches: sameMethod, breachedSystems: scenario.breachedSystems, warnings: scenario.warnings })
  if (!sameFile || !scenario.valid || !sameMethod) failed = true
  hashes.add(createHash('sha256').update(JSON.stringify(data.prevention)).digest('hex'))
  const legacy = data.prevention?.strategies?.find(row => row.strategy === 'baseline')
  const medical = data.charts?.collapse?.medical_ratio
  const rescue = data.charts?.collapse?.rescue_ratio
  if (!legacy || legacy.medical_ratio_before !== medical || legacy.rescue_ratio_before !== rescue) {
    report.knownLegacyIssues.push({ file: name, issue: '旧 prevention 基线与本情景不一致；主流程已改用同基线假设试算', legacyMedical: legacy?.medical_ratio_before ?? null, scenarioMedical: medical ?? null, legacyRescue: legacy?.rescue_ratio_before ?? null, scenarioRescue: rescue ?? null })
  }
}
if (hashes.size === 1) report.knownLegacyIssues.push({ issue: '六档 prevention 完全相同，原文件保留作历史证据，不能作为逐震级效果' })
const engineFailures = selfTest()
report.checks.push({ check: 'advancedIterativePythonReference', passed: engineFailures.length === 0, failures: engineFailures })
if (engineFailures.length) failed = true
report.engineeringConsistency = failed ? 'FAIL' : 'PASS'
console.log(JSON.stringify(report, null, 2))
process.exitCode = failed ? 1 : 0
