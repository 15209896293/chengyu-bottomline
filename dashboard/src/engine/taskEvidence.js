import { describeScenario, compareStrategies } from './analysisModel.js'

const text = value => typeof value === 'string' && value.trim().length > 0
function validLocation(value) {
  if (!text(value)) return false
  const parts = value.split(',')
  if (parts.length !== 2 || parts.some(part => !part.trim())) return false
  const [lng, lat] = parts.map(Number)
  return Number.isFinite(lng) && Number.isFinite(lat) && lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90
}
const validPoint = point => point && text(point.id) && text(point.name) && validLocation(point.location)
const validResult = result => result && text(result.source) && text(result.fetchedAt)
  && Number.isFinite(Date.parse(result.fetchedAt)) && result.coordinateSystem === 'GCJ-02（高德坐标）'

/** A completed query belongs to one task context; blank/reset results are not adopted evidence. */
function resourcesForTask(resource, magnitude, district) {
  const scope = district || '合肥市'
  if (!resource || resource.kind !== 'amap' || resource.magnitude !== magnitude || resource.district !== scope) return null
  const pois = validResult(resource.pois) && resource.pois.query?.district === scope
    && Array.isArray(resource.pois.pois) && resource.pois.pois.length > 0
    && resource.pois.pois.every(validPoint) ? resource.pois : null
  const routes = validResult(resource.routes) && validLocation(resource.routes.origin)
    && Array.isArray(resource.routes.routes) && resource.routes.routes.length > 0
    && resource.routes.routes.every(route => validPoint(route) && typeof route.available === 'boolean'
      && (route.available
        ? Number.isFinite(route.durationSeconds) && route.durationSeconds >= 0 && Number.isFinite(route.distanceMeters) && route.distanceMeters >= 0
        : route.durationSeconds === null && route.distanceMeters === null)) ? resource.routes : null
  if (!pois && !routes) return null
  return JSON.parse(JSON.stringify({ kind: 'amap', magnitude, district: scope, pois, routes }))
}

export function buildTaskEvidence(data, task) {
  const scenario = describeScenario(data)
  if (!scenario.valid) return null
  const comparison = compareStrategies(data, { budget: task.budget, objective: task.objective })
  const selected = comparison.strategies.find(s => s.key === task.strategy)
  return {
    title: '城域底线 · 地震情景推演摘要',
    scenario: { magnitude: scenario.magnitude, scope: '合肥全市', focus: task.district || '合肥全市', epicenter: data.meta.epicenter, snapshotDate: scenario.generatedAt },
    model: { version: scenario.version, method: scenario.method, source: scenario.source },
    findings: scenario.rows,
    findingText: scenario.cityBreached ? `${scenario.breachedSystems.join('、')}低于模型设定阈值，需优先讨论保障措施。` : '四系统在当前模型中均未低于设定阈值，仍需关注余量与数据限制。',
    comparison: { budgetYi: task.budget, objective: task.objective, recommendedKey: comparison.recommendedKey, reason: comparison.reason, selected: selected?.affordable ? selected : null, assumptions: comparison.assumptions, warnings: comparison.warnings },
    resources: resourcesForTask(task.resourceEvidence, scenario.magnitude, task.district),
    limitations: [...scenario.limitations, '候选医院存在不代表具备接诊与救援能力；日常规划路线不证明震后通行。', '建议需复核道路现场条件、设施能力、实际成本与专业适用性。'],
  }
}
const pct = value => `${(value * 100).toFixed(2)}%`
const objectiveNames = { rescue: '救援先达到设定阈值', medical: '医疗指标优先', balanced: '减少不足系统数' }
const strategyNames = { baseline: '现状基线', A: '道路加固', B: '医疗补点', C: '道路与医疗组合' }
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const mdText = value => String(value ?? '').replace(/[\r\n]+/g, ' ').replace(/\|/g, '\\|')

function requireReport(evidence) {
  const ratios = value => Number.isFinite(value) && value >= 0 && value <= 1
  if (!evidence || !Number.isFinite(evidence.scenario?.magnitude)
    || !text(evidence.title) || !text(evidence.scenario.scope) || !text(evidence.scenario.focus)
    || !text(evidence.model?.method) || !text(evidence.model.version) || !text(evidence.model.source)
    || !text(evidence.findingText) || !Array.isArray(evidence.findings) || evidence.findings.length !== 4
    || !evidence.findings.every(row => text(row.name) && ratios(row.base) && ratios(row.after) && ratios(row.threshold) && typeof row.breached === 'boolean')
    || !Number.isFinite(evidence.comparison?.budgetYi) || evidence.comparison.budgetYi < 0
    || !Object.hasOwn(objectiveNames, evidence.comparison.objective)
    || !text(evidence.comparison.reason) || !Array.isArray(evidence.comparison.assumptions)
    || !Array.isArray(evidence.comparison.warnings) || !Array.isArray(evidence.limitations)
    || ![...evidence.comparison.assumptions, ...evidence.comparison.warnings, ...evidence.limitations].every(text)) {
    throw new Error('没有可导出的有效情景，请先取得完整分析结果')
  }
  const selected = evidence.comparison.selected
  if (selected && (!text(selected.name) || !Number.isFinite(selected.cost) || selected.cost < 0
    || selected.cost > evidence.comparison.budgetYi || !Array.isArray(selected.rows) || selected.rows.length !== 4
    || !selected.rows.every(row => text(row.name) && ratios(row.before) && ratios(row.after) && ratios(row.threshold)))) {
    throw new Error('所选措施的比较结果不完整，暂不能导出')
  }
  return evidence
}

function resourceLines(resources) {
  if (!resources) return ['本次未取得已采用的在线资源查询证据。']
  const lines = []
  if (resources.pois) {
    const result = resources.pois
    lines.push(`候选医院查询：${resources.district}；来源：${result.source}；查询时间：${result.fetchedAt}。`)
    for (const poi of result.pois) lines.push(`- ${poi.name}；地址：${poi.address || '待核实'}；POI编号：${poi.id}；高德坐标：${poi.location}。`)
    if (result.coverage) lines.push(result.coverage)
  }
  if (resources.routes) {
    const result = resources.routes
    lines.push(`日常路线比较：起点 ${result.origin}；来源：${result.source}；查询时间：${result.fetchedAt}。`)
    for (const route of result.routes) lines.push(`- ${route.name}（POI ${route.id}）：${route.available ? `预计 ${(route.durationSeconds / 60).toFixed(1)} 分钟 / ${(route.distanceMeters / 1000).toFixed(2)} 公里` : '未取得可用路线，不能用零时间代替'}。`)
    if (result.limitation) lines.push(result.limitation)
  }
  return lines
}

function selectedText(comparison) {
  if (!comparison.selected) return '尚未选中预算内的措施包。规则候选不等于已采用方案。'
  const selected = comparison.selected
  return `当前选中：${selected.name}；假设成本 ${selected.cost.toFixed(1)} 亿元。${selected.key === 'baseline' ? '当前仅查看现状基线，尚未采用干预措施。' : '这是用户选择的假设措施包，不代表已实施或已验证收益。'}`
}

export function renderTaskMarkdown(input) {
  const evidence = requireReport(input)
  const { scenario, model, comparison } = evidence
  const lines = [
    `# ${evidence.title}`, '',
    `情景：M${scenario.magnitude.toFixed(1)}；模型范围：${scenario.scope}；关注：${scenario.focus}。`,
    `数据快照：${scenario.snapshotDate}；方法：${model.method}；版本：${model.version}。`,
    `来源：${model.source}`, '', '## 发现与依据', '', evidence.findingText, '',
    '| 系统 | 独立功能率 | 依赖折减后 | 设定阈值 | 结果 |', '| --- | --- | --- | --- | --- |',
    ...evidence.findings.map(r => `| ${mdText(r.name)} | ${pct(r.base)} | ${pct(r.after)} | ${pct(r.threshold)} | ${r.breached ? '低于阈值' : '未低于阈值'} |`),
    '', '## 准备措施讨论', '', `假设预算：${comparison.budgetYi.toFixed(1)} 亿元；比较目标：${objectiveNames[comparison.objective]}。`,
    `规则候选：${strategyNames[comparison.recommendedKey] || '暂无候选'}。`, comparison.reason, selectedText(comparison),
    '', '### 条件与假设', '', ...comparison.assumptions.map(x => `- ${x}`), ...comparison.warnings.map(x => `- ${x}`),
    '', '## 资源核查', '', ...resourceLines(evidence.resources),
    '', '## 待核实与限制', '', ...evidence.limitations.map(x => `- ${x}`), '',
  ]
  return lines.join('\n')
}

export function renderTaskText(input) {
  const evidence = requireReport(input)
  const { scenario, model, comparison } = evidence
  const lines = [evidence.title, '城市地震救援保障推演 · 供预案讨论与演练参考', '',
    `地震情景：M${scenario.magnitude.toFixed(1)}`, `模型范围：${scenario.scope}；关注区域：${scenario.focus}`,
    `数据快照：${scenario.snapshotDate || '未记录'}`, '', '一、发现与依据', evidence.findingText, '',
    '系统｜独立功能率｜依赖折减后｜设定阈值｜模型判断',
    ...evidence.findings.map(row => `${row.name}｜${pct(row.base)}｜${pct(row.after)}｜${pct(row.threshold)}｜${row.breached ? '低于阈值' : '未低于阈值'}`),
    '', '二、准备措施讨论', `假设预算：${comparison.budgetYi.toFixed(1)} 亿元`, `比较目标：${objectiveNames[comparison.objective]}`,
    `规则候选：${strategyNames[comparison.recommendedKey] || '暂无候选'}`, comparison.reason, selectedText(comparison),
  ]
  if (comparison.selected && comparison.selected.key !== 'baseline') {
    lines.push('', '当前所选措施：同一方法下的假设比较', '系统｜措施前｜措施假设后｜设定阈值',
      ...comparison.selected.rows.map(row => `${row.name}｜${pct(row.before)}｜${pct(row.after)}｜${pct(row.threshold)}`))
  }
  lines.push('', '三、条件与假设', ...comparison.warnings.map(line => `- ${line}`), ...comparison.assumptions.map(line => `- ${line}`),
    '', '四、资源核查', ...resourceLines(evidence.resources), '', '五、待核实与限制', ...evidence.limitations.map(line => `- ${line}`),
    '', '六、数据来源与方法', `计算方法：${model.method}`, `数据版本：${model.version}`, `来源：${model.source}`,
    '本报告记录当前界面条件下的推演结果，不是实时灾情、实施指令或效果证明。', '')
  return lines.join('\n')
}

const reportCss = `
*{box-sizing:border-box}body{margin:0;background:#edf2f6;color:#172b40;font:14px/1.8 "Microsoft YaHei","PingFang SC",sans-serif}.report-document{max-width:960px;margin:32px auto;padding:48px 54px;background:white;box-shadow:0 6px 28px #23364d15}.report-kicker{color:#087b93;letter-spacing:2px;font-size:12px}.report-document h1{font-size:28px;line-height:1.45;margin:9px 0 5px}.report-subtitle{color:#65778b;margin:0 0 24px}.report-meta{display:grid;grid-template-columns:1fr 1fr;gap:6px 28px;padding:17px 20px;background:#f3f7fa;border-left:3px solid #009fbd;font-size:13px}.report-meta p{margin:0}.report-document h2{font-size:18px;margin:30px 0 12px;padding-bottom:8px;border-bottom:1px solid #dce5ec}.report-document h3{font-size:14px;margin:18px 0 8px}.report-lead{font-size:17px;font-weight:600;color:#173b50}.report-document table{border-collapse:collapse;width:100%;margin:14px 0;font-size:13px}.report-document th,.report-document td{text-align:left;border-bottom:1px solid #dce5ec;padding:10px 12px;vertical-align:top}.report-document th{background:#f1f6f9;font-weight:600}.report-document td.alert{color:#a94828;font-weight:600}.report-document ul{padding-left:21px;margin:10px 0}.report-document li{margin:5px 0}.report-notice{padding:11px 15px;background:#fff7e7;border-left:3px solid #d19a32;font-size:13px}.report-source{overflow-wrap:anywhere;color:#65778b;font-size:12px}.report-document .report-muted{color:#65778b;font-size:13px}.report-document .report-table-wrap{overflow-x:auto}.report-footer{border-top:1px solid #dce5ec;margin-top:30px;padding-top:16px;font-size:12px;color:#65778b}@media(max-width:650px){.report-document{padding:24px 18px;margin:0}.report-document h1{font-size:23px}.report-meta{grid-template-columns:1fr}.report-document th,.report-document td{padding:8px;font-size:12px}}@media print{body{background:white}.report-document{max-width:none;box-shadow:none;margin:0;padding:0}h2,h3{break-after:avoid}table{break-inside:avoid}}`

function htmlList(items) { return `<ul>${items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` }
function resourceHtml(resources) {
  if (!resources) return '<p class="report-muted">本次未取得已采用的在线资源查询证据。</p>'
  const parts = []
  if (resources.pois) {
    const result = resources.pois
    parts.push(`<h3>候选医院 · ${escapeHtml(resources.district)}</h3><p class="report-source">来源：${escapeHtml(result.source)} · 查询时间：${escapeHtml(result.fetchedAt)}</p>
      <div class="report-table-wrap"><table><thead><tr><th>候选资源</th><th>地址</th><th>编号与坐标</th></tr></thead><tbody>${result.pois.map(poi => `<tr><td>${escapeHtml(poi.name)}</td><td>${escapeHtml(poi.address || '待核实')}</td><td>${escapeHtml(poi.id)}<br>${escapeHtml(poi.location)}</td></tr>`).join('')}</tbody></table></div>`)
    if (result.coverage) parts.push(`<p class="report-muted">${escapeHtml(result.coverage)}</p>`)
  }
  if (resources.routes) {
    const result = resources.routes
    parts.push(`<h3>日常路线比较</h3><p class="report-source">高德坐标起点：${escapeHtml(result.origin)} · 来源：${escapeHtml(result.source)} · 查询时间：${escapeHtml(result.fetchedAt)}</p>
      <div class="report-table-wrap"><table><thead><tr><th>候选资源</th><th>预计日常驾车时间</th><th>距离</th></tr></thead><tbody>${result.routes.map(route => `<tr><td>${escapeHtml(route.name)}<br><small>POI ${escapeHtml(route.id)}</small></td><td>${route.available ? `${(route.durationSeconds / 60).toFixed(1)} 分钟` : '未取得可用路线'}</td><td>${route.available ? `${(route.distanceMeters / 1000).toFixed(2)} 公里` : '暂无'}</td></tr>`).join('')}</tbody></table></div>`)
    if (result.limitation) parts.push(`<p class="report-notice">${escapeHtml(result.limitation)}</p>`)
  }
  return parts.join('')
}

/** All dynamic values are escaped before this fragment enters the in-page preview. */
export function renderTaskReportBody(input) {
  const evidence = requireReport(input)
  const { scenario, model, comparison } = evidence
  const selectedRows = comparison.selected && comparison.selected.key !== 'baseline' ? `<h3>当前所选措施的假设比较</h3><div class="report-table-wrap"><table><thead><tr><th>系统</th><th>措施前（依赖后）</th><th>措施假设后（依赖后）</th><th>设定阈值</th></tr></thead><tbody>${comparison.selected.rows.map(row => `<tr><td>${escapeHtml(row.name)}</td><td>${pct(row.before)}</td><td>${pct(row.after)}</td><td>${pct(row.threshold)}</td></tr>`).join('')}</tbody></table></div>` : ''
  return `<article class="report-document">
    <div class="report-kicker">城域底线 · 城市地震救援保障推演</div><h1>${escapeHtml(evidence.title)}</h1><p class="report-subtitle">记录当前情景、分析依据与准备措施取舍，供预案讨论和演练参考。</p>
    <div class="report-meta"><p><strong>情景：</strong>M${scenario.magnitude.toFixed(1)}</p><p><strong>模型范围：</strong>${escapeHtml(scenario.scope)}</p><p><strong>关注区域：</strong>${escapeHtml(scenario.focus)}</p><p><strong>数据快照：</strong>${escapeHtml(scenario.snapshotDate || '未记录')}</p></div>
    <h2>一、发现与依据</h2><p class="report-lead">${escapeHtml(evidence.findingText)}</p>
    <div class="report-table-wrap"><table><thead><tr><th>系统</th><th>独立功能率</th><th>依赖折减后</th><th>设定阈值</th><th>模型判断</th></tr></thead><tbody>${evidence.findings.map(row => `<tr><td>${escapeHtml(row.name)}</td><td>${pct(row.base)}</td><td class="${row.breached ? 'alert' : ''}">${pct(row.after)}</td><td>${pct(row.threshold)}</td><td>${row.breached ? '低于阈值' : '未低于阈值'}</td></tr>`).join('')}</tbody></table></div>
    <h2>二、准备措施讨论</h2><p><strong>假设预算：</strong>${comparison.budgetYi.toFixed(1)} 亿元　<strong>比较目标：</strong>${escapeHtml(objectiveNames[comparison.objective])}</p><p><strong>规则候选：</strong>${escapeHtml(strategyNames[comparison.recommendedKey] || '暂无候选')}</p><p>${escapeHtml(comparison.reason)}</p><p class="report-notice">${escapeHtml(selectedText(comparison))}</p>${selectedRows}
    <h2>三、条件与假设</h2>${comparison.warnings.map(warning => `<p class="report-notice">${escapeHtml(warning)}</p>`).join('')}${htmlList(comparison.assumptions)}
    <h2>四、资源核查</h2>${resourceHtml(evidence.resources)}
    <h2>五、待核实与限制</h2>${htmlList(evidence.limitations)}
    <h2>六、数据来源与方法</h2><p class="report-source">计算方法：${escapeHtml(model.method)}<br>数据版本：${escapeHtml(model.version)}<br>来源：${escapeHtml(model.source)}</p>
    <p class="report-footer">本报告记录当前界面条件下的推演结果，不是实时灾情、实施指令或效果证明。</p>
  </article>`
}

export function renderTaskHtml(evidence) {
  const body = renderTaskReportBody(evidence)
  return `<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(evidence.title)}</title><style>${reportCss}</style></head><body>${body}</body></html>`
}

export function createTaskDownload(evidence, format = 'html') {
  requireReport(evidence)
  const types = { html: ['text/html;charset=utf-8', renderTaskHtml], txt: ['text/plain;charset=utf-8', renderTaskText], md: ['text/markdown;charset=utf-8', renderTaskMarkdown] }
  if (!Object.hasOwn(types, format)) throw new Error('请选择 HTML、TXT 或 Markdown 格式')
  const [mimeType, render] = types[format]
  return { filename: `城域底线_推演报告_M${evidence.scenario.magnitude.toFixed(1)}.${format}`, mimeType, content: render(evidence), format }
}

export function downloadTaskEvidence(evidence, { format = 'html' } = {}) {
  const file = createTaskDownload(evidence, format)
  const url = URL.createObjectURL(new Blob([format === 'html' ? file.content : `\uFEFF${file.content}`], { type: file.mimeType }))
  const link = document.createElement('a')
  link.href = url
  link.download = file.filename
  document.body.appendChild(link); link.click(); link.remove()
  const timer = setTimeout(() => URL.revokeObjectURL(url), 30000)
  timer?.unref?.()
  return { filename: file.filename, format, mimeType: file.mimeType }
}
