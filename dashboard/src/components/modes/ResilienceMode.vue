<script setup>
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { ShieldCheck, Shield, Route, Building2, Info, Loader2 } from 'lucide-vue-next'
import echarts from '../../engine/echartsSetup.js'
import { useDashboardData } from '../../composables/useDashboardData.js'
import { useMagnitude } from '../../composables/useMagnitude.js'
import { useAnalysisTask } from '../../composables/useAnalysisTask.js'
import { compareStrategies, describeScenario } from '../../engine/analysisModel.js'
import MapContainer from '../map/MapContainer.vue'

const { data, loading, error } = useDashboardData()
const { currentMag } = useMagnitude()
const { task, setDistrict, setBudget, setObjective, setStrategy } = useAnalysisTask()
const scenario = computed(() => describeScenario(data))
const comparison = computed(() => compareStrategies(data, { budget: task.budget, objective: task.objective }))
const selected = computed(() => comparison.value.strategies.find(s => s.key === task.strategy) || comparison.value.strategies[0] || null)
const suggested = computed(() => comparison.value.strategies.find(s => s.key === comparison.value.recommendedKey) || null)
const objectiveNames = { rescue: '救援先达到设定阈值', medical: '医疗指标优先', balanced: '减少不足系统数' }
const icons = { baseline: Shield, A: Route, B: Building2, C: ShieldCheck }
const layers = ref({ districts: true, roads: true, blockedRoads: true, hospitals: true, rescue: false, shelters: false, hazards: false, fault: true, intensity: false, epicenter: true })
const pct = value => Number.isFinite(value) ? `${(value * 100).toFixed(2)}%` : '暂无数据'
const gainText = value => Number.isFinite(value) ? `${value >= 0 ? '+' : ''}${(value * 100).toFixed(2)} 个百分点` : '暂无数据'
const chartEl = ref(null)
let chart = null
let observer = null
function renderChart() {
  if (!chartEl.value || !selected.value) return
  chart ||= echarts.init(chartEl.value)
  const rows = selected.value.rows
  chart.setOption({
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#101c2c', borderColor: '#1B2640', textStyle: { color: '#E2E8F0' }, valueFormatter: v => `${Number(v).toFixed(2)}%` },
    legend: { data: ['当前基线（依赖后）', '措施假设（依赖后）'], textStyle: { color: '#94a3b8', fontSize: 10 }, top: 2 },
    grid: { top: 37, bottom: 28, left: 43, right: 13 },
    xAxis: { type: 'category', data: rows.map(r => r.name), axisLabel: { color: '#94a3b8' }, axisLine: { lineStyle: { color: '#1B2640' } } },
    yAxis: { type: 'value', min: 0, max: 100, axisLabel: { color: '#94a3b8', formatter: '{value}%' }, splitLine: { lineStyle: { color: '#1B2640' } } },
    series: [
      { name: '当前基线（依赖后）', type: 'bar', data: rows.map(r => +(r.before * 100).toFixed(2)), itemStyle: { color: '#50657e', borderRadius: [3, 3, 0, 0] }, barMaxWidth: 27 },
      { name: '措施假设（依赖后）', type: 'bar', data: rows.map(r => +(r.after * 100).toFixed(2)), itemStyle: { color: '#00D9FF', borderRadius: [3, 3, 0, 0] }, barMaxWidth: 27 }
    ]
  }, true)
}
onMounted(async () => {
  await nextTick()
  renderChart()
  observer = new ResizeObserver(() => chart?.resize())
  if (chartEl.value) observer.observe(chartEl.value)
})
watch(selected, () => nextTick(() => {
  renderChart()
  if (chartEl.value) observer?.observe(chartEl.value)
}), { deep: true })
onBeforeUnmount(() => { observer?.disconnect(); chart?.dispose() })
</script>

<template>
  <div class="prepare-mode" data-testid="prepare-mode">
    <div v-if="loading" class="prepare-empty"><Loader2 :size="22" class="spin" /> 正在取得当前情景</div>
    <div v-else-if="error || !comparison.available" class="prepare-empty">
      <Info :size="22" />
      <div>当前数据未满足比较条件，暂不形成推荐。<p>{{ error || comparison.warnings.join('；') }}</p></div>
    </div>
    <template v-else>
      <section class="decision-brief">
        <div>
          <div class="eyebrow">从分析到准备 · M{{ currentMag.toFixed(1) }}</div>
          <h2>有限资源，先论证哪类准备措施？</h2>
          <p>比较同一情景、同一依赖方法下的措施假设。当前基线{{ scenario.breachedSystems.length ? '中'+scenario.breachedSystems.join('、')+'低于设定阈值' : '未低于设定阈值' }}。</p>
        </div>
        <div class="method-tag">假设试算 · 未经实证</div>
      </section>

      <div class="prepare-grid">
        <section class="prepare-panel control-panel">
          <h3>1. 设定比较条件</h3>
          <label class="field-label" for="prepare-budget">假设预算 <strong>{{ Number(task.budget).toFixed(1) }} 亿元</strong></label>
          <input id="prepare-budget" aria-label="假设预算" type="range" min="0" max="5" step="0.5" :value="task.budget" @input="setBudget(Number($event.target.value))" />
          <div class="scale"><span>0</span><span>5亿元</span></div>
          <label class="field-label" for="prepare-objective">比较目标</label>
          <select id="prepare-objective" :value="task.objective" @change="setObjective($event.target.value)">
            <option v-for="(name, key) in objectiveNames" :key="key" :value="key">{{ name }}</option>
          </select>
          <p class="subtle">按四个固定措施包比较，预算只筛选可行包，未作逐路段最优分配。</p>
          <div class="suggestion">
            <span class="eyebrow">按当前规则的论证候选</span>
            <strong>{{ suggested?.name || '暂无候选' }}</strong>
            <p>{{ comparison.reason }}</p>
            <button v-if="suggested" class="primary-action" @click="setStrategy(suggested.key)">查看此候选的假设效果</button>
          </div>
          <h3>2. 选择一个措施包</h3>
          <button v-for="strategy in comparison.strategies" :key="strategy.key" class="strategy-card" :class="{ active: selected?.key === strategy.key, unavailable: !strategy.affordable }" :aria-pressed="selected?.key === strategy.key" @click="setStrategy(strategy.key)">
            <component :is="icons[strategy.key]" :size="17" />
            <span><b>{{ strategy.name }}</b><small>{{ strategy.roads }} 条路段 · {{ strategy.medicalPoints }} 个医疗点</small></span>
            <span class="strategy-cost">{{ strategy.cost.toFixed(1) }} 亿<small>{{ strategy.affordable ? '预算内' : '超出预算' }}</small></span>
          </button>
        </section>

        <section class="prepare-panel impact-panel">
          <h3>3. 查看取舍 · {{ selected?.name }}</h3>
          <div v-if="selected && !selected.affordable" class="notice">该措施包超出当前假设预算，可查看效果，但不能纳入本次预算内建议。</div>
          <div class="effect-stats" v-if="selected">
            <div><span>假设成本</span><strong>{{ selected.cost.toFixed(1) }}<small>亿元</small></strong></div>
            <div><span>救援变化</span><strong>{{ gainText(selected.gains.rescue) }}</strong></div>
            <div><span>仍低于阈值</span><strong>{{ selected.breachedSystems.join('、') || '无（仅本模型）' }}</strong></div>
          </div>
          <div ref="chartEl" class="effect-chart" aria-label="同一情景措施前后功能率比较" />
          <table v-if="selected" class="effect-table">
            <thead><tr><th>系统</th><th>基线</th><th>措施假设后</th><th>设定阈值</th></tr></thead>
            <tbody><tr v-for="row in selected.rows" :key="row.key"><td>{{ row.name }}</td><td>{{ pct(row.before) }}</td><td :class="{ breached: row.breached }">{{ pct(row.after) }}</td><td>{{ pct(row.threshold) }}</td></tr></tbody>
          </table>
          <p class="subtle">前后两列均为考虑依赖后的功能率；计算方法：{{ comparison.method }}。功能率不是获救概率。</p>
        </section>

        <section class="prepare-panel map-panel">
          <h3>资源位置与模拟受阻路网</h3>
          <div class="prepare-map"><MapContainer :magnitude="currentMag" :layers="layers" :selected-district="task.district" @district-click="setDistrict($event.name)" /></div>
          <p class="subtle">地图用于核查资源位置，未模拟所选措施包的具体施工位置或路网修复效果。区县聚焦不改变全市统计。</p>
          <div class="layer-controls"><label><input v-model="layers.blockedRoads" type="checkbox" /> 模拟阻断</label><label><input v-model="layers.hospitals" type="checkbox" /> 医院位置</label><label><input v-model="layers.roads" type="checkbox" /> OSM路网</label></div>
          <div class="next-note"><Info :size="15" /><span>接下来在下方核查候选支援医院与日常路径，再把建议和待核事项带入摘要。</span></div>
        </section>
      </div>

      <details class="prepare-assumptions" open>
        <summary>这些数值成立需要哪些假设？</summary>
        <p v-for="warning in comparison.warnings" :key="warning" class="notice">{{ warning }}</p>
        <ul><li v-for="assumption in comparison.assumptions" :key="assumption">{{ assumption }}</li></ul>
        <p class="subtle">数据版本 {{ comparison.sourceVersion }} · 情景来源 {{ scenario.source }} · 生成时间 {{ scenario.generatedAt || '未记录' }}</p>
      </details>
    </template>
  </div>
</template>

<style scoped>
.prepare-mode { display:flex; flex-direction:column; gap:14px; color:var(--av-foreground); }
.decision-brief { display:flex; justify-content:space-between; gap:20px; padding:18px 20px; border:1px solid var(--primary-border); background:linear-gradient(110deg,rgba(0,217,255,.07),rgba(17,26,42,.7)); border-radius:8px; }
h2 { font-size:20px; font-weight:650; margin:5px 0 6px; }
h3 { font-size:13px; font-weight:650; margin:0 0 15px; }
p { font-size:12px; line-height:1.8; }
.eyebrow { font-size:10px; letter-spacing:.08em; color:var(--av-primary); }
.method-tag { align-self:flex-start; padding:5px 9px; border:1px solid rgba(255,184,0,.4); border-radius:4px; color:var(--state-warning); font-size:11px; white-space:nowrap; }
.prepare-grid { display:grid; grid-template-columns:minmax(230px,.8fr) minmax(340px,1.35fr) minmax(300px,1.1fr); gap:14px; }
.prepare-panel { background:var(--av-card); border:1px solid var(--av-border); border-radius:8px; padding:16px; min-width:0; }
.field-label { display:flex; justify-content:space-between; font-size:12px; margin-bottom:8px; }
.field-label strong { color:var(--av-primary); }
input[type=range] { width:100%; accent-color:var(--av-primary); }
.scale { display:flex; justify-content:space-between; font-size:10px; color:var(--av-muted-foreground); margin:3px 0 17px; }
select { width:100%; background:#101c2c; border:1px solid var(--av-border); color:var(--av-foreground); border-radius:4px; padding:8px; font:inherit; font-size:12px; }
.subtle { color:var(--av-muted-foreground); font-size:11px; line-height:1.7; margin-top:10px; }
.suggestion { display:flex; flex-direction:column; gap:8px; background:rgba(0,217,255,.045); border-left:2px solid var(--av-primary); padding:12px; margin:16px 0 20px; }
.suggestion strong { font-size:17px; }
.suggestion p { font-size:11px; }
.primary-action { border:1px solid var(--primary-border); border-radius:4px; padding:7px; background:rgba(0,217,255,.12); color:var(--av-primary); cursor:pointer; font-size:11px; }
.strategy-card { width:100%; text-align:left; display:flex; align-items:center; gap:9px; padding:11px 9px; margin-top:8px; border:1px solid var(--av-border); border-radius:5px; background:transparent; color:var(--av-foreground); cursor:pointer; }
.strategy-card.active { background:rgba(0,217,255,.08); border-color:var(--av-primary); }
.strategy-card.unavailable { border-style:dashed; }
.strategy-card b { font-size:12px; }
.strategy-card small { display:block; font-size:10px; font-weight:400; color:var(--av-muted-foreground); margin-top:3px; }
.strategy-cost { margin-left:auto; font-size:12px; text-align:right; white-space:nowrap; }
.notice { color:var(--state-warning); font-size:11px; line-height:1.7; border-left:2px solid var(--state-warning); padding:6px 10px; background:rgba(255,184,0,.04); margin-bottom:10px; }
.effect-stats { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }
.effect-stats div { padding:10px 6px; background:rgba(0,217,255,.035); border:1px solid var(--av-border); border-radius:4px; }
.effect-stats span { display:block; font-size:10px; color:var(--av-muted-foreground); }
.effect-stats strong { display:block; margin-top:5px; font-size:13px; color:var(--av-primary); }
.effect-stats small { font-size:10px; padding-left:2px; }
.effect-chart { height:220px; width:100%; margin-top:15px; }
.effect-table { width:100%; border-collapse:collapse; font-size:11px; text-align:right; }
.effect-table th { color:var(--av-muted-foreground); font-weight:400; }
.effect-table th,.effect-table td { padding:9px 5px; border-bottom:1px solid var(--av-border); }
.effect-table th:first-child,.effect-table td:first-child { text-align:left; }
.breached { color:var(--state-error); }
.prepare-map { height:310px; border:1px solid var(--av-border); border-radius:5px; overflow:hidden; }
.layer-controls { display:flex; flex-wrap:wrap; gap:12px; font-size:11px; margin-top:12px; color:var(--av-muted-foreground); }
.layer-controls input { accent-color:var(--av-primary); }
.next-note { display:flex; gap:7px; align-items:flex-start; margin-top:18px; font-size:11px; line-height:1.8; color:var(--av-primary); }
.next-note svg { flex-shrink:0; margin-top:3px; }
.prepare-assumptions { padding:13px 16px; border:1px solid var(--av-border); border-radius:6px; background:var(--av-card); }
.prepare-assumptions summary { cursor:pointer; font-size:12px; color:var(--av-primary); margin-bottom:10px; }
.prepare-assumptions ul { padding-left:19px; font-size:11px; color:var(--av-muted-foreground); line-height:1.9; }
.prepare-empty { min-height:180px; display:flex; align-items:center; justify-content:center; gap:12px; color:var(--av-muted-foreground); }
.prepare-empty p { max-width:650px; }
@media(max-width:1200px){ .prepare-grid { grid-template-columns:minmax(220px,.8fr) minmax(320px,1.3fr); } .map-panel { grid-column:1 / -1; } .prepare-map { height:280px; } }
@media(max-width:760px){ .prepare-grid { grid-template-columns:1fr; } .decision-brief { flex-direction:column; } .effect-stats { grid-template-columns:1fr; } }
</style>
