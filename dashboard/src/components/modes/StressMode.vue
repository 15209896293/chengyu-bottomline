<script setup>
import { ref, computed, onMounted } from 'vue'
import { Target, ShieldAlert, GitBranch, Loader2, AlertTriangle, FileText, Info } from 'lucide-vue-next'
import RealtimeProbe from './RealtimeProbe.vue'

const report = ref(null)
const vulnerable = ref(null)
const budget = ref(null)
const loading = ref(true)
const error = ref(null)
const selectedMagnitude = ref('5.0')
const copied = ref(false)
const copyError = ref('')
async function fetchReport(name, optional = false) {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}data/${name}.json`)
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`)
    return await response.json()
  } catch (cause) {
    if (optional) return null
    throw cause
  }
}
onMounted(async () => {
  try {
    const [stress, facilities, archivedBudget] = await Promise.all([
      fetchReport('stress_report'), fetchReport('vulnerable_exposure', true), fetchReport('budget_optimization', true)
    ])
    report.value = stress
    vulnerable.value = facilities
    budget.value = archivedBudget
    const keys = Object.keys(stress.dynamic_contagion?.by_magnitude || {})
    selectedMagnitude.value = String(stress.dynamic_contagion?.highlight_magnitude ?? keys[0] ?? '')
  } catch (cause) { error.value = cause.message }
  finally { loading.value = false }
})
const critical = computed(() => report.value?.reverse_stress?.magnitude_scan?.critical_magnitudes || {})
const magnitudeScan = computed(() => report.value?.reverse_stress?.magnitude_scan || {})
const epicenterScan = computed(() => report.value?.reverse_stress?.epicenter_scan || {})
const varc = computed(() => report.value?.var_cvar || null)
const contagion = computed(() => report.value?.dynamic_contagion || {})
const selectedContagion = computed(() => contagion.value.by_magnitude?.[selectedMagnitude.value] || null)
const systemNames = { medical: '医疗', transport: '交通', rescue: '救援', shelter: '避难' }
const criticalRows = computed(() => Object.entries(systemNames).map(([key, name]) => ({ key, name, value: critical.value[key] })))
const dynamicRows = computed(() => Object.entries(systemNames).map(([key, name]) => {
  const fixed = selectedContagion.value?.fixed_dependency?.systems?.[key]
  const dynamic = selectedContagion.value?.dynamic_dependency?.systems?.[key]
  return { key, name, fixed: fixed?.at(-1), dynamic: dynamic?.at(-1) }
}))
const exposureRows = computed(() => vulnerable.value?.by_type || [])
const number = value => Number.isFinite(value) ? value.toFixed(2) : '暂无数据'
const percentage = value => Number.isFinite(value) ? `${(value * 100).toFixed(1)}%` : '暂无数据'
const mag = value => Number.isFinite(value) ? `M${value.toFixed(1)}` : '扫描范围内未触及 / 未提供'
const budgetSnapshot = computed(() => budget.value?.highlights || null)
async function exportDiagnosis() {
  copyError.value = ''
  const lines = [
    '城域底线 · 高级实验快照摘录',
    `来源: stress_report.json · ${report.value?.report_meta?.generated_at || '生成时间未记录'}`,
    '口径: 旧版 step20 连续扫描 / 参数扰动 / 时间演化，独立于主任务单次依赖方法。',
    `扫描触发阈值: 城市 ${mag(critical.value.city)}；${criticalRows.value.map(row => `${row.name} ${mag(row.value)}`).join('；')}`,
    `模型分布: VaR95 ${number(varc.value?.var95_yi)}亿元；CVaR95 ${number(varc.value?.cvar95_yi)}亿元。`,
    '这些是预计算假设试验，未验证真实震后状态、直接经济损失或干预收益；不据此制定保险价格、准备金或救援调度。'
  ]
  try {
    await navigator.clipboard.writeText(lines.join('\n'))
    copied.value = true
  } catch { copyError.value = '复制失败，请使用浏览器允许的复制方式。' }
}
</script>

<template>
  <div class="stress-mode">
    <div v-if="loading" class="empty"><Loader2 :size="24" class="spin" /> 加载高级实验快照…</div>
    <div v-else-if="error" class="empty"><AlertTriangle :size="22" /> {{ error }}</div>
    <template v-else>
      <section class="archive-banner">
        <Info :size="20" />
        <div><h2>极端条件下，模型结果如何变化？</h2><p>本页读取独立实验快照，生成于 {{ report?.report_meta?.generated_at || '未记录时间' }}。连续扫描使用旧版实验方法，不能把这里的临界值与四步主任务直接拼接，也未验证真实灾情。</p></div>
        <button class="export-btn" @click="exportDiagnosis"><FileText :size="14" /> {{ copied ? '已复制摘录' : '复制实验摘录' }}</button>
      </section>
      <p v-if="copyError" class="warning">{{ copyError }}</p>
      <div class="analysis-cards">
        <section class="analysis-card">
          <h3><Target :size="17" /> 连续震级扫描</h3>
          <p class="metric-highlight">首次触及设定阈值 {{ mag(critical.city) }}</p>
          <table><thead><tr><th>系统</th><th>扫描结果</th></tr></thead><tbody><tr v-for="row in criticalRows" :key="row.key"><td>{{ row.name }}</td><td>{{ mag(row.value) }}</td></tr></tbody></table>
          <p class="subtle">{{ magnitudeScan.caliber_note || '连续扫描的步长、插值与级联计算方法需结合源脚本解读。' }}</p>
        </section>
        <section class="analysis-card">
          <h3><ShieldAlert :size="17" /> 参数扰动下的尾部结果</h3>
          <template v-if="varc"><p class="subtle">M{{ varc.magnitude }} · 预计算 {{ varc.n_samples }} 次采样</p>
            <table><tbody><tr><td>确定参数参考值</td><td>{{ number(varc.deterministic_loss_yi) }} 亿元</td></tr><tr><td>模型分布95%分位（VaR95）</td><td>{{ number(varc.var95_yi) }} 亿元</td></tr><tr><td>超过95%分位部分的均值（CVaR95）</td><td>{{ number(varc.cvar95_yi) }} 亿元</td></tr></tbody></table>
            <p class="subtle">GDP流量比例折算的模型量。分位数不是损失上限；不能直接用作准备金、巨灾保险定价或真实直接经济损失。</p>
          </template><p v-else class="subtle">本快照未提供尾部结果。</p>
        </section>
        <section class="analysis-card">
          <h3><GitBranch :size="17" /> 依赖随时间变化的假设</h3>
          <label class="field">独立实验震级 <select v-model="selectedMagnitude"><option v-for="(_, key) in contagion.by_magnitude" :key="key" :value="key">M{{ key }}</option></select></label>
          <table><thead><tr><th>系统</th><th>固定依赖·末时点</th><th>变化依赖·末时点</th></tr></thead><tbody><tr v-for="row in dynamicRows" :key="row.key"><td>{{ row.name }}</td><td>{{ percentage(row.fixed) }}</td><td>{{ percentage(row.dynamic) }}</td></tr></tbody></table>
          <p class="subtle">时点与变化参数为模型设定。此表用于比较两种假设，不代表已经观测到的72小时演变。</p>
        </section>
        <section class="analysis-card">
          <h3><Target :size="17" /> 破裂位置扫描</h3>
          <p class="metric-highlight">参考位置 {{ epicenterScan.baseline_epicenter?.lon ?? '—' }}, {{ epicenterScan.baseline_epicenter?.lat ?? '—' }}</p>
          <p class="subtle">偏移网格（km）：{{ epicenterScan.offsets_km?.join('、') || '未提供' }}。</p>
          <div class="heatmap-wrap"><table class="heatmap" v-if="epicenterScan.critical_mag_matrix"><tbody><tr v-for="(row, index) in epicenterScan.critical_mag_matrix" :key="index"><td v-for="(value, j) in row" :key="j" :class="{ scanValue: value != null }">{{ value == null ? '—' : value.toFixed(1) }}</td></tr></tbody></table></div>
          <p class="subtle">{{ epicenterScan.indicator_note || '单元格表示该位置假设下首次触及阈值的震级；空白保留为未提供。' }}</p>
        </section>
      </div>
      <details class="archive-details"><summary>查看脆弱设施抽样与旧版预算实验的范围</summary>
        <p class="subtle">脆弱设施为查询样本，不是完整名录；暴露比例只适用于已取得的样本。</p>
        <table><thead><tr><th>样本类型</th><th>已查询数量</th><th>高烈度区占样本比例</th></tr></thead><tbody><tr v-for="row in exposureRows" :key="row.type"><td>{{ row.type }}</td><td>{{ row.count ?? '未提供' }}</td><td>{{ percentage(row.exposure_ratio) }}</td></tr></tbody></table>
        <p class="subtle" v-if="budgetSnapshot">旧版 budget_optimization.json 记录最低假设预算 {{ number(budgetSnapshot.min_budget_for_city_saved_yi) }} 亿元。其线性均摊收益和状态口径与主任务不同，保留为实验记录，不作为本次预算建议；请回到“准备方案”进行同一口径比较。</p>
      </details>
      <details class="archive-details"><summary>浏览器近似探针 · 独立实验</summary><p class="subtle">连续插值、迭代方法和震源偏移近似用于探索；不回写主任务情景，不代表完整地震与路网重算。</p><RealtimeProbe /></details>
    </template>
  </div>
</template>

<style scoped>
.stress-mode { display:flex; flex-direction:column; gap:14px; color:var(--av-foreground); }
.archive-banner { display:flex; align-items:flex-start; gap:13px; border:1px solid var(--primary-border); padding:16px 20px; background:linear-gradient(110deg,rgba(0,217,255,.06),rgba(17,26,42,.8)); border-radius:8px; }
.archive-banner>svg { flex-shrink:0; color:var(--av-primary); margin-top:4px; }
h2 { font-size:19px; margin:0 0 6px; font-weight:650; }
h3 { display:flex; align-items:center; gap:8px; font-size:14px; font-weight:650; margin:0 0 8px; }
h3 svg { color:var(--av-primary); }
p { font-size:12px; line-height:1.8; }
.export-btn { margin-left:auto; flex-shrink:0; display:flex; gap:6px; align-items:center; border:1px solid var(--primary-border); background:rgba(0,217,255,.08); padding:7px 12px; border-radius:4px; color:var(--av-primary); cursor:pointer; font-size:11px; }
.analysis-cards { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; }
.analysis-card,.archive-details { padding:17px 20px; border:1px solid var(--av-border); background:var(--av-card); border-radius:8px; }
.metric-highlight { color:var(--av-primary); font-size:16px; margin:7px 0 12px; }
table { width:100%; border-collapse:collapse; font-size:11px; margin:9px 0; }
th { font-weight:400; color:var(--av-muted-foreground); }
th,td { text-align:right; padding:8px 5px; border-bottom:1px solid var(--av-border); }
th:first-child,td:first-child { text-align:left; }
.subtle { font-size:11px; color:var(--av-muted-foreground); line-height:1.8; margin-top:10px; }
.field { font-size:12px; display:flex; align-items:center; gap:10px; }
select { background:#101c2c; color:var(--av-foreground); border:1px solid var(--av-border); border-radius:4px; padding:5px 12px; }
.heatmap-wrap { overflow-x:auto; }
.heatmap td { text-align:center; padding:6px; border:1px solid var(--av-border); }
.scanValue { background:rgba(255,184,0,.07); color:var(--state-warning); }
.archive-details summary { color:var(--av-primary); cursor:pointer; font-size:12px; }
.warning { color:var(--state-warning); }
.empty { display:flex; justify-content:center; align-items:center; gap:12px; min-height:200px; color:var(--av-muted-foreground); }
@media(max-width:800px){ .analysis-cards { grid-template-columns:1fr; } .archive-banner { flex-wrap:wrap; } .export-btn { margin-left:0; } }
</style>
