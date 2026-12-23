<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useMagnitude } from '../../composables/useMagnitude.js'
import { useDashboardData } from '../../composables/useDashboardData.js'
import {
  Zap, AlertOctagon, AlertTriangle, ShieldCheck,
  Play, Pause, RotateCcw,
  CheckSquare, Square,
  Loader2
} from 'lucide-vue-next'
import MapContainer from '../map/MapContainer.vue'
import { describeScenario } from '../../engine/analysisModel.js'
import { scenarioData } from '../../services/scenarioData.js'
import { createStepPlayback } from '../../engine/stepPlayback.js'
import { buildThresholdResponseOption } from '../../engine/thresholdResponse.js'
import { useEChart } from '../../composables/useEChart.js'

// ==================== DATA ====================
const THRESHOLDS = { medical: 0.30, rescue: 0.40, transport: 0.50, shelter: 0.30 }

// 6震级系统功能率数据（从 JSON 异步加载）
const allMagData = ref([])

// 双档阈值对比数据
const dualThreshold = ref(null)

// 加载双档阈值对比数据
async function loadDualThreshold() {
  if (dualThreshold.value) return
  try {
    const resp = await fetch(import.meta.env.BASE_URL + 'data/dual_threshold_report.json')
    if (resp.ok) {
      dualThreshold.value = await resp.json()
    }
  } catch (e) {
    console.error('Failed to load dual threshold:', e)
  }
}

// 加载全部6震级的系统功能率数据（用于响应曲线和崩溃阈值表）
async function loadAllMagData() {
  if (allMagData.value.length > 0) return
  const summary = await Promise.all(magnitudes.map(async mag => {
    try {
      const json = await scenarioData.load(mag)
      return {
          mag,
          medical: json.charts?.collapse?.medical_ratio ?? 0,
          rescue: json.charts?.collapse?.rescue_ratio ?? 0,
          transport: json.charts?.collapse?.transport_ratio ?? 0,
          shelter: json.charts?.collapse?.shelter_ratio ?? 0,
          resilience: json.charts?.resilience?.resilience_index ?? 0,
          medC: json.charts?.collapse?.medical_collapse ?? false,
          resC: json.charts?.collapse?.rescue_collapse ?? false,
          transC: json.charts?.collapse?.transport_collapse ?? false,
          shelC: json.charts?.collapse?.shelter_collapse ?? false,
          cityC: json.charts?.collapse?.city_collapse ?? false,
      }
    } catch (e) {
      console.error(`Failed to load M${mag}:`, e)
    }
    return null
  }))
  allMagData.value = summary.filter(Boolean)
}

// ==================== STATE ====================
const { magnitudes, currentMag, magIndex, setMagIndex } = useMagnitude()
const { data, loading, error } = useDashboardData()
const scenario = computed(() => describeScenario(data))

const responseChartRef = ref(null)

const isPlaying = ref(false)
const playback = createStepPlayback({
  count: magnitudes.length,
  getIndex: () => magIndex.value,
  setIndex: setMagIndex,
  onPlayingChange: value => { isPlaying.value = value },
})

const isDragging = ref(false)
const scrubberTrackRef = ref(null)

const layers = ref([
  { id: 'intensity', name: '烈度场', active: true },
  { id: 'hospital', name: '医院可达性', active: true },
  { id: 'road', name: '关键路段', active: true }
])

// 映射到 MapContainer 的 layers 格式（02临界模式：区县/路网/阻断路网/医院/断裂带/烈度网格/震中）
const mapLayers = computed(() => ({
  districts: true,
  roads: true,
  blockedRoads: true,
  hospitals: isLayerActive('hospital'),
  rescue: false,
  shelters: false,
  hazards: false,
  fault: true,
  intensity: isLayerActive('intensity'),
  epicenter: true,
}))

// ==================== COMPUTED ====================
// 当前震级数据：优先从已加载 JSON 读取，回退到 allMagData
const currentData = computed(() => {
  const collapse = data.charts?.collapse
  const resilience = data.charts?.resilience
  if (collapse) {
    return {
      mag: currentMag.value,
      medical: collapse.medical_ratio,
      rescue: collapse.rescue_ratio,
      transport: collapse.transport_ratio,
      shelter: collapse.shelter_ratio > 1 ? 1.0 : collapse.shelter_ratio,
      resilience: resilience?.resilience_index ?? 0,
      medC: collapse.medical_collapse,
      resC: collapse.rescue_collapse,
      transC: collapse.transport_collapse,
      shelC: collapse.shelter_collapse,
      cityC: collapse.city_collapse,
    }
  }
  return null
})

// 区县数据：从 JSON 的 district_loss 构建
const districtData = computed(() => {
  const dl = data.charts?.district_loss
  if (!dl) return []
  return dl.map(d => ({
    name: d.district,
    pop: d.population,
    exposed: Math.min(d.population, Math.round(d.exposed)),
    affected: null,
    loss: d.loss.toFixed(2),
    grids: 0,
    intensity: d.intensity
  }))
})

const totalExposed = computed(() => {
  if (data.kpi?.exposed_population != null) return data.kpi.exposed_population
  const total = districtData.value.reduce((sum, d) => sum + d.exposed, 0)
  return Math.min(total, 9885000)
})

const totalLoss = computed(() => {
  if (data.kpi?.economic_loss_yi != null) return data.kpi.economic_loss_yi
  return districtData.value.reduce((sum, d) => sum + parseFloat(d.loss), 0)
})

const totalAffected = computed(() => {
  if (data.kpi?.affected_population != null) return data.kpi.affected_population
  return districtData.value.reduce((sum, d) => sum + d.affected, 0)
})

// KPI Bar 8格
const kpiItems = computed(() => {
  const d = currentData.value
  if (!d) return []
  return [
    { label: '当前震级', value: 'M' + d.mag.toFixed(1), color: 'accent' },
    { label: '医疗功能率', value: (d.medical * 100).toFixed(1) + '%', color: kpiColor(d.medical, d.medC) },
    { label: '救援功能率', value: (d.rescue * 100).toFixed(1) + '%', color: kpiColor(d.rescue, d.resC) },
    { label: '交通功能率', value: (d.transport * 100).toFixed(1) + '%', color: kpiColor(d.transport, d.transC) },
    { label: '避难功能率', value: (d.shelter * 100).toFixed(1) + '%', color: kpiColor(d.shelter, d.shelC) },
    { label: '暴露人口', value: (totalExposed.value / 10000).toFixed(0) + '万', color: 'accent' },
    { label: 'GDP比例折算参考', value: '¥' + totalLoss.value.toFixed(0) + '亿', color: 'accent' },
    { label: '韧性指数', value: d.resilience.toFixed(3), color: resilienceColor(d.resilience) }
  ]
})

// 4系统功能率条
const systemGauges = computed(() => {
  const d = currentData.value
  if (!d) return []
  return [
    { name: '医疗', value: d.medical, threshold: THRESHOLDS.medical, collapsed: d.medC, color: sysColorVar(d.medical, d.medC) },
    { name: '救援', value: d.rescue, threshold: THRESHOLDS.rescue, collapsed: d.resC, color: sysColorVar(d.rescue, d.resC) },
    { name: '交通', value: d.transport, threshold: THRESHOLDS.transport, collapsed: d.transC, color: sysColorVar(d.transport, d.transC) },
    { name: '避难', value: d.shelter, threshold: THRESHOLDS.shelter, collapsed: d.shelC, color: sysColorVar(d.shelter, d.shelC) }
  ]
})

// 崩溃告警列表
const alerts = computed(() => {
  const d = currentData.value
  if (!d) return []
  return [
    { name: '医疗', collapsed: d.medC },
    { name: '救援', collapsed: d.resC },
    { name: '交通', collapsed: d.transC },
    { name: '避难', collapsed: d.shelC },
    { name: '城市整体', collapsed: d.cityC }
  ]
})

// 状态横幅
const statusBanner = computed(() => {
  const d = currentData.value
  const names = systemGauges.value.filter(g => g.collapsed).map(g => g.name)
  return {
    icon: names.length ? AlertTriangle : ShieldCheck,
    color: names.length ? 'var(--state-error)' : 'var(--state-success)',
    bg: names.length ? 'rgba(255,68,68,.12)' : 'rgba(0,255,148,.12)',
    border: names.length ? 'rgba(255,68,68,.3)' : 'rgba(0,255,148,.3)',
    title: d ? `M${d.mag.toFixed(1)} · 独立评估` : '等待情景数据',
    desc: names.length ? `${names.join('、')}低于设定阈值；下一步查看系统依赖的额外影响。` : '独立评估未触及设定阈值；仍需比较连锁影响。'
  }
})

// 滑块stops
const scrubberStops = computed(() => {
  const src = allMagData.value.length > 0 ? allMagData.value : magnitudes.map(() => ({ cityC: false }))
  return src.map((d, i) => ({
    idx: i,
    left: (i * 20) + '%',
    collapsed: d.cityC,
    active: i === magIndex.value
  }))
})

// 区县损失排名
const districtRanking = computed(() => {
  if (districtData.value.length === 0) return []
  const sorted = [...districtData.value].sort((a, b) => parseFloat(b.loss) - parseFloat(a.loss))
  const maxLoss = parseFloat(sorted[0].loss)
  return sorted.filter(d => parseFloat(d.loss) > 0.01).map(d => {
    const loss = parseFloat(d.loss).toFixed(1)
    const pct = ((parseFloat(d.loss) / maxLoss) * 100).toFixed(0)
    const v = parseFloat(d.loss)
    const color = v > 50 ? 'var(--state-error)' : v > 20 ? 'var(--state-warning)' : 'var(--av-primary)'
    return { name: d.name, loss, pct, color }
  })
})

// 双档阈值对比表
const dualThresholdTable = computed(() => {
  if (!dualThreshold.value) return { rows: [], conservativeCritical: null, lenientCritical: null }
  const dt = dualThreshold.value
  const rows = dt.results.map(r => ({
    mag: r.magnitude,
    consCollapse: r.conservative.city_collapse,
    leniCollapse: r.lenient.city_collapse,
    consSystems: [
      { name: '医', collapsed: r.conservative.systems.medical },
      { name: '救', collapsed: r.conservative.systems.rescue },
      { name: '交', collapsed: r.conservative.systems.transport },
      { name: '避', collapsed: r.conservative.systems.shelter },
    ],
    leniSystems: [
      { name: '医', collapsed: r.lenient.systems.medical },
      { name: '救', collapsed: r.lenient.systems.rescue },
      { name: '交', collapsed: r.lenient.systems.transport },
      { name: '避', collapsed: r.lenient.systems.shelter },
    ],
  }))
  return {
    rows,
    conservativeCritical: dt.conservative_critical,
    lenientCritical: dt.lenient_critical,
    conclusion: dt.conclusion,
  }
})

// 韧性指数仪表
const resilienceInfo = computed(() => {
  const r = currentData.value?.resilience
  if (r == null) return { value: '—', label: '暂无数据', colorVar: 'var(--av-muted-foreground)', barWidth: '0%' }
  const colorKey = resilienceColor(r)
  const label = r >= 0.65 ? '高韧性' : r >= 0.5 ? '中等韧性' : r >= 0.4 ? '较低韧性' : '低韧性'
  const colorVar = colorKey === 'green' ? 'var(--state-success)' : colorKey === 'yellow' ? 'var(--state-warning)' : colorKey === 'accent' ? 'var(--av-primary)' : 'var(--state-error)'
  const angle = (r - 0.5) * Math.PI
  const cx = 22, cy = 24, len = 12
  const needleX = cx + Math.sin(angle) * len
  const needleY = cy - Math.cos(angle) * len
  const startAngle = Math.PI
  const endAngle = startAngle + r * Math.PI
  const r2 = 18
  const x1 = cx + r2 * Math.cos(startAngle)
  const y1 = cy + r2 * Math.sin(startAngle)
  const xe = cx + r2 * Math.cos(endAngle)
  const ye = cy + r2 * Math.sin(endAngle)
  return {
    value: r.toFixed(3),
    label,
    colorVar,
    barWidth: (r * 100) + '%',
    needleX: needleX.toFixed(2),
    needleY: needleY.toFixed(2),
    arcPath: 'M' + x1.toFixed(2) + ',' + y1.toFixed(2) + ' A' + r2 + ',' + r2 + ' 0 0,1 ' + xe.toFixed(2) + ',' + ye.toFixed(2)
  }
})

// ==================== HELPER FUNCTIONS ====================
function kpiColor(value, collapsed) {
  if (collapsed) return 'red'
  if (value < 0.5) return 'orange'
  if (value < 0.8) return 'yellow'
  return 'green'
}

function resilienceColor(r) {
  if (r >= 0.65) return 'green'
  if (r >= 0.5) return 'yellow'
  if (r >= 0.4) return 'accent'
  return 'red'
}

function sysColorVar(value, collapsed) {
  if (collapsed) return 'var(--state-error)'
  if (value < 0.5) return 'var(--state-orange)'
  if (value < 0.8) return 'var(--state-warning)'
  return 'var(--state-success)'
}

function isLayerActive(id) {
  const layer = layers.value.find(l => l.id === id)
  return layer ? layer.active : false
}

function toggleLayer(layer) {
  layer.active = !layer.active
}

// ==================== CHART ====================
function getChartOption() {
  return buildThresholdResponseOption(magnitudes, allMagData.value, magIndex.value)
}

useEChart(responseChartRef, getChartOption)

// ==================== SCRUBBER INTERACTION ====================
function onScrubberMouseDown(e) {
  pausePlay()
  isDragging.value = true
  updateScrubberFromX(e.clientX)
}

function onScrubberMouseMove(e) {
  if (isDragging.value) updateScrubberFromX(e.clientX)
}

function onScrubberMouseUp() {
  isDragging.value = false
}

function updateScrubberFromX(clientX) {
  if (!scrubberTrackRef.value) return
  const rect = scrubberTrackRef.value.getBoundingClientRect()
  const pct = (clientX - rect.left) / rect.width
  const idx = Math.max(0, Math.min(5, Math.round(pct * 5)))
  setMagIndex(idx)
}

function onStopClick(idx) {
  pausePlay()
  setMagIndex(idx)
}

// ==================== PLAY / PAUSE / RESET ====================
function togglePlay() {
  if (isPlaying.value) {
    playback.stop(true)
  } else {
    playback.play()
  }
}

function pausePlay(resume = false) {
  playback.stop(resume)
}

function resetPlay() {
  pausePlay()
  setMagIndex(0)
}

// ==================== LIFECYCLE ====================
onMounted(() => {
  loadAllMagData()
  loadDualThreshold()
  document.addEventListener('mousemove', onScrubberMouseMove)
  document.addEventListener('mouseup', onScrubberMouseUp)
})

onUnmounted(() => {
  document.removeEventListener('mousemove', onScrubberMouseMove)
  document.removeEventListener('mouseup', onScrubberMouseUp)
  playback.stop()
})
</script>

<template>
  <div class="mode-root">
  <div v-if="loading && !data.kpi" class="loading-overlay">
    <Loader2 :size="24" class="spin" />
    <span style="margin-left:8px;font-size:12px;color:var(--av-muted-foreground);">加载临界数据...</span>
  </div>
  <div v-else-if="currentData" class="threshold-content">
    <!-- ========== KPI Bar ========== -->
    <div class="kpi-bar">
      <div v-for="(item, i) in kpiItems" :key="i" class="kpi-cell">
        <div class="kpi-label">{{ item.label }}</div>
        <div class="kpi-value" :class="item.color">{{ item.value }}</div>
      </div>
    </div>

    <!-- ========== Three Columns ========== -->
    <div class="three-col">

      <!-- === Left Panel === -->
      <div class="col-panel">
        <div class="panel-item accent">
          <div class="panel-label">这次情景改变了什么</div>
          <div style="font-size:11px;line-height:1.7;">选择震级，比较独立功能率与考虑系统依赖后的功能率。功能率是设施通达等指标构成的模型量，不等于居民获救概率。</div>
        </div>

        <!-- Status Banner -->
        <div class="status-banner" :style="{ borderColor: statusBanner.border }">
          <div class="status-banner-icon" :style="{ background: statusBanner.bg }">
            <component :is="statusBanner.icon" class="w-4 h-4" :style="{ color: statusBanner.color }" />
          </div>
          <div class="status-banner-text">
            <div class="status-banner-title">{{ statusBanner.title }}</div>
            <div class="status-banner-desc">{{ statusBanner.desc }}</div>
          </div>
        </div>

        <!-- Scrubber -->
        <div class="scrubber-box">
          <div class="scrubber-display">
            <div class="scrubber-value">{{ currentMag.toFixed(1) }}</div>
            <div class="scrubber-label">预设震级 · 读取随包计算结果</div>
          </div>
          <div
            class="scrubber-track"
            ref="scrubberTrackRef"
            @mousedown="onScrubberMouseDown"
          >
            <div class="scrubber-line"></div>
            <div class="scrubber-fill" :style="{ width: (magIndex * 20) + '%' }"></div>
            <div
              v-for="stop in scrubberStops"
              :key="stop.idx"
              class="scrubber-stop"
              :class="{ collapsed: stop.collapsed, active: stop.active }"
              :style="{ left: stop.left }"
              @click.stop="onStopClick(stop.idx)"
            ></div>
          </div>
          <div class="scrubber-labels">
            <span v-for="m in magnitudes" :key="m">{{ m.toFixed(1) }}</span>
          </div>
          <div class="scrubber-controls">
            <button type="button" class="scr-btn" :class="{ active: isPlaying }" @click="togglePlay">
              <component :is="isPlaying ? Pause : Play" class="w-3 h-3" />
              {{ isPlaying ? '暂停' : '播放' }}
            </button>
            <button type="button" class="scr-btn" @click="resetPlay">
              <RotateCcw class="w-3 h-3" />
              重置
            </button>
          </div>
        </div>

        <!-- System Gauges -->
        <div class="section-label">独立功能率 · 标线为各系统阈值</div>
        <div v-for="g in systemGauges" :key="g.name" class="sys-row">
          <span class="sys-name" :style="{ color: g.color }">{{ g.name }}</span>
          <div class="sys-bar-wrap">
            <div class="sys-bar-fill" :style="{ width: (g.value * 100).toFixed(1) + '%', background: g.color }"></div>
            <div class="sys-threshold" :style="{ left: (g.threshold * 100) + '%' }" :title="'设定阈值 '+(g.threshold * 100)+'%' "></div>
          </div>
          <span class="sys-val" :style="{ color: g.color }">{{ (g.value * 100).toFixed(1) }}%</span>
        </div>

        <!-- Collapse Alerts -->
        <div class="section-label">独立评估状态（模型阈值）</div>
        <div>
          <div
            v-for="a in alerts"
            :key="a.name"
            class="alert-item"
            :class="a.collapsed ? 'red' : 'green'"
          >
            <span
              class="alert-dot"
              :style="{ background: a.collapsed ? 'var(--state-error)' : 'var(--state-success)' }"
            ></span>
            {{ a.name }}{{ a.collapsed ? '低于设定阈值' : '未低于设定阈值' }}
          </div>
        </div>

        <!-- Layers -->
        <div class="section-label">图层</div>
        <div class="flex flex-col gap-1">
          <div
            v-for="layer in layers"
            :key="layer.id"
            class="flex items-center gap-2 text-xs cursor-pointer"
            style="padding:2px 4px;"
            :style="{ color: layer.active ? 'var(--av-foreground)' : 'var(--av-muted-foreground)' }"
            @click="toggleLayer(layer)"
          >
            <component
              :is="layer.active ? CheckSquare : Square"
              class="w-3.5 h-3.5"
              :style="{ color: layer.active ? 'var(--av-primary)' : '' }"
            />
            <span>{{ layer.name }}</span>
          </div>
        </div>
      </div>

      <!-- === Center: Map + Bottom Panels === -->
      <div class="col-center">
        <div class="map-container">
          <!-- Leaflet Map -->
          <MapContainer
            :magnitude="currentMag"
            :layers="mapLayers"
            class="map-leaflet"
          />

          <!-- Map Toolbar -->
          <div class="map-toolbar">
            <div class="map-info">拖动震级滑块查看烈度场变化 · 悬停区县查看详情</div>
          </div>

          <!-- Legend -->
          <div class="map-legend">
            <div><span style="color:#FF4444;">●</span>医院不可达 <span style="color:#FFB800;">●</span>部分可达 <span style="color:#00FF94;">●</span>可达</div>
            <div><span style="color:#FF4444;">━</span>模拟完全阻断 <span style="color:#FF4444;">┄</span>断裂带</div>
            <div>烈度点：<span style="color:#FF4444;">● ≥VIII</span> <span style="color:#FF3366;">● VII</span> <span style="color:#FFB800;">● VI</span> <span style="color:#00FF94;">● V</span></div>
          </div>


        </div>

        <!-- Bottom Panels -->
        <div class="bottom-panels">
          <!-- Response Curves Chart -->
          <div class="chart-panel">
            <div class="chart-panel-title">
              <span>4系统功能率响应曲线 · 6震级</span>
              <span style="color:var(--av-muted-foreground);font-size:10px;">独立口径 · 医/避30% 救40% 交50%</span>
            </div>
            <div class="chart-body">
              <div ref="responseChartRef" style="width:100%;height:100%;"></div>
            </div>
          </div>

          <!-- Collapse Threshold Table -->
          <div class="chart-panel">
            <div class="chart-panel-title">
              <span>独立评估表 · 6档预设情景</span>
              <span style="color:var(--state-error);font-size:10px;">红色=低于设定阈值</span>
            </div>
            <div class="chart-body" style="overflow-y:auto;">
              <table class="mini-table">
                <tbody>
                <tr>
                  <th>震级</th>
                  <th>医疗</th>
                  <th>救援</th>
                  <th>交通</th>
                  <th>避难</th>
                  <th>城市</th>
                </tr>
                <tr
                  v-for="(d, i) in allMagData"
                  :key="i"
                  :class="{ highlight: i === magIndex }"
                >
                  <td>M{{ d.mag.toFixed(1) }}</td>
                  <td :style="{ color: d.medC ? 'var(--state-error)' : 'var(--state-success)' }">{{ d.medC ? '崩' : '正常' }}</td>
                  <td :style="{ color: d.resC ? 'var(--state-error)' : 'var(--state-success)' }">{{ d.resC ? '崩' : '正常' }}</td>
                  <td :style="{ color: d.transC ? 'var(--state-error)' : 'var(--state-success)' }">{{ d.transC ? '崩' : '正常' }}</td>
                  <td :style="{ color: d.shelC ? 'var(--state-error)' : 'var(--state-success)' }">{{ d.shelC ? '崩' : '正常' }}</td>
                  <td :style="{ color: d.cityC ? 'var(--state-error)' : 'var(--state-success)' }">{{ d.cityC ? '崩' : '正常' }}</td>
                </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <!-- === Right Panel === -->
      <div class="col-panel">
        <!-- District Loss Ranking -->
        <div class="panel-item red">
          <div class="panel-label">GDP比例折算参考排名 · M{{ currentMag.toFixed(1) }}</div>
          <template v-for="d in districtRanking" :key="d.name">
            <div class="data-row">
              <span class="data-row-key">{{ d.name }}</span>
              <span class="data-row-val" :style="{ color: d.color }">¥{{ d.loss }}亿</span>
            </div>
            <div class="bar-mini">
              <div class="bar-mini-fill" :style="{ width: d.pct + '%', background: d.color }"></div>
            </div>
          </template>
        </div>

        <div v-if="scenario.valid" class="panel-item accent">
          <div class="panel-label">考虑依赖后，变化了多少</div>
          <table class="mini-table">
            <thead><tr><th>系统</th><th>独立</th><th>依赖后</th><th>阈值</th></tr></thead>
            <tbody><tr v-for="row in scenario.rows" :key="row.key">
              <td>{{ row.name }}</td><td>{{ (row.base * 100).toFixed(1) }}%</td>
              <td :style="{ color: row.breached ? 'var(--state-error)' : 'var(--state-success)' }">{{ (row.after * 100).toFixed(1) }}%</td>
              <td>{{ (row.threshold * 100).toFixed(0) }}%</td>
            </tr></tbody>
          </table>
          <div style="font-size:10px;color:var(--av-muted-foreground);margin-top:6px;">{{ scenario.method }}。下一步查看依赖关系；数值来自同一随包情景。</div>
        </div>
        <!-- Summary -->
        <div class="panel-item accent">
          <div class="panel-label">震级汇总</div>
          <div class="data-row"><span class="data-row-key">暴露人口</span><span class="data-row-val" style="color:var(--av-primary);">{{ (totalExposed / 10000).toFixed(1) }}万</span></div>
          <div class="data-row"><span class="data-row-key">受灾人口</span><span class="data-row-val">{{ (totalAffected / 10000).toFixed(1) }}万</span></div>
          <div class="data-row"><span class="data-row-key">GDP比例折算参考</span><span class="data-row-val" style="color:var(--state-error);">¥{{ totalLoss.toFixed(0) }}亿</span></div>
          <div style="font-size:10px;color:var(--av-muted-foreground);">此项未以资本存量计算，不作为真实直接经济损失。</div>
          <div class="data-row">
            <span class="data-row-key">独立评估状态</span>
            <span class="tag" :class="currentData.cityC ? 'tag-red' : 'tag-green'">{{ currentData.cityC ? '存在阈值不足' : '未触及阈值' }}</span>
          </div>
        </div>

        <!-- Resilience -->
        <div class="panel-item">
          <div class="panel-label">韧性指数</div>
          <div class="flex items-center gap-2">
            <svg width="44" height="28" viewBox="0 0 44 28">
              <path d="M4,24 A18,18 0 0,1 40,24" fill="none" stroke="#1E3A5F" stroke-width="2.5" />
              <path :d="resilienceInfo.arcPath" fill="none" :stroke="resilienceInfo.colorVar" stroke-width="2.5" stroke-linecap="round" />
              <line :x1="22" y1="24" :x2="resilienceInfo.needleX" :y2="resilienceInfo.needleY" :stroke="resilienceInfo.colorVar" stroke-width="1.5" stroke-linecap="round" />
              <circle cx="22" cy="24" r="2" :fill="resilienceInfo.colorVar" />
            </svg>
            <div>
              <div style="font-size:18px;font-weight:700;font-family:var(--av-font-mono);" :style="{ color: resilienceInfo.colorVar }">{{ resilienceInfo.value }}</div>
              <div style="font-size:9px;color:var(--av-muted-foreground);">{{ resilienceInfo.label }}</div>
            </div>
          </div>
          <div class="bar-mini" style="margin-top:4px;">
            <div class="bar-mini-fill" :style="{ width: resilienceInfo.barWidth, background: resilienceInfo.colorVar }"></div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:8px;color:var(--av-muted-foreground);margin-top:2px;">
            <span>0.0 低</span><span>0.4</span><span>0.6</span><span>1.0 高</span>
          </div>
        </div>

        <!-- Dual Threshold Comparison -->
        <div class="panel-item" v-if="dualThresholdTable.rows.length">
          <div class="panel-label">双档阈值敏感性</div>
          <div style="display:flex;gap:6px;margin-bottom:6px;">
            <div style="flex:1;padding:4px 6px;border:1px solid var(--av-border);border-radius:4px;background:rgba(255,68,68,0.06);">
              <div style="font-size:8px;color:var(--av-muted-foreground);">较低功能阈值</div>
              <div style="font-size:14px;font-weight:700;color:var(--state-error);font-family:var(--av-font-mono);">M{{ dualThresholdTable.conservativeCritical?.toFixed(1) }}</div>
              <div style="font-size:7px;color:var(--av-muted-foreground);">医&lt;.30 救&lt;.40</div>
            </div>
            <div style="flex:1;padding:4px 6px;border:1px solid var(--av-border);border-radius:4px;background:rgba(255,184,0,0.06);">
              <div style="font-size:8px;color:var(--av-muted-foreground);">较高功能阈值</div>
              <div style="font-size:14px;font-weight:700;color:var(--state-warning);font-family:var(--av-font-mono);">M{{ dualThresholdTable.lenientCritical?.toFixed(1) }}</div>
              <div style="font-size:7px;color:var(--av-muted-foreground);">医&lt;.50 救&lt;.50</div>
            </div>
          </div>
          <table class="mini-table dual-thresh-table">
            <tbody>
              <tr>
                <th>M</th>
                <th colspan="2">较低阈值</th>
                <th colspan="2">较高阈值</th>
              </tr>
              <tr v-for="row in dualThresholdTable.rows" :key="row.mag">
                <td>{{ row.mag.toFixed(1) }}</td>
                <td :class="row.consCollapse ? 'cell-red' : 'cell-green'">{{ row.consCollapse ? '崩' : '正' }}</td>
                <td style="font-size:7px;">
                  <span v-for="(s, i) in row.consSystems" :key="i" :style="{ color: s.collapsed ? 'var(--state-error)' : 'var(--av-muted-foreground)' }">{{ s.name }}</span>
                </td>
                <td :class="row.leniCollapse ? 'cell-red' : 'cell-green'">{{ row.leniCollapse ? '崩' : '正' }}</td>
                <td style="font-size:7px;">
                  <span v-for="(s, i) in row.leniSystems" :key="i" :style="{ color: s.collapsed ? 'var(--state-error)' : 'var(--av-muted-foreground)' }">{{ s.name }}</span>
                </td>
              </tr>
            </tbody>
          </table>
          <div style="font-size:8px;color:var(--av-muted-foreground);margin-top:4px;line-height:1.4;">
            这是独立实验快照。较高功能阈值会更早触发不足，不能据此证明结论不依赖阈值；完整适用范围见高级分析。
          </div>
        </div>
      </div>

    </div>
  </div>
  </div>
</template>

<style scoped>
.loading-overlay {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px;
  min-height: 200px;
}
.spin {
  animation: th-spin 1s linear infinite;
}
@keyframes th-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
.dual-thresh-table td.cell-red {
  color: var(--state-error);
  font-weight: 700;
  font-size: 10px;
}
.dual-thresh-table td.cell-green {
  color: var(--state-success);
  font-size: 10px;
}
.dual-thresh-table th {
  font-size: 8px;
  color: var(--av-muted-foreground);
  font-weight: 400;
  padding: 2px 3px;
}
.dual-thresh-table td {
  text-align: center;
  padding: 2px 3px;
}
</style>
