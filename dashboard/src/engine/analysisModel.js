/**
 * 主任务的数据解释与措施假设比较。
 * 主任务沿用随包 step15 单次依赖折减，不混用高级实验的迭代结果。
 * 本模块没有实时灾情、居民医疗覆盖率或实际干预效果的验证结论。
 */
import snapshot from './modelSnapshot.json' with { type: 'json' }

export const MODEL_VERSION = snapshot.version
export const MAIN_METHOD = snapshot.mainMethod
export const SYSTEMS = Object.freeze([
  { key: 'medical', name: '医疗', threshold: snapshot.thresholds.medical },
  { key: 'transport', name: '交通', threshold: snapshot.thresholds.transport },
  { key: 'rescue', name: '救援', threshold: snapshot.thresholds.rescue },
  { key: 'shelter', name: '避难', threshold: snapshot.thresholds.shelter },
].map(Object.freeze))

const r4 = value => Math.round(value * 10000) / 10000
const validRatio = value => Number.isFinite(value) && value >= 0 && value <= 1
const hasAllRatios = rates => SYSTEMS.every(({ key }) => validRatio(rates?.[key]))
const assumption = snapshot.interventionAssumptions

/** 与 step15 的顺序和折减公式相同；不是循环反馈至收敛的方法。 */
export function computeCausalCascade(base) {
  if (!hasAllRatios(base)) throw new TypeError('需要四系统完整且在 0 至 1 之间的基础功能率')
  const dep = snapshot.dependencyMatrix
  const transportLoss = 1 - base.transport
  const medical = base.medical * (1 - dep.medical.transport * transportLoss)
  const rescue = base.rescue * (1 - dep.rescue.transport * transportLoss)
    * (1 - dep.rescue.medical * (1 - medical) * 0.5)
  const shelter = base.shelter * (1 - dep.shelter.medical * (1 - medical))
    * (1 - dep.shelter.rescue * (1 - rescue))
    * (1 - dep.shelter.transport * transportLoss)
  return { medical: r4(medical), transport: r4(base.transport), rescue: r4(rescue), shelter: r4(shelter) }
}

/** 缺失、过期口径和不一致输入都保留为未知，不转换成正常或零值。 */
export function describeScenario(dashboard) {
  const magnitude = dashboard?.meta?.magnitude
  const auditedSnapshot = snapshot.snapshots.find(row => row.magnitude === magnitude)
  const knownMagnitude = Boolean(auditedSnapshot)
  const warnings = []
  if (!knownMagnitude) warnings.push('未取得受支持的六档地震情景，暂不能形成分析结论。')
  if (auditedSnapshot && dashboard.meta.generate_time !== auditedSnapshot.generatedAt) {
    warnings.push('情景生成时间与已核对快照不一致，暂不能使用当前版本标签。')
  }
  if (auditedSnapshot && (dashboard.meta.epicenter?.lng !== auditedSnapshot.epicenter.lng
    || dashboard.meta.epicenter?.lat !== auditedSnapshot.epicenter.lat)) {
    warnings.push('震源位置与已核对情景不一致，暂不能引用该快照结论。')
  }
  const rows = SYSTEMS.map(({ key, name, threshold }) => {
    const sys = dashboard?.cascade?.systems?.[key]
    const base = validRatio(sys?.base_ratio) ? sys.base_ratio : null
    const after = validRatio(sys?.cascade_ratio) ? sys.cascade_ratio : null
    const sourceThreshold = sys?.collapse_threshold
    const valid = base !== null && after !== null && sourceThreshold === threshold
    if (!valid) warnings.push(`${name}的基础值、级联值或阈值缺失／不一致。`)
    if (auditedSnapshot && base !== auditedSnapshot.base[key]) {
      warnings.push(`${name}的基础值与该震级已核对快照不一致，可能混用了其他情景。`)
    }
    if (valid && after > base + 0.00011) warnings.push(`${name}的依赖折减后功能率高于基础值，需检查口径。`)
    const breached = valid ? after < threshold : null
    if (valid && typeof sys.collapsed === 'boolean' && sys.collapsed !== breached) {
      warnings.push(`${name}的状态标记与当前阈值计算不一致。`)
    }
    const chartBase = dashboard?.charts?.collapse?.[`${key}_ratio`]
    if (valid && (!Number.isFinite(chartBase) || Math.abs(Math.min(chartBase, 1) - base) > 0.00011)) {
      warnings.push(`${name}的独立评估与级联基础值不一致。`)
    }
    return { key, name, base, after, threshold, breached, drop: valid ? r4(base - after) : null }
  })
  if (rows.every(row => row.base !== null && row.after !== null)) {
    const expected = computeCausalCascade(Object.fromEntries(rows.map(row => [row.key, row.base])))
    for (const row of rows) {
      if (Math.abs(expected[row.key] - row.after) > 0.00011) {
        warnings.push(`${row.name}不符合随包 step15 单次依赖折减口径，暂不能混用比较。`)
      }
    }
  }
  const valid = knownMagnitude && warnings.length === 0
  const breachedSystems = valid ? rows.filter(row => row.breached).map(row => row.name) : []
  return {
    valid,
    magnitude: knownMagnitude ? magnitude : null,
    method: MAIN_METHOD,
    version: MODEL_VERSION,
    rows,
    breachedSystems,
    cityBreached: valid ? breachedSystems.length > 0 : null,
    warnings,
    source: knownMagnitude ? `dashboard/public/data/dashboard_M${magnitude.toFixed(1)}.json` : null,
    generatedAt: dashboard?.meta?.generate_time || null,
    limitations: [
      '结果来自随包预计算情景，不代表实时灾情或实际震后状态。',
      '功能率是模型代理指标，设施同类通达关系不能直接等同于居民救治覆盖。',
      '依赖权重与阈值是模型设定；该工程一致性检查不构成科学有效性验证。',
    ],
  }
}

const STRATEGY_DEFINITIONS = Object.freeze([
  { key: 'baseline', name: '现状基线', roads: 0, medicalPoints: 0 },
  { key: 'A', name: '道路加固', roads: assumption.fullRoadCount, medicalPoints: 0 },
  { key: 'B', name: '医疗补点', roads: 0, medicalPoints: assumption.medicalPointCount },
  { key: 'C', name: '道路与医疗组合', roads: assumption.fullRoadCount, medicalPoints: assumption.medicalPointCount },
])

export const STRATEGY_ASSUMPTIONS = Object.freeze([
  `干预参数沿用旧版 step26 的 M${assumption.calibrationMagnitude.toFixed(1)} 假设，不是现场验证效果。`,
  `假设加固 ${assumption.fullRoadCount} 条路段使基础医疗功能率增加 15.84 个百分点、救援增加 15.15 个百分点。`,
  '假设每个医疗补点使基础医疗功能率增加 0.10 个百分点；组合措施采用增益相加。',
  `假设每条路段 ${assumption.roadCostYi.toFixed(2)} 亿元、每个医疗点 ${assumption.medicalPointCostYi.toFixed(2)} 亿元，均非工程报价。`,
  '在相同情景基础值上施加假设增益，再用同一个 step15 方法比较；不调用旧版共享策略结果。',
  '跨震级复用相同增益是一阶假设，未经验证；不据此声称临界震级推移或真实投资回报。',
  '措施按类别整体比较，尚未重算具体路段加固、实际医院容量或真实救援路线。',
])

function orderCandidates(candidates, objective) {
  const value = (candidate, key) => candidate.rows.find(row => row.key === key).after
  const count = candidate => candidate.breachedSystems.length
  const costThenKey = (a, b) => a.cost - b.cost || a.key.localeCompare(b.key)
  return [...candidates].sort((a, b) => {
    if (objective === 'medical') return value(b, 'medical') - value(a, 'medical') || costThenKey(a, b)
    if (objective === 'balanced') return count(a) - count(b) || costThenKey(a, b)
    const aMet = value(a, 'rescue') >= snapshot.thresholds.rescue
    const bMet = value(b, 'rescue') >= snapshot.thresholds.rescue
    if (aMet !== bMet) return aMet ? -1 : 1
    return aMet ? costThenKey(a, b) : value(b, 'rescue') - value(a, 'rescue') || costThenKey(a, b)
  })
}

/**
 * 四个固定措施包的假设比较。预算筛选可行包，目标决定排序。
 * 当前没有逐路段收益证据，故不伪造部分路段的最优分配或真实加固清单。
 */
export function compareStrategies(dashboard, { budget = 2, objective = 'rescue' } = {}) {
  const scenario = describeScenario(dashboard)
  const warnings = [...scenario.warnings]
  if (!Number.isFinite(budget) || budget < 0) warnings.push('预算必须为大于等于零的有限数值。')
  if (!['rescue', 'medical', 'balanced'].includes(objective)) warnings.push('未识别的比较目标。')
  const method = `${MAIN_METHOD}＋旧版干预参数的一阶假设试算`
  if (!scenario.valid || warnings.length) return {
    available: false, method, assumptions: [...STRATEGY_ASSUMPTIONS], warnings,
    strategies: [], recommendedKey: null, reason: '当前数据或条件不完整，暂不形成措施推荐。',
  }
  const before = Object.fromEntries(scenario.rows.map(row => [row.key, row.after]))
  const base = Object.fromEntries(scenario.rows.map(row => [row.key, row.base]))
  const strategies = STRATEGY_DEFINITIONS.map(definition => {
    const { roads, medicalPoints } = definition
    const cost = r4(roads * assumption.roadCostYi + medicalPoints * assumption.medicalPointCostYi)
    const adjusted = {
      ...base,
      medical: Math.min(1, base.medical + assumption.roadGains.medical * roads / assumption.fullRoadCount
        + assumption.pointGainMedical * medicalPoints),
      rescue: Math.min(1, base.rescue + assumption.roadGains.rescue * roads / assumption.fullRoadCount),
    }
    const after = definition.key === 'baseline' ? before : computeCausalCascade(adjusted)
    const rows = SYSTEMS.map(({ key, name, threshold }) => ({
      key, name, before: before[key], after: after[key], threshold, breached: after[key] < threshold,
    }))
    return {
      ...definition,
      cost,
      affordable: cost <= budget + 1e-9,
      rows,
      gains: Object.fromEntries(SYSTEMS.map(({ key }) => [key, r4(after[key] - before[key])])),
      breachedSystems: rows.filter(row => row.breached).map(row => row.name),
      source: assumption.source,
      evidenceState: definition.key === 'baseline' ? '随包模型结果' : '未经实证的干预假设试算',
    }
  })
  const feasible = strategies.filter(strategy => strategy.affordable)
  const recommended = orderCandidates(feasible, objective)[0]
  const rules = {
    rescue: '优先使救援达到 40% 设定阈值；达标包中选择假设成本较低者，均未达标则优先救援功能率较高者',
    medical: '优先提高假设医疗功能率；同值时选择假设成本较低者',
    balanced: '优先减少低于阈值的系统数；数量相同时选择假设成本较低者',
  }
  return {
    available: true,
    method,
    assumptions: [...STRATEGY_ASSUMPTIONS],
    warnings: scenario.magnitude === assumption.calibrationMagnitude ? [] : [
      `当前为 M${scenario.magnitude.toFixed(1)}；干预增益由 M6.5 假设跨震级复用，适用性尚未验证。`,
    ],
    strategies,
    recommendedKey: recommended.key,
    reason: `预算 ${budget.toFixed(1)} 亿元下，${rules[objective]}。当前候选为“${recommended.name}”。此为准备措施论证顺序，不代表真实最优施工或调度方案。`,
    objective,
    budget,
    sourceVersion: MODEL_VERSION,
  }
}
