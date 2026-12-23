<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import echarts from '../../engine/echartsSetup.js'
import {
  ShieldCheck,
  CheckSquare,
  Square,
  ZoomIn,
  ZoomOut,
  Home,
  MousePointerClick,
  Ruler,
  Maximize,
  Loader2
} from 'lucide-vue-next'
import { useDashboardData } from '../../composables/useDashboardData.js'
import { useMagnitude } from '../../composables/useMagnitude.js'
import MapContainer from '../map/MapContainer.vue'
import { useAnalysisTask } from '../../composables/useAnalysisTask.js'
import { describeScenario } from '../../engine/analysisModel.js'

const { data, loading, error } = useDashboardData()
const { currentMag } = useMagnitude()
const { task, setDistrict } = useAnalysisTask()

/* ============================================================
   KPI Bar 数据 (来自 JSON)
   ============================================================ */
const kpiItems = computed(() => {
  const k = data.kpi
  if (!k) return []
  return [
    { label: '医疗相关POI', value: `${k.total_hospitals}条`, color: 'accent' },
    { label: '总人口', value: `${(k.total_population / 10000).toFixed(1)}万`, color: 'accent' },
    { label: 'GDP总量', value: `¥${k.total_gdp_yi.toFixed(0)}亿`, color: 'accent' },
    { label: '本页情景参考', value: `M${currentMag.value.toFixed(1)}`, color: 'accent' }
  ]
})

/* ============================================================
   区县数据 (合并 district_loss + spatial_mismatch)
   ============================================================ */
const districts = computed(() => {
  const dl = data.charts?.district_loss
  const sm = data.charts?.spatial_mismatch
  if (!dl || !sm) return []

  // 用 spatial_mismatch 建立 GDP 查找表
  const gdpMap = {}
  for (const s of sm) {
    gdpMap[s.district] = s.gdp
  }

  return dl.map(d => {
    const gdp = gdpMap[d.district] || 0
    const popW = d.population / 10000
    // 依据人口密度判定密度等级
    let density = '低', densityPct = 10
    if (popW > 90) { density = '高'; densityPct = 100 }
    else if (popW > 75) { density = '中高'; densityPct = 65 }
    else if (popW > 60) { density = '中'; densityPct = 45 }

    return {
      name: d.district,
      pop: popW,
      gdp: gdp,
      grids: null, // 未提供分区数量
      hospitals: null,
      loss: d.loss,
      intensity: d.intensity,
      exposed: d.exposed,
      density,
      densityPct
    }
  })
})

function getDensityColor(level) {
  switch (level) {
    case '高':   return 'var(--state-error)'
    case '中高': return 'var(--state-orange)'
    case '中':   return 'var(--state-warning)'
    default:     return 'var(--state-success)'
  }
}

/* ============================================================
   区域参考对比（随包情景、区县降尺度人口：老城 vs 新城）
   ============================================================ */
const spatialMismatch = computed(() => {
  const ds = districts.value
  if (!ds.length) return null
  const oldCity = ds.filter(d => ['庐阳区', '瑶海区'].includes(d.name))
  const newCity = ds.filter(d => ['蜀山区', '包河区'].includes(d.name))
  const sum = arr => arr.reduce((s, d) => s + (d.pop || 0), 0)
  const sumGdp = arr => arr.reduce((s, d) => s + (d.gdp || 0), 0)
  const sumLoss = arr => arr.reduce((s, d) => s + (d.loss || 0), 0)
  const sumExp = arr => arr.reduce((s, d) => s + (d.exposed || 0), 0)
  const oldPop = sum(oldCity), newPop = sum(newCity)
  return {
    old: { name: '老城（庐阳+瑶海）', pop: oldPop, gdp: sumGdp(oldCity), loss: sumLoss(oldCity), exposed: sumExp(oldCity) },
    new: { name: '新城（蜀山+包河）', pop: newPop, gdp: sumGdp(newCity), loss: sumLoss(newCity), exposed: sumExp(newCity) },
    // 每万人模型暴露量，人口单位为万；不代表真实灾情观测。
    oldRiskPer10k: oldPop > 0 ? sumExp(oldCity) / oldPop : 0,
    newRiskPer10k: newPop > 0 ? sumExp(newCity) / newPop : 0,
  }
})

const regionComparison = computed(() => {
  const mismatch = spatialMismatch.value
  if (!mismatch) return []
  const maxPopulation = Math.max(mismatch.old.pop, mismatch.new.pop)
  return [
    { ...mismatch.old, shortName: '老城', detail: '庐阳 · 瑶海', color: '#FF607F' },
    { ...mismatch.new, shortName: '新城', detail: '蜀山 · 包河', color: '#00D9FF' },
  ].map(region => ({
    ...region,
    populationWidth: maxPopulation > 0 ? region.pop / maxPopulation * 100 : 0,
    exposurePct: region.pop > 0 ? Math.min(100, region.exposed / (region.pop * 10000) * 100) : null,
  }))
})
const systemOutlook = computed(() => {
  const scenario = describeScenario(data)
  return scenario.valid ? scenario.rows : []
})
const regionalComparisonText = computed(() => {
  const mismatch = spatialMismatch.value
  if (!mismatch) return '暂无可比较的数据'
  const delta = mismatch.oldRiskPer10k - mismatch.newRiskPer10k
  return Math.abs(delta) < 0.05 ? '两组每万人暴露量相近' : `老城每万人暴露量${delta > 0 ? '高于' : '低于'}新城`
})

/* ============================================================
   设施分布数据 (来自 accessibility_distribution)
   ============================================================ */
const facilities = computed(() => {
  const ad = data.charts?.accessibility_distribution
  if (!ad) return []
  const result = []
  // 医疗机构
  const h = ad.hospitals
  if (h) {
    const total = (h['正常可达'] || 0) + (h['可达但受限'] || 0) + (h['不可达'] || 0)
    result.push({ label: '医疗相关POI', value: `${total}条`, pct: 100, color: 'var(--state-success)' })
  }
  // 其他设施
  if (ad.facilities) {
    for (const [name, dist] of Object.entries(ad.facilities)) {
      const total = (dist['正常可达'] || 0) + (dist['可达但受限'] || 0) + (dist['不可达'] || 0)
      const okPct = total > 0 ? Math.round((dist['正常可达'] || 0) / total * 100) : 0
      let color = 'var(--state-success)'
      if (okPct < 30) color = 'var(--state-error)'
      else if (okPct < 60) color = 'var(--state-orange)'
      const label = { '消防站': '救援相关POI', '避难所': '候选避难场所', '危险源': '风险相关POI' }[name] || name
      result.push({ label, value: `${total}条`, pct: okPct, color })
    }
  }
  return result
})

/* ============================================================
   图层切换状态
   ============================================================ */
const layers = reactive({
  density: true,
  hospital: true,
  road: false,
  fault: true,
  nightlight: false
})

const mapLayers = computed(() => ({
  districts: true,
  roads: layers.road,
  blockedRoads: false,
  hospitals: layers.hospital,
  rescue: false,
  shelters: false,
  hazards: false,
  fault: layers.fault,
  intensity: false,
  epicenter: false,
}))

const layerItems = [
  { key: 'hospital',  label: '医院分布' },
  { key: 'road',      label: 'OSM路网' },
  { key: 'fault',    label: '断裂带' }
]

function toggleLayer(key) {
  layers[key] = !layers[key]
}

/* ============================================================
   区县选中状态 & 地图高亮
   ============================================================ */
const selectedDistrict = computed(() => task.district)

function selectDistrict(name) {
  setDistrict(selectedDistrict.value === name ? '' : name)
}

/* ============================================================
   SVG 地图数据
   ============================================================ */
// 9 区县多边形路径 (坐标来自模板)
const districtPaths = [
  { name: '长丰县', d: 'M150,20 Q220,15 290,25 Q310,50 295,75 Q230,80 170,70 Q140,50 150,20Z', fill: 'rgba(0, 255, 148,0.06)', stroke: '#1E3A5F', textX: 220, textY: 48, textColor: '#5A6B82' },
  { name: '肥东县', d: 'M295,75 Q360,70 410,90 Q420,130 400,170 Q350,175 300,160 Q285,120 295,75Z', fill: 'rgba(0, 255, 148,0.05)', stroke: '#1E3A5F', textX: 350, textY: 120, textColor: '#5A6B82' },
  { name: '巢湖市', d: 'M380,180 Q440,175 465,210 Q470,250 440,265 Q390,260 370,230 Q365,200 380,180Z', fill: 'rgba(0, 255, 148,0.04)', stroke: '#1E3A5F', textX: 415, textY: 225, textColor: '#5A6B82' },
  { name: '庐江县', d: 'M230,230 Q290,225 340,245 Q345,270 310,275 Q250,272 215,260 Q210,240 230,230Z', fill: 'rgba(0, 255, 148,0.03)', stroke: '#1E3A5F', textX: 275, textY: 258, textColor: '#5A6B82' },
  { name: '肥西县', d: 'M80,150 Q140,145 175,165 Q180,210 150,240 Q100,245 65,220 Q55,180 80,150Z', fill: 'rgba(0, 255, 148,0.06)', stroke: '#1E3A5F', textX: 115, textY: 200, textColor: '#5A6B82' },
  { name: '蜀山区', d: 'M110,80 Q160,75 175,100 Q180,130 160,150 Q120,155 95,135 Q85,105 110,80Z', fill: 'rgba(255, 184, 0,0.10)', stroke: '#1E3A5F', textX: 132, textY: 115, textColor: '#5A6B82' },
  { name: '庐阳区', d: 'M170,70 Q220,65 240,85 Q245,110 225,130 Q190,135 170,115 Q160,90 170,70Z', fill: 'rgba(255, 68, 68,0.18)', stroke: '#FF4444', textX: 200, textY: 100, textColor: '#FF4444', bold: true },
  { name: '瑶海区', d: 'M240,85 Q285,80 300,100 Q305,125 285,145 Q250,150 235,125 Q230,100 240,85Z', fill: 'rgba(255, 68, 68,0.16)', stroke: '#FF4444', textX: 265, textY: 112, textColor: '#FF4444', bold: true },
  { name: '包河区', d: 'M175,130 Q230,125 260,145 Q270,175 245,195 Q200,200 170,180 Q155,155 175,130Z', fill: 'rgba(255, 51, 102,0.13)', stroke: '#1E3A5F', textX: 210, textY: 162, textColor: '#5A6B82' }
]

// 道路网络 (主干道 stroke=#3A5278)
const majorRoads = [
  [65, 48, 295, 48, 0.7], [95, 100, 300, 100, 0.7], [65, 140, 410, 140, 0.7],
  [65, 200, 465, 200, 0.6], [215, 255, 340, 255, 0.6],
  [130, 25, 130, 240, 0.7], [210, 25, 210, 200, 0.7], [265, 25, 265, 160, 0.7],
  [350, 75, 350, 265, 0.6], [95, 80, 95, 220, 0.5]
]

// 次干道 (stroke=#2E4468)
const secondaryRoads = [
  [175, 70, 175, 240, 0.4], [240, 85, 240, 195, 0.4], [295, 75, 295, 175, 0.4],
  [160, 80, 160, 150, 0.4], [115, 150, 175, 165, 0.4], [150, 240, 310, 245, 0.4],
  [200, 130, 200, 200, 0.4], [245, 100, 245, 195, 0.4], [115, 200, 150, 240, 0.4],
  [380, 180, 410, 170, 0.4], [340, 245, 370, 230, 0.4]
]

// 关键瓶颈路段 (stroke=#FF3366)
const keyRoads = [
  [175, 95, 210, 100, 1.3, 0.8],
  [225, 115, 245, 125, 1.3, 0.8],
  [200, 140, 230, 175, 1.3, 0.7],
  [265, 125, 285, 130, 1.3, 0.8],
  [155, 140, 175, 160, 1.3, 0.7],
  [340, 140, 370, 145, 1.3, 0.6]
]

// 医院 POI 坐标
const hospitalPois = [
  [190, 90], [198, 95], [195, 105], [205, 92], [210, 100],
  [215, 108], [200, 115], [220, 105], [225, 115], [185, 105],
  [190, 118], [215, 120], [250, 100], [260, 108], [268, 115],
  [255, 120], [270, 125], [245, 115], [275, 105], [282, 115],
  [120, 100], [130, 105], [125, 115], [115, 120], [140, 110],
  [135, 125], [195, 150], [210, 155], [220, 165], [200, 170],
  [230, 175], [320, 100], [350, 110], [340, 130], [370, 120],
  [380, 145], [240, 45], [260, 55], [100, 170], [120, 190], [90, 200]
]

/* ============================================================
   地图 Tooltip
   ============================================================ */
const mapContainerRef = ref(null)
const tooltip = reactive({ show: false, x: 0, y: 0, district: null })

function showDistrictTooltip(event, name) {
  const d = districts.value.find(x => x.name === name)
  if (!d) return
  const rect = mapContainerRef.value.getBoundingClientRect()
  tooltip.x = event.clientX - rect.left + 15
  tooltip.y = event.clientY - rect.top + 15
  tooltip.district = d
  tooltip.show = true
}

function moveDistrictTooltip(event) {
  if (!tooltip.show) return
  const rect = mapContainerRef.value.getBoundingClientRect()
  tooltip.x = event.clientX - rect.left + 15
  tooltip.y = event.clientY - rect.top + 15
}

function hideDistrictTooltip() {
  tooltip.show = false
}

/* ============================================================
   底线债务指数仪表 (SVG arc + needle)
   ============================================================ */
const debtValue = computed(() => data.charts?.resilience?.resilience_index ?? null)
// 债务等级文案：与 debtValue 数值区间保持一致（高韧性→轻度债务，避免同屏数值与文案冲突）
const debtLevel = computed(() => {
  const v = debtValue.value
  if (v >= 0.65) return { text: '模型指数较高', color: 'var(--state-success)' }
  if (v >= 0.5) return { text: '模型指数中等', color: 'var(--state-warning)' }
  return { text: '模型指数较低', color: 'var(--state-error)' }
})
const debtGauge = computed(() => {
  const cx = 24, cy = 26, len = 14, r2 = 20
  const angle = (debtValue.value - 0.5) * Math.PI
  const needleX = cx + Math.sin(angle) * len
  const needleY = cy - Math.cos(angle) * len

  const startAngle = Math.PI
  const endAngle = startAngle + debtValue.value * Math.PI
  const x1 = cx + r2 * Math.cos(startAngle)
  const y1 = cy + r2 * Math.sin(startAngle)
  const xe = cx + r2 * Math.cos(endAngle)
  const ye = cy + r2 * Math.sin(endAngle)
  const arcPath = `M${x1},${y1} A${r2},${r2} 0 0,1 ${xe},${ye}`

  return { needleX, needleY, arcPath, cx, cy }
})

/* ============================================================
   老城风险 - 瓶颈路段表
   ============================================================ */
const bottleneckRoads = [
  { id: '#25821', length: '315m', status: '老', color: 'var(--state-error)' },
  { id: '#25675', length: '370m', status: '老', color: 'var(--state-error)' },
  { id: '#33397', length: '315m', status: '老', color: 'var(--state-error)' },
  { id: '#37114', length: '2.4km', status: '断', color: 'var(--state-orange)' },
  { id: '#53086', length: '1.9km', status: '断', color: 'var(--state-orange)' }
]

/* ============================================================
   ECharts 图表
   ============================================================ */
const barChartRef = ref(null)
const radarChartRef = ref(null)
let barChart = null
let radarChart = null

function createBarOption() {
  return {
    grid: { left: 50, right: 45, top: 28, bottom: 22 },
    legend: {
      data: ['人口(万)', 'GDP(亿)'],
      textStyle: { color: '#5A6B82', fontSize: 9 },
      itemWidth: 10, itemHeight: 4,
      top: 0, right: 0
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#0B1018',
      borderColor: '#1B2640',
      borderWidth: 1,
      textStyle: { color: '#DCE6F0', fontSize: 10 },
      axisPointer: { type: 'shadow' }
    },
    xAxis: [
      {
        type: 'value',
        name: '万',
        nameTextStyle: { color: '#00D9FF', fontSize: 8 },
        position: 'bottom',
        axisLabel: { color: '#5A6B82', fontSize: 8 },
        splitLine: { lineStyle: { color: '#1E3A5F' } },
        axisLine: { lineStyle: { color: '#1E3A5F' } }
      },
      {
        type: 'value',
        name: '亿',
        nameTextStyle: { color: '#5A6B82', fontSize: 8 },
        position: 'top',
        axisLabel: { color: '#5A6B82', fontSize: 8 },
        splitLine: { show: false },
        axisLine: { lineStyle: { color: '#1E3A5F' } }
      }
    ],
    yAxis: {
      type: 'category',
      data: districts.value.map(d => d.name),
      axisLabel: { color: '#5A6B82', fontSize: 9 },
      axisLine: { lineStyle: { color: '#1E3A5F' } },
      axisTick: { show: false }
    },
    series: [
      {
        name: '人口(万)',
        type: 'bar',
        data: districts.value.map(d => d.pop),
        itemStyle: { color: 'rgba(0, 217, 255,0.6)', borderColor: '#00D9FF', borderWidth: 1, borderRadius: 2 },
        barWidth: 5
      },
      {
        name: 'GDP(亿)',
        type: 'bar',
        xAxisIndex: 1,
        data: districts.value.map(d => d.gdp),
        itemStyle: { color: 'rgba(90,107,130,0.5)', borderColor: '#5A6B82', borderWidth: 1, borderRadius: 2 },
        barWidth: 5
      }
    ]
  }
}

// 柱状图：初始化后每次数据变化通过 setBarChart() 刷新（首次 init 时也调用）
function initBarChart() {
  if (!barChartRef.value) return
  if (barChartRef.value.clientWidth === 0 || barChartRef.value.clientHeight === 0) {
    requestAnimationFrame(() => initBarChart())
    return
  }
  if (!barChart) barChart = echarts.init(barChartRef.value)
  setBarChart()
}
function setBarChart() {
  if (!barChart) return
  barChart.setOption(createBarOption())
}

// 4系统基线功能率：从 JSON 的 charts.collapse 读取（shelter 为容量比可能>1，clamp 到1）
const radarCoverage = computed(() => {
  const col = data.charts?.collapse
  if (!col) return [0, 0, 0, 0]
  const clamp = v => (v == null ? 0 : Math.min(Math.max(v, 0), 1))
  return [clamp(col.medical_ratio), clamp(col.rescue_ratio), clamp(col.transport_ratio), clamp(col.shelter_ratio)]
})

// 雷达综合覆盖率（4项均值，用于雷达图标题，动态化替代硬编码 0.705）
const radarAvg = computed(() => {
  const v = radarCoverage.value
  const sum = v[0] + v[1] + v[2] + v[3]
  return (sum / 4).toFixed(3)
})

function createRadarOption() {
  return {
    tooltip: {
      backgroundColor: '#0B1018',
      borderColor: '#1B2640',
      borderWidth: 1,
      textStyle: { color: '#DCE6F0', fontSize: 10 },
      formatter: (params) => {
        const labels = ['医疗', '救援', '交通', '避难']
        return labels.map((l, i) => `${l}: ${(params.value[i] * 100).toFixed(0)}%`).join('<br/>')
      }
    },
    radar: {
      indicator: [
        { name: '医疗', max: 1 },
        { name: '救援', max: 1 },
        { name: '交通', max: 1 },
        { name: '避难', max: 1 }
      ],
      center: ['50%', '55%'],
      radius: '60%',
      splitNumber: 5,
      axisName: { color: '#5A6B82', fontSize: 11, fontWeight: 600 },
      splitLine: { lineStyle: { color: '#1E3A5F' } },
      splitArea: { show: false },
      axisLine: { lineStyle: { color: '#1E3A5F' } }
    },
    series: [{
      type: 'radar',
      data: [{
        value: radarCoverage.value,
        name: '基线覆盖率',
        areaStyle: { color: 'rgba(0, 217, 255,0.15)' },
        lineStyle: { color: '#00D9FF', width: 2 },
        symbol: 'circle',
        symbolSize: 6,
        itemStyle: { color: '#00D9FF' }
      }]
    }]
  }
}

function initRadarChart() {
  if (!radarChartRef.value) return
  if (radarChartRef.value.clientWidth === 0 || radarChartRef.value.clientHeight === 0) {
    requestAnimationFrame(() => initRadarChart())
    return
  }
  if (!radarChart) radarChart = echarts.init(radarChartRef.value)
  setRadarChart()
}
function setRadarChart() {
  if (!radarChart) return
  radarChart.setOption(createRadarOption())
}

function handleResize() {
  barChart?.resize()
  radarChart?.resize()
}

/* ============================================================
   生命周期
   ============================================================ */
// 数据变化时刷新图表（首次初始化，之后每次震级切换/数据更新都重新 setOption）
watch(() => [data.kpi, data.charts], async () => {
  if (!data.kpi) return
  await nextTick()
  if (barChartRef.value) initBarChart()
  if (radarChartRef.value) initRadarChart()
  // 已 init 的实例也会被 initBarChart/initRadarChart 内的 setBarChart/setRadarChart 刷新
}, { immediate: true })

onMounted(() => {
  window.addEventListener('resize', handleResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
  barChart?.dispose()
  radarChart?.dispose()
})
</script>

<template>
  <div class="mode-root">
  <!-- ========== Loading ========== -->
  <div v-if="loading && !data.kpi" class="loading-overlay">
    <Loader2 :size="24" class="spin" />
    <span style="margin-left:8px;font-size:12px;color:var(--av-muted-foreground);">加载格局数据...</span>
  </div>

  <template v-else>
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
      <!-- Status Banner -->
      <div class="status-banner" style="border-color:rgba(0, 255, 148,0.3);">
        <div class="status-banner-icon" style="background:rgba(0, 255, 148,0.15);">
          <ShieldCheck class="w-4 h-4" style="color:var(--state-success);" />
        </div>
        <div class="status-banner-text">
          <div class="status-banner-title">资源与分析范围</div>
          <div class="status-banner-desc">区县选择用于聚焦地图；下方功能与暴露指标来自当前 M{{ currentMag.toFixed(1) }} 情景，仍为全市口径。</div>
        </div>
      </div>

      <!-- 9 Districts List -->
      <div class="section-label">选择关注区县 · 人口规模</div>
      <div>
        <div
          v-for="d in districts"
          :key="d.name"
          class="dist-row"
          :class="{ highlight: selectedDistrict === d.name }"
          @click="selectDistrict(d.name)"
        >
          <div class="data-row">
            <span class="dist-name">{{ d.name }}</span>
            <span class="data-row-val" style="color:var(--av-primary);">{{ d.pop }}万</span>
          </div>
          <div style="font-size:9px;color:var(--av-muted-foreground);">
            GDP参考 ¥{{ d.gdp }}亿 · 分区医院数待核实
          </div>
          <div class="bar-mini">
            <div class="bar-mini-fill" :style="{ width: d.densityPct + '%', background: getDensityColor(d.density) }"></div>
          </div>
        </div>
      </div>

      <!-- Facility Distribution -->
      <div class="section-label">设施分布</div>
      <div v-for="(f, i) in facilities" :key="i" class="facility-row">
        <span class="facility-label">{{ f.label }}</span>
        <div class="facility-bar-wrap">
          <div class="facility-bar-fill" :style="{ width: f.pct + '%', background: f.color }"></div>
        </div>
        <span class="facility-val" :style="{ color: f.color }">{{ f.value }}</span>
      </div>

      <!-- Layers -->
      <div class="section-label">图层</div>
      <div class="flex flex-col gap-1">
        <div
          v-for="layer in layerItems"
          :key="layer.key"
          class="flex items-center gap-2 text-xs cursor-pointer"
          style="padding:2px 4px;"
          :style="{ color: layers[layer.key] ? 'var(--av-foreground)' : 'var(--av-muted-foreground)' }"
          @click="toggleLayer(layer.key)"
        >
          <CheckSquare v-if="layers[layer.key]" class="w-3.5 h-3.5" style="color:var(--av-primary);" />
          <Square v-else class="w-3.5 h-3.5" />
          <span>{{ layer.label }}</span>
        </div>
      </div>
    </div>

    <!-- === Center: Map + Charts === -->
    <div class="col-center">
      <!-- SVG Map -->
      <div ref="mapContainerRef" class="map-container">
        <MapContainer
          :magnitude="currentMag"
          :layers="mapLayers"
          :selected-district="selectedDistrict"
          @district-click="selectDistrict($event.name)"
          class="map-leaflet"
        />

        <!-- Map Toolbar -->
        <div class="map-toolbar">
          <div class="map-info">点击区县聚焦地图 · 医院颜色为当前情景的设施通达状态 · 坐标对齐待核查</div>
        </div>

        <!-- Legend -->
        <div class="map-legend">
          <div style="display:flex;align-items:center;gap:4px;">
            <span style="color:var(--av-muted-foreground);">医院设施通达性（模拟）</span>
            <span style="color:#00FF94;">● 正常</span>
            <span style="color:#FFB800;">● 受限</span>
            <span style="color:#FF4444;">● 不可达</span>
          </div>
          <div>
            <span style="color:#00D9FF;">●</span>医疗POI（位置记录）
          </div>
          <div>
            <span style="color:#3A5278;">─</span>路网(58K)
            <span style="color:#5A6B82;">┄</span>郯庐断裂带
          </div>
        </div>

        <!-- District Tooltip -->
        <div
          v-show="tooltip.show"
          class="district-tooltip"
          :style="{ left: tooltip.x + 'px', top: tooltip.y + 'px' }"
        >
          <div v-if="tooltip.district" style="color:var(--av-primary);font-weight:600;margin-bottom:4px;">
            {{ tooltip.district.name }} · 人口规模{{ tooltip.district.density }}
          </div>
          <div v-if="tooltip.district" style="border-top:1px solid var(--av-border);margin-bottom:4px;"></div>
          <template v-if="tooltip.district">
            <div style="display:flex;justify-content:space-between;color:var(--av-muted-foreground);">
              <span>总人口</span>
              <span style="color:var(--av-foreground);font-family:var(--av-font-mono);">{{ tooltip.district.pop }}万</span>
            </div>
            <div style="display:flex;justify-content:space-between;color:var(--av-muted-foreground);">
              <span>GDP</span>
              <span style="color:var(--av-foreground);font-family:var(--av-font-mono);">¥{{ tooltip.district.gdp }}亿</span>
            </div>
            <div style="display:flex;justify-content:space-between;color:var(--av-muted-foreground);">
              <span>空间网格</span>
              <span style="color:var(--av-foreground);">暂无分区统计</span>
            </div>
            <div style="display:flex;justify-content:space-between;color:var(--av-muted-foreground);">
              <span>医院数</span>
              <span style="color:var(--av-muted-foreground);">待核实</span>
            </div>
          </template>
        </div>
      </div>

      <!-- Bottom Panels -->
      <div class="bottom-panels">
        <!-- Bar Chart -->
        <div class="chart-panel">
          <div class="chart-panel-title">
            <span>9区县人口与GDP对比</span>
            <span style="color:var(--av-primary);font-size:10px;">基线数据</span>
          </div>
          <div ref="barChartRef" class="chart-body" style="width:100%;height:100%;"></div>
        </div>

        <!-- Radar Chart -->
        <div class="chart-panel">
          <div class="chart-panel-title">
            <span>当前情景独立功能率</span>
            <span style="color:var(--state-warning);font-size:10px;">综合 {{ radarAvg }}</span>
          </div>
          <div ref="radarChartRef" class="chart-body" style="width:100%;height:100%;"></div>
        </div>
      </div>
    </div>

    <!-- Right: regional exposure and lifeline margin from the current model. -->
    <aside class="col-panel overview-sidebar" aria-label="区域暴露与保障余量">
      <section class="sidebar-section region-section" v-if="regionComparison.length">
        <header class="sidebar-title"><span>区域暴露对比</span><small>M{{ currentMag.toFixed(1) }}</small></header>
        <p class="section-caption">同一人口刻度 · 亮色为模型暴露</p>
        <div v-for="region in regionComparison" :key="region.shortName" class="region-visual" :style="{ '--region-color': region.color }">
          <div class="region-head"><strong>{{ region.shortName }}<small>{{ region.detail }}</small></strong><span>{{ (region.exposed / 10000).toFixed(1) }}<small>万</small></span></div>
          <div class="population-track"><div class="population-bar" :style="{ width: region.populationWidth + '%' }"><span :style="{ width: (region.exposurePct ?? 0) + '%' }"></span></div></div>
          <div class="region-foot"><span>人口 {{ region.pop.toFixed(1) }}万</span><span>暴露 {{ region.exposurePct?.toFixed(1) ?? '—' }}%</span></div>
        </div>
        <p class="region-verdict">{{ regionalComparisonText }}</p>
        <details class="region-source"><summary>数值与口径</summary><p v-for="region in regionComparison" :key="region.shortName">{{ region.shortName }}GDP参考 ¥{{ region.gdp.toFixed(0) }}亿 · 每万人暴露 {{ region.exposurePct == null ? '—' : (region.exposurePct * 100).toFixed(1) }}人</p><p>人口为区县降尺度估算，暴露来自随包情景；地域分组仅用于参考比较。</p></details>
      </section>
      <section class="sidebar-section system-section" v-if="systemOutlook.length">
        <header class="sidebar-title"><span>四系统保障余量</span><small>考虑依赖后</small></header>
        <div class="system-outlook" v-for="row in systemOutlook" :key="row.key" :class="{ breached: row.breached }">
          <div class="system-head"><span>{{ row.name }}<small v-if="row.breached" class="breach-label">不足</small></span><strong>{{ (row.after * 100).toFixed(1) }}<small>% / 阈值 {{ (row.threshold * 100).toFixed(0) }}%</small></strong></div>
          <div class="system-track" :title="`${row.name}：依赖后 ${(row.after * 100).toFixed(1)}%，${row.breached ? '低于' : '高于或等于'}阈值 ${Math.abs((row.after - row.threshold) * 100).toFixed(1)} 个百分点`"><span :style="{ width: row.after * 100 + '%' }"></span><i class="threshold-marker" :style="{ left: row.threshold * 100 + '%' }"></i><i class="base-marker" :style="{ left: Math.min(row.base * 100, 99.4) + '%' }"></i></div>
        </div>
        <div class="system-legend"><span><i class="legend-base"></i>独立评估</span><span><i class="legend-threshold"></i>设定阈值</span></div>
      </section>
      <section v-if="debtValue != null" class="sidebar-section resilience-section">
        <div><span class="index-label">模型韧性指数</span><strong :style="{ color: debtLevel.color }">{{ debtValue.toFixed(3) }}</strong><small>{{ debtLevel.text }}</small></div>
        <svg class="resilience-gauge" width="82" height="49" viewBox="0 0 48 30" aria-hidden="true">
          <path d="M5,26 A20,20 0 0,1 43,26" fill="none" stroke="#20334B" stroke-width="3" />
          <path :d="debtGauge.arcPath" fill="none" :stroke="debtLevel.color" stroke-width="3" stroke-linecap="round" />
          <line :x1="debtGauge.cx" :y1="debtGauge.cy" :x2="debtGauge.needleX" :y2="debtGauge.needleY" stroke="#DCE6F0" stroke-width="1.5" stroke-linecap="round" />
          <circle :cx="debtGauge.cx" :cy="debtGauge.cy" r="2" fill="#DCE6F0" />
        </svg>
        <p>综合模型指标，不等同于实际救援能力。</p>
      </section>
    </aside>

  </div>
  </template>
  </div>
</template>

<style scoped>
.mode-root > .three-col{grid-template-columns:220px minmax(0,1fr)252px}
.region-section,.system-section{display:flex;flex-direction:column;justify-content:space-between}
.overview-sidebar{display:flex;flex-direction:column;gap:10px;padding:10px;clip-path:none;min-height:0;overflow-y:auto;background:rgba(8,16,28,.8)}
.sidebar-section{padding:12px;border:1px solid #213249;background:linear-gradient(135deg,rgba(21,36,55,.8),rgba(10,20,33,.8));min-width:0}
.sidebar-title{display:flex;justify-content:space-between;align-items:baseline;gap:6px;font-size:12px;font-weight:600;color:#DCE6F0}.sidebar-title small{font-size:9px;font-weight:400;color:var(--av-muted-foreground)}
.section-caption{font-size:9px;line-height:1.7;color:#71849B;margin-top:6px}.region-section{flex:1 0 auto}.region-visual{margin-top:13px}.region-head{display:flex;align-items:center;justify-content:space-between;gap:5px}.region-head strong{font-size:12px;color:var(--region-color);font-weight:600}.region-head strong small{display:inline-block;font-size:8px;font-weight:400;color:#8497AE;margin-left:5px}.region-head>span{font-family:var(--av-font-mono);font-size:17px;color:#E5EEF7;line-height:1.3}.region-head>span small{font-family:var(--av-font-sans);font-size:9px;margin-left:3px;color:#8497AE}.population-track{height:10px;background:#080F1A;margin:8px 0 5px;border-radius:2px;overflow:hidden}.population-bar{height:100%;background:#2A3B51;border-radius:2px;overflow:hidden}.population-bar>span{display:block;height:100%;background:var(--region-color);opacity:.85}.region-foot{display:flex;justify-content:space-between;gap:6px;font-size:9px;color:#91A2B7}.region-verdict{margin-top:12px;padding-top:9px;border-top:1px solid #213249;font-size:10px;color:#C0D1E3;line-height:1.7}.region-source{margin-top:6px;font-size:9px;color:#6F849D;line-height:1.8}.region-source summary{cursor:pointer}.region-source p{margin-top:5px}.system-section{flex:1.1 0 auto}.system-outlook{margin-top:11px}.system-head{display:flex;justify-content:space-between;align-items:baseline;font-size:11px;color:#B4C4D7}.system-head strong{font-family:var(--av-font-mono);font-size:14px;font-weight:600;color:#00D9FF}.system-head strong small{font-size:8px;margin-left:2px;color:#71849B;font-weight:400}.breach-label{font-size:8px;margin-left:5px;color:#FF7A95}.system-track{height:6px;margin:5px 0;background:#101F31;position:relative;border-radius:2px}.system-track>span{display:block;height:100%;border-radius:2px;background:linear-gradient(90deg,#167E9D,#00D9FF)}.system-track>i{position:absolute;top:-3px;height:12px;width:1px}.threshold-marker{border-left:1px dashed #FFB800}.base-marker{background:#DCE6F0;opacity:.7}.system-foot{display:flex;justify-content:space-between;gap:4px;font-size:8px;color:#73889F;line-height:1.6}.breached .system-head strong{color:#FF6685}.breached .system-track>span{background:linear-gradient(90deg,#9C2A4D,#FF607F)}.breached .system-foot>span:last-child{color:#FF7A95}.system-legend{display:flex;gap:12px;font-size:8px;color:#71849B;margin-top:12px;padding-top:8px;border-top:1px solid #213249}.system-legend>span{display:flex;align-items:center;gap:5px}.system-legend i{height:9px;width:1px;display:inline-block}.legend-base{background:#DCE6F0}.legend-threshold{border-left:1px dashed #FFB800}.resilience-section{display:grid;grid-template-columns:1fr auto;align-items:center;gap:5px;flex-shrink:0}.index-label{display:block;font-size:10px;color:#91A2B7}.resilience-section strong{display:inline-block;font-family:var(--av-font-mono);font-size:23px;line-height:1.5;margin-right:8px}.resilience-section small{font-size:8px;color:#8497AE}.resilience-section p{grid-column:1/-1;margin-top:3px;font-size:8px;line-height:1.6;color:#6F849D}.resilience-gauge{width:68px;height:44px}
@media(max-height:800px){.overview-sidebar{gap:8px;padding:8px}.sidebar-section{padding:10px}.region-visual{margin-top:9px}.system-outlook{margin-top:9px}.region-verdict{margin-top:9px;padding-top:7px}.resilience-section strong{font-size:23px}}
.overview-sidebar{gap:8px;padding:8px}.sidebar-section{padding:10px}.sidebar-title{line-height:1.4}.section-caption{font-size:9px;line-height:1.5;margin-top:5px}.region-visual{margin-top:10px}.region-head>span{line-height:1.2}.population-track{height:8px;margin:6px 0 4px}.region-foot{font-size:8px;line-height:1.4}.region-verdict{margin-top:9px;padding-top:8px;font-size:9px;line-height:1.5}.region-source{margin-top:5px;line-height:1.5}.system-outlook{margin-top:8px}.system-head{font-size:10px;line-height:1.2}.system-head strong{line-height:1.2}.system-track{height:5px;margin:4px 0}.system-track>i{height:11px}.system-legend{margin-top:8px;padding-top:6px;line-height:1.2}.index-label{font-size:9px;line-height:1.3}.resilience-section strong{line-height:1.3}.resilience-section p{font-size:8px;line-height:1.3}
@media(max-width:1000px){.mode-root > .three-col{grid-template-columns:190px minmax(290px,1fr)220px}}
</style>
