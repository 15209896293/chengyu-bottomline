<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { getAnalysisHealth, searchAmapPois, compareAmapRoutes, explainEvidence, createExplanationGate } from '../../services/analysisApi.js'

const props = defineProps({
  magnitude: { type: Number, default: 6 },
  district: { type: String, default: '' },
  evidence: { type: Object, default: () => ({}) },
})
const emit = defineEmits(['evidence', 'explanation'])
const staticPages = import.meta.env?.VITE_STATIC_PAGES === 'true'
const health = ref(null)
const healthError = ref('')
const keyword = ref('医院')
const busy = ref('')
const message = ref('')
const poiResult = ref(null)
const routeResult = ref(null)
const origin = ref('')
const confirmed = ref(false)
const question = ref('请解释当前情景中最需要关注的保障短板，以及提出建议前还需要核实什么。')
const explanation = ref(null)
let epoch = 0
const explanationGate = createExplanationGate()
const scope = computed(() => props.district || '合肥市')
const candidates = computed(() => (poiResult.value?.pois || []).filter(item => item.location !== origin.value.trim()).slice(0, 3))
const combinedEvidence = computed(() => {
  const sources = []
  if (props.evidence && Object.keys(props.evidence).length) sources.push({ id: 'scenario', label: '当前推演结果与模型假设', data: props.evidence })
  if (poiResult.value) sources.push({ id: 'resources', label: '本次高德候选医院查询', data: poiResult.value })
  if (routeResult.value) sources.push({ id: 'routes', label: '本次高德日常路线比较', data: routeResult.value })
  return sources
})

async function checkHealth() {
  healthError.value = ''
  try { health.value = await getAnalysisHealth() } catch (error) { health.value = null; healthError.value = error.message }
}

function publishEvidence() {
  emit('evidence', { kind: 'amap', magnitude: props.magnitude, district: scope.value, pois: poiResult.value, routes: routeResult.value })
}

function invalidateExplanation() {
  explanationGate.invalidate()
  explanation.value = null
  if (busy.value === 'ai') busy.value = ''
  emit('explanation', null)
}

function clearResults() {
  epoch++
  poiResult.value = null
  routeResult.value = null
  origin.value = ''
  confirmed.value = false
  busy.value = ''
  message.value = ''
  invalidateExplanation()
  publishEvidence()
}

watch([() => props.magnitude, () => props.district], clearResults)
watch(() => props.evidence, invalidateExplanation, { deep: true })
onMounted(() => { if (!staticPages) checkHealth() })

async function search() {
  const request = ++epoch
  busy.value = 'pois'
  message.value = ''
  poiResult.value = null
  routeResult.value = null
  origin.value = ''
  confirmed.value = false
  invalidateExplanation()
  publishEvidence()
  try {
    const result = await searchAmapPois(scope.value, keyword.value)
    if (request !== epoch) return
    poiResult.value = result
    if (!result.pois.length) message.value = '本次查询没有返回可用候选。可调整关键词重试；未返回不代表该区域没有医院。'
    publishEvidence()
  } catch (error) { if (request === epoch) message.value = error.message }
  finally { if (request === epoch) busy.value = '' }
}

function pickOrigin(poi) {
  origin.value = poi.location
  confirmed.value = true
  routeResult.value = null
  invalidateExplanation()
  publishEvidence()
}

function editOrigin() {
  confirmed.value = false
  routeResult.value = null
  invalidateExplanation()
  publishEvidence()
}

async function compare() {
  const request = ++epoch
  busy.value = 'routes'
  message.value = ''
  routeResult.value = null
  invalidateExplanation()
  publishEvidence()
  try {
    const result = await compareAmapRoutes(origin.value.trim(), candidates.value)
    if (request !== epoch) return
    routeResult.value = result
    publishEvidence()
  } catch (error) { if (request === epoch) message.value = error.message }
  finally { if (request === epoch) busy.value = '' }
}

async function explain() {
  const request = ++epoch
  message.value = ''
  invalidateExplanation()
  busy.value = 'ai'
  try {
    const result = await explanationGate.run(() => explainEvidence(question.value, combinedEvidence.value))
    if (request !== epoch || !result) return
    explanation.value = result
    emit('explanation', result)
  } catch (error) { if (request === epoch) message.value = error.message }
  finally { if (request === epoch) busy.value = '' }
}

function readableTime(value) { return value ? new Date(value).toLocaleString('zh-CN') : '暂无' }
</script>

<template>
  <section class="resource-check" aria-labelledby="resource-check-title">
    <div class="resource-heading">
      <div>
        <div class="eyebrow">把准备方向落实到候选资源</div>
        <h3 id="resource-check-title">核查支援资源与日常路线</h3>
        <p>在{{ scope }}查询候选医院，再比较日常驾车条件，形成需要现场核实的清单。</p>
      </div>
      <button v-if="!staticPages" type="button" class="quiet" @click="checkHealth">检查服务连接</button>
    </div>
    <p v-if="staticPages" class="boundary" role="status">当前为 GitHub Pages 静态演示。可继续进行情景与措施比较。高德资源查询和 AI 解释需在本地启动分析服务并配置密钥，运行方法见仓库说明。</p>
    <template v-else>
    <div class="service-state" role="status">
      <template v-if="health">
        <span :class="health.capabilities.amap ? 'available' : 'pending'">高德查询：{{ health.capabilities.amap ? '已配置，待实际查询' : '待配置' }}</span>
        <span :class="health.capabilities.ai ? 'available' : 'pending'">AI解释：{{ health.capabilities.ai ? '已配置，待实际调用' : '待配置' }}</span>
      </template>
      <span v-else class="pending">{{ healthError || '正在检查分析服务…' }}</span>
    </div>

    <form class="query-row" @submit.prevent="search">
      <label>医院关键词<input v-model="keyword" maxlength="40" :disabled="!!busy" placeholder="医院名称或医院" /></label>
      <button type="submit" :disabled="!!busy || !keyword.trim()">{{ busy === 'pois' ? '正在查询…' : '查询高德候选医院' }}</button>
    </form>
    <p class="boundary">查询范围：{{ scope }}；本次最多10个候选，不代表完整名录。医院位置不证明接诊能力或救援资质。</p>

    <div v-if="poiResult" class="resource-results">
      <p class="source">来源：{{ poiResult.source }} · {{ readableTime(poiResult.fetchedAt) }} · 高德 GCJ-02 坐标</p>
      <ul class="poi-list">
        <li v-for="poi in poiResult.pois" :key="poi.id">
          <div><strong>{{ poi.name }}</strong><span>{{ poi.address || '地址待核实' }} · {{ poi.location }}</span></div>
          <button type="button" class="quiet" :disabled="!!busy" @click="pickOrigin(poi)">以此为支援出发点</button>
        </li>
      </ul>
      <div v-if="poiResult.pois.length" class="route-query">
        <label>支援出发点（高德坐标，经度,纬度）<input v-model="origin" :disabled="!!busy" placeholder="可从上方选择，或输入已核实的高德坐标" @input="editOrigin" /></label>
        <label class="confirm"><input v-model="confirmed" type="checkbox" :disabled="!!busy" />已确认起点使用高德 GCJ-02 坐标</label>
        <button type="button" :disabled="!!busy || !confirmed || !origin.trim() || !candidates.length" @click="compare">{{ busy === 'routes' ? '正在比较…' : `比较其余${candidates.length}个候选的日常路线` }}</button>
      </div>
    </div>

    <div v-if="routeResult" class="route-results">
      <h4>按本次日常驾车预计时间排序</h4>
      <ol><li v-for="route in routeResult.routes" :key="route.id"><strong>{{ route.name }}</strong><span>{{ route.summary }}</span></li></ol>
      <p v-if="routeResult.routes.some(route => route.available)" class="comparison-result">本次可用路线中，{{ routeResult.routes.find(route => route.available)?.name }}的预计驾车时间最短，可列为进一步核实的候选。</p>
      <p class="source">{{ routeResult.source }} · {{ readableTime(routeResult.fetchedAt) }}</p>
      <p class="boundary">{{ routeResult.limitation }}</p>
    </div>

    <form class="ai-query" @submit.prevent="explain">
      <label>依据本次结果解释建议<textarea v-model="question" rows="2" maxlength="500" :disabled="!!busy" /></label>
      <button type="submit" :disabled="!!busy || !question.trim() || !combinedEvidence.length">{{ busy === 'ai' ? '正在依据证据解释…' : '生成有依据的 AI 解释' }}</button>
      <p class="boundary">只发送当前分析摘要与本次查询结果。未配置服务时会明确提示，不生成模拟回答。</p>
    </form>
    <p v-if="message" class="request-message" role="alert">{{ message }}</p>
    <div v-if="explanation" class="explanation">
      <p>{{ explanation.answer }}</p>
      <p class="source">引用：{{ explanation.evidenceIds.join('、') }} · {{ readableTime(explanation.generatedAt) }}</p>
      <p class="boundary">{{ explanation.limitation }}</p>
    </div>
    </template>
  </section>
</template>

<style scoped>
.resource-check { padding:18px; border:1px solid var(--av-border); background:linear-gradient(135deg,rgba(0,217,255,.045),var(--bg2)); border-radius:6px; color:var(--av-foreground); }
.resource-heading { display:flex; justify-content:space-between; align-items:flex-start; gap:16px; }
.eyebrow { color:var(--primary); font-size:11px; letter-spacing:.1em; margin-bottom:4px; }
h3 { font-size:17px; margin:0 0 6px; } h4 { font-size:13px; margin:0 0 8px; }
.resource-heading p,.boundary,.source { color:#8fa0b8; font-size:12px; line-height:1.7; margin:6px 0; }
.service-state { display:flex; flex-wrap:wrap; gap:8px 18px; margin:12px 0; font-size:12px; }
.available { color:var(--success); } .pending { color:var(--warning); }
.query-row { display:flex; align-items:flex-end; gap:10px; margin-top:12px; }
label { display:flex; flex-direction:column; gap:6px; font-size:12px; flex:1; }
input:not([type=checkbox]),textarea { width:100%; box-sizing:border-box; padding:9px 10px; border:1px solid var(--av-border); background:var(--bg); color:var(--av-foreground); border-radius:3px; font:inherit; }
input:focus,textarea:focus { outline:1px solid var(--primary); }
button { border:1px solid var(--primary-border); color:var(--primary); background:var(--primary-dim); border-radius:3px; padding:9px 12px; font:inherit; font-size:12px; cursor:pointer; }
button:disabled { opacity:.45; cursor:not-allowed; } button.quiet { background:transparent; border-color:var(--av-border); white-space:nowrap; }
.poi-list { list-style:none; padding:0; margin:12px 0; max-height:240px; overflow-y:auto; }
.poi-list li { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:10px 0; border-bottom:1px solid var(--av-border); }
.poi-list strong { display:block; font-size:13px; } .poi-list span { color:#8fa0b8; display:block; font-size:11px; margin-top:3px; }
.route-query { display:grid; gap:10px; padding:12px; background:rgba(0,217,255,.03); border:1px solid var(--av-border); }
.confirm { flex-direction:row; align-items:center; gap:8px; color:#afbad0; }
.route-results { margin-top:14px; padding:14px; border:1px solid var(--av-border); }
.route-results ol { padding-left:20px; margin:8px 0; } .route-results li { padding:5px 0; font-size:12px; }
.route-results li span { margin-left:12px; color:var(--primary); } .comparison-result { font-size:12px; color:var(--success); margin:10px 0; }
.ai-query { border-top:1px solid var(--av-border); padding-top:14px; margin-top:16px; display:grid; gap:8px; }
.ai-query button { justify-self:start; } .request-message { color:var(--warning); padding:10px; background:rgba(255,184,0,.06); border:1px solid rgba(255,184,0,.25); font-size:12px; line-height:1.7; }
.explanation { border-left:3px solid var(--primary); background:rgba(0,217,255,.04); margin-top:12px; padding:12px; }
.explanation>p:first-child { white-space:pre-wrap; font-size:13px; line-height:1.8; }
@media(max-width:720px) { .resource-heading,.query-row { flex-direction:column; align-items:stretch; } .poi-list li { align-items:flex-start; flex-direction:column; } }
</style>
