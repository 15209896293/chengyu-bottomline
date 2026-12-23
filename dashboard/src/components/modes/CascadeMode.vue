<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import echarts from '../../engine/echartsSetup.js'
import { Zap, GitBranch, Share2, Route, X, Loader2, Play, Pause, Clock } from 'lucide-vue-next'
import { useDashboardData } from '../../composables/useDashboardData.js'
import { useMagnitude } from '../../composables/useMagnitude.js'
import modelSnapshot from '../../engine/modelSnapshot.json'

// ==================== DATA SOURCE ====================
const { data, loading, error, allCascade, loadAllCascadeSummary } = useDashboardData()
const { currentMag, magnitudes } = useMagnitude()

// 系统节点固定布局坐标
const NODE_POSITIONS = {
  medical:   { x: 250, y: 80  },
  transport: { x: 150, y: 210 },
  rescue:    { x: 350, y: 210 },
  shelter:   { x: 250, y: 260 },
}

const RADIUS = 30
const NODE_KEYS = ['medical', 'transport', 'rescue', 'shelter']
const SYSTEM_LABELS = ['医', '交', '救', '避']

// ==================== COMPUTED: CASCADE DATA ====================

// 从 JSON 加载的 cascade 数据
const cascade = computed(() => data.cascade || null)

// 主任务 step15 实际使用的有向依赖；不把旧版对称示意矩阵当作公式。
const mainDependency = {
  medical: { transport: modelSnapshot.dependencyMatrix.medical.transport },
  transport: {},
  rescue: { transport: modelSnapshot.dependencyMatrix.rescue.transport, medical: modelSnapshot.dependencyMatrix.rescue.medical },
  shelter: { medical: modelSnapshot.dependencyMatrix.shelter.medical, rescue: modelSnapshot.dependencyMatrix.shelter.rescue, transport: modelSnapshot.dependencyMatrix.shelter.transport },
}
const depMatrix = computed(() => NODE_KEYS.map(source => NODE_KEYS.map(target => mainDependency[target]?.[source] ?? 0)))

// 4 个系统节点（从 JSON cascade.systems 动态计算）
const nodes = computed(() => {
  if (!cascade.value?.systems) {
    // 默认值
    return {}
  }
  const result = {}
  for (const key of NODE_KEYS) {
    const sys = cascade.value.systems[key]
    if (!sys) continue
    const pos = NODE_POSITIONS[key]
    result[key] = {
      name: sys.name,
      x: pos.x,
      y: pos.y,
      color: sys.color,
      status: sys.collapsed ? '低于阈值' : '未低于阈值',
      value: Math.round(sys.cascade_ratio * 1000) / 10,
      collapsed: sys.collapsed,
      cascadeRatio: sys.cascade_ratio,
      baseRatio: sys.base_ratio,
      cascadeDrop: sys.cascade_drop,
    }
  }
  return result
})

const depPairs = Object.entries(mainDependency).flatMap(([target, dependencies]) => Object.keys(dependencies).map(source => [source, target]))

// 计算两点间边缘端点
function edgeGeometry(sKey, tKey) {
  const S = NODE_POSITIONS[sKey], T = NODE_POSITIONS[tKey]
  const dx = T.x - S.x, dy = T.y - S.y
  const len = Math.max(0.001, Math.hypot(dx, dy))
  const ux = dx / len, uy = dy / len
  return {
    sx: S.x + RADIUS * ux,
    sy: S.y + RADIUS * uy,
    ex: T.x - (RADIUS + 6) * ux,
    ey: T.y - (RADIUS + 6) * uy
  }
}

// 获取依赖权重
function getDepWeight(sKey, tKey) {
  const order = NODE_KEYS
  const i = order.indexOf(sKey)
  const j = order.indexOf(tKey)
  if (i < 0 || j < 0) return 0
  const m = depMatrix.value
  if (!m || !m[i] || m[i][j] === undefined) return 0
  return m[i][j]
}

// 依赖边几何数据
const depEdges = computed(() => {
  return depPairs.map(([s, t]) => {
    const w = getDepWeight(s, t)
    return {
      s, t, w,
      ...edgeGeometry(s, t),
      width: (w * 5 + 1).toFixed(1)
    }
  })
})

// 传播路径（从 cascade_timeline 提取）
const propSegments = computed(() => {
  const timeline = cascade.value?.cascade_timeline
  if (!timeline || timeline.length < 2) return []
  const segs = []
  for (let i = 0; i < timeline.length - 1; i++) {
    const src = timeline[i].system
    const tgt = timeline[i + 1].system
    if (NODE_POSITIONS[src] && NODE_POSITIONS[tgt]) {
      segs.push({
        ...edgeGeometry(src, tgt),
        from: nodes.value[src]?.name || src,
        to: nodes.value[tgt]?.name || tgt
      })
    }
  }
  return segs
})

// 节点状态标签位置
function statusPos(sys) {
  const n = NODE_POSITIONS[sys]
  if (sys === 'medical') return { x: n.x, y: n.y - RADIUS - 8 }
  return { x: n.x, y: n.y + RADIUS + 14 }
}

// ==================== 交互：节点高亮 ====================
const selectedNode = ref(null)

function toggleNode(sys) {
  selectedNode.value = selectedNode.value === sys ? null : sys
}

function clearSelection() {
  selectedNode.value = null
}

// 选中节点的依赖详情（被谁影响 / 影响谁）
const selectedNodeDetails = computed(() => {
  const s = selectedNode.value
  if (!s) return null
  const affectedBy = depEdges.value.filter(e => e.t === s)
  const affects = depEdges.value.filter(e => e.s === s)
  return {
    sys: s,
    name: nodes.value[s]?.name || s,
    color: nodes.value[s]?.color || '#5A6B82',
    ratio: nodes.value[s] ? nodes.value[s].value : null,
    status: nodes.value[s]?.status || '—',
    affectedBy: affectedBy.map(e => ({ name: nodes.value[e.s]?.name || e.s, w: e.w })),
    affects: affects.map(e => ({ name: nodes.value[e.t]?.name || e.t, w: e.w })),
  }
})

function isEdgeHi(edge) {
  if (!selectedNode.value) return false
  return edge.s === selectedNode.value || edge.t === selectedNode.value
}

function isEdgeDim(edge) {
  if (!selectedNode.value) return false
  return !isEdgeHi(edge)
}

// ==================== KPI Bar ====================
const kpiItems = computed(() => {
  const c = cascade.value
  if (!c) return []
  const sys = c.systems || {}
  const magStr = `M${currentMag.value.toFixed(1)}`
  return [
    { label: '当前震级', value: magStr, color: 'accent' },
    { label: '医疗', value: sys.medical ? `${(sys.medical.cascade_ratio * 100).toFixed(1)}%` : 'N/A', color: sys.medical?.collapsed ? 'red' : 'green' },
    { label: '救援', value: sys.rescue ? `${(sys.rescue.cascade_ratio * 100).toFixed(1)}%` : 'N/A', color: sys.rescue?.collapsed ? 'red' : 'orange' },
    { label: '交通', value: sys.transport ? `${(sys.transport.cascade_ratio * 100).toFixed(1)}%` : 'N/A', color: 'yellow' },
    { label: '避难', value: sys.shelter ? `${(sys.shelter.cascade_ratio * 100).toFixed(1)}%` : 'N/A', color: sys.shelter?.collapsed ? 'red' : 'green' },
    { label: '级联深度', value: `${c.cascade_depth || 0}层`, color: 'accent' },
    { label: '传播路径', value: `${c.propagation_paths_count || 0}条`, color: 'accent' },
    { label: '韧性指数', value: data.charts?.resilience?.resilience_index?.toFixed(3) || 'N/A', color: 'yellow' },
  ]
})

// ==================== 级联传播链 ====================
const chainNodes = computed(() => {
  const timeline = cascade.value?.cascade_timeline
  if (!timeline) return []
  return timeline.map(t => {
    const sys = cascade.value?.systems?.[t.system]
    const ratio = t.ratio || (sys?.cascade_ratio || 0)
    return {
      key: t.system,
      name: sys?.name || t.system,
      state: sys?.collapsed ? '低于阈值' : '未低于阈值',
      value: Math.round(ratio * 1000) / 10,
      color: sys?.color || '#5A6B82',
    }
  })
})

// 示例链相邻节点的真实设定权重；不能用功能率损失冒充权重或发生概率。
const chainEdgeProbs = computed(() => {
  const nodes = chainNodes.value
  const edges = []
  for (let i = 0; i < nodes.length - 1; i++) {
    const prev = nodes[i].key
    const next = nodes[i + 1].key
    const weight = mainDependency[next]?.[prev]
    edges.push(weight != null ? Math.round(weight * 100) : null)
  }
  return edges
})

// ==================== 关键脆弱节点 ====================
const vulnNodes = computed(() => {
  return cascade.value?.vulnerable_nodes || []
})

// ==================== 影响范围 ====================
const impactData = computed(() => {
  return (cascade.value?.impact_data || [])
    .filter(item => !['级联概率', '传播时间'].includes(item.key))
    .map(item => ({ ...item, key: ({ '受影响人口': '受影响人口（模型）', '崩溃系统': '低于阈值系统', '级联深度': '模型示意层数' })[item.key] || item.key }))
})

// ==================== 传播强度条 ====================
const propStrengths = computed(() => {
  return depPairs.map(([source, target]) => ({ label: `${nodes.value[source]?.name || source}→${nodes.value[target]?.name || target}`, pct: Math.round(getDepWeight(source, target) * 100) }))
})

// ==================== 矩阵着色 ====================
function depCellColor(w) {
  return `rgba(0, 217, 255,${w.toFixed(2)})`
}

function depCellTxtColor(i, j, w) {
  if (i === j) return 'var(--av-primary)'
  return w > 0.5 ? '#fff' : (w > 0.01 ? '#cdd6e4' : '#5a6c8a')
}

// ==================== 热力图 SVG 参数 ====================
const HM_CELL = 32, HM_OX = 32, HM_OY = 28

// ==================== 状态横幅 ====================
const statusBanner = computed(() => {
  const c = cascade.value
  if (!c) return { title: '加载中...', desc: '', color: '#5A6B82', bg: 'rgba(90, 107, 130,0.15)' }
  const magStr = `M${currentMag.value.toFixed(1)}`
  if (c.city_cascade_collapse) {
    // 按级联时序列出崩溃系统，与真实传播链顺序一致（systems 对象键序与 timeline 不同）
    const timelineOrder = Array.isArray(c.cascade_timeline) ? c.cascade_timeline.map(t => t.system) : []
    const collapsedSys = (timelineOrder.length
      ? timelineOrder
      : Object.keys(c.systems || {})
    )
      .filter(k => c.systems?.[k]?.collapsed)
      .map(k => c.systems?.[k]?.name || k)
      .join('→')
    return {
      title: `${magStr} 连锁影响结果`,
      desc: collapsedSys + '低于模型阈值；这是情景结果，不是实时灾情。',
      color: 'var(--state-error)',
      bg: 'rgba(255, 68, 68,0.15)',
      borderColor: 'rgba(255, 68, 68,0.3)'
    }
  }
  return {
    title: `${magStr} 系统承压`,
    desc: '考虑依赖后未触及设定阈值，仍存在模型不确定性。',
    color: 'var(--state-warning)',
    bg: 'rgba(255, 184, 0,0.15)',
    borderColor: 'rgba(255, 184, 0,0.3)'
  }
})

// ==================== ECharts 折线图 ====================
const chartRef = ref(null)
let chartInstance = null
let resizeObserver = null

function initChart() {
  if (!chartRef.value) return
  chartInstance = echarts.init(chartRef.value)
  updateChart()
}

function updateChart() {
  if (!chartInstance) return

  const magLabels = magnitudes.map(m => 'M' + m.toFixed(1))

  // 系统崩溃阈值 > 从 JSON 读取，避免与算法脚本不同步
  const sys = cascade.value?.systems || {}
  const thCollapse = {
    medical: sys.medical?.collapse_threshold ?? 0.30,
    rescue: sys.rescue?.collapse_threshold ?? 0.40,
    transport: sys.transport?.collapse_threshold ?? 0.50,
    shelter: sys.shelter?.collapse_threshold ?? 0.30,
  }

  // 未读取的情景留空，避免把当前值重复显示为其他震级的结果。
  const chartData = magnitudes.map(m => {
    const summary = allCascade.value.find(row => row.mag === m)
    if (summary) return summary
    const systems = m === currentMag.value ? cascade.value?.systems : null
    return Object.fromEntries(NODE_KEYS.map(key => [key, systems?.[key]?.cascade_ratio ?? null]))
  })

  chartInstance.setOption({
    grid: { left: 36, right: 14, top: 28, bottom: 22 },
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#0B1018',
      borderColor: '#1B2640',
      borderWidth: 1,
      textStyle: { color: '#DCE6F0', fontSize: 10 },
      formatter(params) {
        let s = params[0].axisValue + '<br/>'
        params.forEach(p => {
          s += p.marker + p.seriesName + ': ' + (p.value == null ? '未读取' : (p.value * 100).toFixed(1) + '%') + '<br/>'
        })
        return s
      }
    },
    legend: {
      top: 0,
      right: 0,
      textStyle: { color: '#5A6B82', fontSize: 9 },
      itemWidth: 10,
      itemHeight: 2,
      itemGap: 8
    },
    xAxis: {
      type: 'category',
      data: magLabels,
      axisLine: { lineStyle: { color: '#1E3A5F' } },
      axisTick: { show: false },
      axisLabel: { color: '#5A6B82', fontSize: 9 }
    },
    yAxis: {
      min: 0,
      max: 1.05,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: '#5A6B82', fontSize: 9,
        formatter: (v) => Math.round(v * 100) + '%'
      },
      splitLine: { lineStyle: { color: '#1E3A5F' } }
    },
    series: [
      {
        name: '医疗', type: 'line', smooth: true,
        data: chartData.map(d => d.medical),
        lineStyle: { color: '#FF4444', width: 2 },
        itemStyle: { color: '#FF4444' },
        symbol: 'circle', symbolSize: 5,
        markLine: {
          symbol: 'none', silent: true,
          label: { show: false },
          data: [
            { yAxis: thCollapse.medical, lineStyle: { color: '#FF4444', type: 'dashed', width: 1, opacity: 0.6 } },
          ]
        }
      },
      {
        name: '救援', type: 'line', smooth: true,
        data: chartData.map(d => d.rescue),
        lineStyle: { color: '#FF3366', width: 2 },
        itemStyle: { color: '#FF3366' },
        symbol: 'circle', symbolSize: 5,
        markLine: {
          symbol: 'none', silent: true,
          label: { show: false },
          data: [{ yAxis: thCollapse.rescue, lineStyle: { color: '#FF3366', type: 'dashed', width: 1, opacity: 0.4 } }]
        }
      },
      {
        name: '交通', type: 'line', smooth: true,
        data: chartData.map(d => d.transport),
        lineStyle: { color: '#FFB800', width: 2 },
        itemStyle: { color: '#FFB800' },
        symbol: 'circle', symbolSize: 5,
        markLine: {
          symbol: 'none', silent: true,
          label: { show: false },
          data: [{ yAxis: thCollapse.transport, lineStyle: { color: '#FFB800', type: 'dashed', width: 1, opacity: 0.4 } }]
        }
      },
      {
        name: '避难', type: 'line', smooth: true,
        data: chartData.map(d => d.shelter),
        lineStyle: { color: '#00FF94', width: 2 },
        itemStyle: { color: '#00FF94' },
        symbol: 'circle', symbolSize: 5,
        markLine: {
          symbol: 'none', silent: true,
          label: { show: false },
          data: [{ yAxis: thCollapse.shelter, lineStyle: { color: '#00FF94', type: 'dashed', width: 1, opacity: 0.4 } }]
        }
      }
    ]
  })
}

// 监听 cascade 数据变化，更新图表
watch([cascade, allCascade], () => {
  nextTick(() => updateChart())
}, { deep: true })

// ==================== 时间步进推演 ====================
const timeEvolution = computed(() => data.time_evolution || null)
const timeSteps = computed(() => timeEvolution.value?.steps || [])
const currentStepIdx = ref(0)
const currentStep = computed(() => timeSteps.value[currentStepIdx.value] || null)

// 当前时间步的4系统状态
const currentStepSystems = computed(() => {
  const step = currentStep.value
  if (!step?.systems) return []
  return NODE_KEYS.map(key => {
    const sys = step.systems[key]
    if (!sys) return null
    return {
      key,
      name: sys.name,
      ratio: sys.ratio,
      collapsed: sys.collapsed,
      status: sys.collapsed ? '低于阈值' : '未低于阈值',
      color: sys.color,
      threshold: sys.threshold,
      drop: sys.drop,
    }
  }).filter(Boolean)
})

// 播放控制：自动推进时间步
const isPlaying = ref(false)
let playTimer = null

function togglePlay() {
  isPlaying.value ? stopPlay() : startPlay()
}

function startPlay() {
  if (timeSteps.value.length === 0) return
  if (currentStepIdx.value >= timeSteps.value.length - 1) currentStepIdx.value = 0
  isPlaying.value = true
  playTimer = setInterval(() => {
    if (currentStepIdx.value < timeSteps.value.length - 1) {
      currentStepIdx.value++
    } else {
      stopPlay()
    }
  }, 1500)
}

function stopPlay() {
  isPlaying.value = false
  if (playTimer) {
    clearInterval(playTimer)
    playTimer = null
  }
}

function selectStep(idx) {
  currentStepIdx.value = idx
  stopPlay()
}

// 震级切换时重置步进
watch(timeSteps, () => {
  currentStepIdx.value = 0
  stopPlay()
  nextTick(() => updateEvoChart())
})

// ==================== 时间推演 ECharts 折线图 ====================
const evoChartRef = ref(null)
let evoChartInstance = null
let evoResizeObserver = null

function initEvoChart() {
  if (!evoChartRef.value) return
  evoChartInstance = echarts.init(evoChartRef.value)
  updateEvoChart()
}

function updateEvoChart() {
  if (!evoChartInstance) return
  const steps = timeSteps.value
  if (steps.length === 0) {
    evoChartInstance.clear()
    return
  }

  const labels = steps.map(s => s.label)
  const seriesCfg = [
    { key: 'medical', name: '医疗', color: '#FF4444' },
    { key: 'transport', name: '交通', color: '#FFB800' },
    { key: 'rescue', name: '救援', color: '#FF3366' },
    { key: 'shelter', name: '避难', color: '#00FF94' },
  ]

  evoChartInstance.setOption({
    grid: { left: 32, right: 14, top: 24, bottom: 20 },
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#0B1018',
      borderColor: '#1B2640',
      borderWidth: 1,
      textStyle: { color: '#DCE6F0', fontSize: 10 },
      formatter(params) {
        const step = steps[params[0].dataIndex]
        let s = params[0].axisValue + ' · ' + (step?.desc || '') + '<br/>'
        params.forEach(p => {
          s += p.marker + p.seriesName + ': ' + (p.value * 100).toFixed(1) + '%<br/>'
        })
        return s
      }
    },
    legend: {
      top: 0, right: 0,
      textStyle: { color: '#5A6B82', fontSize: 9 },
      itemWidth: 10, itemHeight: 2, itemGap: 8
    },
    xAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: '#1E3A5F' } },
      axisTick: { show: false },
      axisLabel: { color: '#5A6B82', fontSize: 9 }
    },
    yAxis: {
      min: 0, max: 1.05,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: '#5A6B82', fontSize: 9,
        formatter: (v) => Math.round(v * 100) + '%'
      },
      splitLine: { lineStyle: { color: '#1E3A5F' } }
    },
    series: seriesCfg.map((cfg, idx) => {
      const sys = steps[0]?.systems?.[cfg.key]
      const markLineData = []
      if (sys) {
        markLineData.push({
          yAxis: sys.threshold,
          lineStyle: { color: cfg.color, type: 'dashed', width: 1, opacity: 0.4 }
        })
      }
      // 仅在第一条 series 上绘制当前时间步垂直标记线
      if (idx === 0) {
        markLineData.push({
          xAxis: currentStepIdx.value,
          lineStyle: { color: '#00D9FF', type: 'solid', width: 1.5, opacity: 0.8 },
          label: { show: false }
        })
      }
      return {
        name: cfg.name, type: 'line', smooth: true,
        data: steps.map(s => s.systems?.[cfg.key]?.ratio ?? 0),
        lineStyle: { color: cfg.color, width: 2 },
        itemStyle: { color: cfg.color },
        symbol: 'circle', symbolSize: 5,
        markLine: {
          symbol: 'none', silent: true,
          label: { show: false },
          data: markLineData
        }
      }
    })
  }, true)
}

// 当前步变化时刷新图表（移动垂直标记线）
watch(currentStepIdx, () => {
  updateEvoChart()
})

onMounted(() => {
  // Render the current scenario immediately while cross-scenario data loads.
  loadAllCascadeSummary()
  nextTick(() => {
    initChart()
    if (chartRef.value) {
      resizeObserver = new ResizeObserver(() => chartInstance?.resize())
      resizeObserver.observe(chartRef.value)
    }
    initEvoChart()
    if (evoChartRef.value) {
      evoResizeObserver = new ResizeObserver(() => evoChartInstance?.resize())
      evoResizeObserver.observe(evoChartRef.value)
    }
  })
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  chartInstance?.dispose()
  evoResizeObserver?.disconnect()
  evoChartInstance?.dispose()
  stopPlay()
})
</script>

<template>
  <div class="mode-root">
  <!-- Loading -->
  <div v-if="loading && !cascade" class="loading-overlay">
    <Loader2 :size="24" class="spin" />
    <span style="margin-left:8px;font-size:12px;color:var(--av-muted-foreground);">加载级联数据...</span>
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
      <!-- 状态横幅 -->
      <div class="status-banner" :style="{ borderColor: statusBanner.borderColor }">
        <div class="status-banner-icon" :style="{ background: statusBanner.bg }">
          <Zap :size="16" :style="{ color: statusBanner.color }" />
        </div>
        <div class="status-banner-text">
          <div class="status-banner-title">{{ statusBanner.title }}</div>
          <div class="status-banner-desc">{{ statusBanner.desc }}</div>
        </div>
      </div>

      <!-- 4x4 依赖矩阵 -->
      <!-- 传播强度条 -->
      <div class="section-label">设定依赖强度（非发生概率）</div>
      <div v-for="s in propStrengths" :key="s.label" style="margin-bottom:4px;">
        <div class="data-row">
          <span class="data-row-key">{{ s.label }}</span>
          <span class="data-row-val" style="color: var(--av-primary);">{{ s.pct }}%</span>
        </div>
        <div class="bar-mini">
          <div class="bar-mini-fill" :style="{ width: s.pct + '%', background: 'var(--av-primary)' }"></div>
        </div>
      </div>

      <!-- 级联时间线 -->
      <div class="section-label">模型影响顺序（非观测时间）</div>
      <div v-for="t in (cascade?.cascade_timeline || [])" :key="t.step" class="timeline-item">
        <div class="timeline-dot" :style="{ background: nodes[t.system]?.color || '#5A6B82' }"></div>
        <div class="timeline-content">
          <div class="timeline-event">{{ t.event }}</div>
          <div class="timeline-desc">{{ t.description }}</div>
        </div>
        <div class="timeline-ratio" :style="{ color: nodes[t.system]?.color || '#5A6B82' }">
          {{ ((t.ratio || 0) * 100).toFixed(1) }}%
        </div>
      </div>
    </div>

    <!-- === Center Column === -->
    <div class="col-center">
      <!-- 网络图 -->
      <div class="map-container">
        <div class="map-toolbar">
          <div class="map-info">
            <GitBranch :size="12" style="vertical-align:middle;" /> 级联传播网络图 · M{{ currentMag.toFixed(1) }}
          </div>
          <div class="map-tools">
            <div class="map-tool active" title="依赖网络"><Share2 :size="14" /></div>
            <div class="map-tool active" title="传播路径"><Route :size="14" /></div>
            <div class="map-tool" title="重置选择" @click="clearSelection"><X :size="14" /></div>
          </div>
        </div>

        <svg class="network-graph" viewBox="0 0 500 320" preserveAspectRatio="xMidYMid meet"
             style="position:absolute;top:0;left:0;">
          <defs>
            <marker id="ah-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6"
                    orient="auto" markerUnits="userSpaceOnUse">
              <path d="M0,0 L10,5 L0,10 Z" fill="#3a4a66" />
            </marker>
            <marker id="ah-red" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6"
                    orient="auto" markerUnits="userSpaceOnUse">
              <path d="M0,0 L10,5 L0,10 Z" fill="#FF4444" />
            </marker>
            <marker id="ah-hi" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6"
                    orient="auto" markerUnits="userSpaceOnUse">
              <path d="M0,0 L10,5 L0,10 Z" fill="#00D9FF" />
            </marker>
          </defs>

          <!-- 依赖边 -->
          <line v-for="(edge, i) in depEdges" :key="'dep-' + i"
                class="dep-line"
                :class="{ dim: isEdgeDim(edge), hi: isEdgeHi(edge) }"
                :x1="edge.sx.toFixed(1)" :y1="edge.sy.toFixed(1)"
                :x2="edge.ex.toFixed(1)" :y2="edge.ey.toFixed(1)"
                :stroke="isEdgeHi(edge) ? '#00D9FF' : '#3a4a66'"
                :stroke-width="edge.width"
                :marker-end="isEdgeHi(edge) ? 'url(#ah-hi)' : 'url(#ah-muted)'" />

          <!-- 传播路径（红色虚线动画） -->
          <line v-for="(seg, i) in propSegments" :key="'prop-' + i"
                class="prop-path"
                :x1="seg.sx.toFixed(1)" :y1="seg.sy.toFixed(1)"
                :x2="seg.ex.toFixed(1)" :y2="seg.ey.toFixed(1)"
                stroke="#FF4444" stroke-width="2.5"
                marker-end="url(#ah-red)" />

          <!-- 系统节点 -->
          <g v-for="sys in NODE_KEYS" :key="'node-' + sys"
             :class="['node-group', { selected: selectedNode === sys }]"
             @click="toggleNode(sys)">
            <!-- 崩溃节点脉冲圈 -->
            <circle v-if="nodes[sys]?.collapsed"
                    class="pulse-ring"
                    :cx="NODE_POSITIONS[sys].x" :cy="NODE_POSITIONS[sys].y" :r="30"
                    fill="none" :stroke="nodes[sys]?.color" stroke-width="2" />
            <!-- 节点圆 -->
            <circle class="node-circle"
                    :cx="NODE_POSITIONS[sys].x" :cy="NODE_POSITIONS[sys].y" :r="30"
                    fill="#0B1018" :stroke="nodes[sys]?.color || '#5A6B82'" stroke-width="2.5" />
            <!-- 系统名 -->
            <text :x="NODE_POSITIONS[sys].x" :y="NODE_POSITIONS[sys].y - 3"
                  text-anchor="middle" :fill="nodes[sys]?.color || '#5A6B82'"
                  font-size="11" font-weight="700">{{ nodes[sys]?.name || sys }}</text>
            <!-- 功能率 -->
            <text class="mono-txt" :x="NODE_POSITIONS[sys].x" :y="NODE_POSITIONS[sys].y + 10"
                  text-anchor="middle" :fill="nodes[sys]?.color || '#5A6B82'"
                  font-size="9" font-weight="600">{{ nodes[sys] ? nodes[sys].value.toFixed(1) + '%' : '—' }}</text>
            <!-- 状态标签 -->
            <text :x="statusPos(sys).x" :y="statusPos(sys).y"
                  text-anchor="middle" :fill="nodes[sys]?.color || '#5A6B82'"
                  font-size="8" font-weight="600">{{ nodes[sys]?.status || '—' }}</text>
          </g>
        </svg>

        <!-- 图例 -->
        <div class="map-legend">
          <div><span class="legend-dot" style="background:#FF4444;"></span>低于设定阈值</div>
          <div><span class="legend-dot" style="background:#FF3366;"></span>级联风险</div>
          <div><span class="legend-dot" style="background:#3a4a66;"></span>依赖关系</div>
          <div><span class="legend-dot" style="background:#00D9FF;"></span>选中路径</div>
        </div>
        <div class="map-hint">点击节点查看依赖详情 · 红色箭头为模型示意依赖路径</div>

        <!-- 选中节点依赖详情浮层 -->
        <div v-if="selectedNodeDetails" class="node-detail"
             :style="{ borderColor: selectedNodeDetails.color + '55' }">
          <div class="node-detail-head" :style="{ color: selectedNodeDetails.color }">
            {{ selectedNodeDetails.name }}
            <span class="node-detail-status">{{ selectedNodeDetails.status }}</span>
            <span class="node-detail-close" @click="clearSelection">✕</span>
          </div>
          <div class="node-detail-row" v-if="selectedNodeDetails.ratio != null">
            <span>功能率</span><b>{{ selectedNodeDetails.ratio.toFixed(1) }}%</b>
          </div>
          <div class="node-detail-sec">被以下系统影响</div>
          <div v-for="d in selectedNodeDetails.affectedBy" :key="'in-' + d.name" class="node-detail-row">
            <span>{{ d.name }}</span><b>依赖 {{ (d.w * 100).toFixed(0) }}%</b>
          </div>
          <div class="node-detail-sec">影响以下系统</div>
          <div v-for="d in selectedNodeDetails.affects" :key="'out-' + d.name" class="node-detail-row">
            <span>{{ d.name }}</span><b>{{ (d.w * 100).toFixed(0) }}% 依赖它</b>
          </div>
        </div>
      </div>

      <!-- 底部双图表 -->
      <div class="bottom-panels">
        <!-- 系统功能率变化（ECharts 折线图） -->
        <div class="chart-panel">
          <div class="chart-panel-title">
            <span>系统功能率变化 · 6震级（级联）</span>
            <span style="color:var(--state-error);font-size:9px;">--- 崩溃阈值</span>
          </div>
          <div class="chart-body">
            <div ref="chartRef" style="width:100%;height:100%;"></div>
          </div>
        </div>

        <!-- 4x4 依赖强度矩阵（SVG 热力图） -->
        <div class="chart-panel">
          <div class="chart-panel-title">
            <span>主任务有向依赖权重</span>
            <span style="color:var(--av-muted-foreground);font-size:9px;">行影响列 · 非发生概率</span>
          </div>
          <div class="chart-body" style="display:flex;align-items:center;justify-content:center;">
            <svg viewBox="0 0 184 168" style="width:100%;height:100%;max-height:140px;">
              <!-- 列标签 -->
              <text v-for="(l, j) in SYSTEM_LABELS" :key="'hl-' + j"
                    :x="HM_OX + j * HM_CELL + HM_CELL / 2" :y="HM_OY - 8"
                    text-anchor="middle" fill="#5A6B82" font-size="9">{{ l }}</text>
              <!-- 行标签 -->
              <text v-for="(l, i) in SYSTEM_LABELS" :key="'vl-' + i"
                    :x="HM_OX - 6" :y="HM_OY + i * HM_CELL + HM_CELL / 2 + 3"
                    text-anchor="end" fill="#5A6B82" font-size="9">{{ l }}</text>
              <!-- 单元格 -->
              <template v-for="(row, i) in depMatrix" :key="'hmr-' + i">
                <g v-for="(w, j) in row" :key="'hmc-' + i + '-' + j">
                  <rect class="heatmap-cell"
                        :x="HM_OX + j * HM_CELL + 1" :y="HM_OY + i * HM_CELL + 1"
                        :width="HM_CELL - 2" :height="HM_CELL - 2" rx="2"
                        :fill="depCellColor(w)">
                    <title>{{ SYSTEM_LABELS[i] }}→{{ SYSTEM_LABELS[j] }}: {{ w.toFixed(2) }}</title>
                  </rect>
                  <text class="mono-txt"
                        :x="HM_OX + j * HM_CELL + HM_CELL / 2"
                        :y="HM_OY + i * HM_CELL + HM_CELL / 2 + 3"
                        text-anchor="middle" :fill="depCellTxtColor(i, j, w)"
                        font-size="8" font-weight="600">{{ w.toFixed(2) }}</text>
                </g>
              </template>
            </svg>
          </div>
        </div>
      </div>
    </div>

    <!-- === Right Panel === -->
    <div class="col-panel">
      <!-- 级联传播链 -->
      <div class="panel-item red">
        <div class="panel-label">级联传播链 · M{{ currentMag.toFixed(1) }}</div>
        <div class="cascade-chain">
          <template v-for="(node, i) in chainNodes" :key="'chain-' + i">
            <div class="chain-node">
              <div class="chain-pill"
                   :style="{ background: node.color + '22', color: node.color }">
                {{ node.name }}{{ node.state }}
              </div>
              <div style="font-size:8px;color:var(--av-muted-foreground);font-family:var(--av-font-mono);">
                {{ node.value }}%
              </div>
            </div>
            <div v-if="i < chainNodes.length - 1 && chainEdgeProbs[i] != null" class="chain-arrow">
              &#8594;<span>权重 {{ (chainEdgeProbs[i] / 100).toFixed(2) }}</span>
            </div>
            <div v-else-if="i < chainNodes.length - 1" class="chain-arrow">
              &#8594;
            </div>
          </template>
        </div>
      </div>

      <!-- 关键脆弱节点 -->
      <div class="panel-item red">
        <div class="panel-label">关键脆弱节点</div>
        <div v-for="v in vulnNodes" :key="v.name" style="margin-bottom:2px;">
          <div class="data-row">
            <span class="data-row-key">{{ v.name }}</span>
            <span class="data-row-val" :style="{ color: v.color }">{{ v.val }}</span>
          </div>
          <div class="bar-mini">
            <div class="bar-mini-fill" :style="{ width: v.pct + '%', background: v.color }"></div>
          </div>
        </div>
      </div>

      <!-- 影响范围 -->
      <div class="panel-item">
        <div class="panel-label">影响范围</div>
        <div v-for="item in impactData" :key="item.key" class="data-row">
          <span class="data-row-key">{{ item.key }}</span>
          <span class="data-row-val" :style="{ color: item.color }">{{ item.val }}</span>
        </div>
      </div>
    </div>

  </div>

  <!-- ========== 时间步进推演面板（全宽） ========== -->
  <section v-if="timeSteps.length" class="evo-panel" aria-label="假设时间演化">
    <h3 style="font-size:12px;color:var(--av-primary);padding:7px;">高级实验：假设时间演化（方法与主任务不同）</h3>
    <p style="font-size:11px;color:var(--av-muted-foreground);padding:7px;">此面板为独立迭代时间实验，不代表真实灾情，也不能把其时点结果与上方单次依赖结果直接拼接。</p>
    <!-- 标题栏 + 播放控制 -->
    <div class="evo-header">
      <div class="evo-title">
        <Clock :size="13" /> 假设时间演化 · 预计算结果
        <span v-if="!isPlaying && currentStepIdx === 0" class="evo-guide">播放 T+0→T+72h 设定情景；未以真实灾情校准</span>
      </div>
      <div class="evo-controls">
        <span class="evo-step-info">
          {{ currentStep?.label }} · {{ currentStep?.desc }}
          <span class="evo-step-cf">级联因子 {{ (currentStep?.cascade_factor ?? 0).toFixed(2) }}</span>
        </span>
        <button class="evo-play-btn" :class="{ playing: isPlaying }" @click="togglePlay">
          <Pause v-if="isPlaying" :size="11" />
          <Play v-else :size="11" />
          <span>{{ isPlaying ? '暂停' : '播放' }}</span>
        </button>
      </div>
    </div>

    <!-- 时间节点轴 -->
    <div class="evo-timeline">
      <div class="evo-timeline-track">
        <div v-for="(step, i) in timeSteps" :key="i"
             class="evo-node"
             :class="{ active: i === currentStepIdx, passed: i < currentStepIdx }"
             @click="selectStep(i)">
          <div class="evo-node-dot"></div>
          <div class="evo-node-label">{{ step.label }}</div>
          <div class="evo-node-desc">{{ step.desc }}</div>
          <div class="evo-node-meta">阈值不足 {{ step.collapsed_count }}/{{ NODE_KEYS.length }}</div>
        </div>
      </div>
    </div>

    <!-- 图表 + 状态卡片 -->
    <div class="evo-body">
      <div class="evo-chart-wrap">
        <div ref="evoChartRef" style="width:100%;height:100%;"></div>
      </div>
      <div class="evo-cards">
        <div v-for="sys in currentStepSystems" :key="sys.key"
             class="evo-card" :class="{ collapsed: sys.collapsed }"
             :style="{ '--sys-color': sys.color }">
          <div class="evo-card-head">
            <span class="evo-card-name">{{ sys.name }}</span>
            <span class="evo-card-status" :style="{ color: sys.color }">{{ sys.status }}</span>
          </div>
          <div class="evo-card-ratio" :style="{ color: sys.color }">
            {{ (sys.ratio * 100).toFixed(1) }}<span class="evo-card-unit">%</span>
          </div>
          <div class="evo-card-bar">
            <div class="evo-card-bar-fill" :style="{ width: (sys.ratio * 100) + '%', background: sys.color }"></div>
            <div class="evo-card-bar-threshold" :style="{ left: (sys.threshold * 100) + '%' }"></div>
          </div>
          <div class="evo-card-meta">
            <span>阈值{{ (sys.threshold * 100).toFixed(0) }}%</span>
            <span>Δ-{{ (sys.drop * 100).toFixed(1) }}%</span>
          </div>
        </div>
      </div>
    </div>
  </section>
  </template>
  </div>
</template>

<style scoped>
/* 节点依赖详情浮层 */
.node-detail {
  position: absolute;
  top: 40px; left: 10px; z-index: 20;
  min-width: 155px;
  background: rgba(17, 26, 42, 0.96);
  border: 1px solid var(--av-border);
  border-radius: 6px;
  padding: 7px 9px;
  font-size: 9.5px;
  backdrop-filter: blur(4px);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
}
.node-detail-head {
  display: flex; align-items: center; gap: 6px;
  font-weight: 700; font-size: 11px;
  margin-bottom: 4px;
}
.node-detail-status {
  font-size: 8px; color: var(--av-muted-foreground);
  background: rgba(90, 107, 130, 0.15);
  padding: 0 4px; border-radius: 2px;
}
.node-detail-close {
  margin-left: auto; cursor: pointer;
  color: var(--av-muted-foreground);
  font-size: 10px;
}
.node-detail-close:hover { color: var(--av-foreground); }
.node-detail-row {
  display: flex; justify-content: space-between; gap: 10px;
  padding: 1.5px 0; color: var(--av-muted-foreground);
}
.node-detail-row b {
  color: var(--av-foreground);
  font-family: var(--av-font-mono);
  font-size: 9.5px;
}
.node-detail-sec {
  font-size: 8px; color: var(--av-primary);
  margin-top: 4px; letter-spacing: 0.03em;
}
/* 时间步进播放引导（呼吸动画） */
.evo-guide {
  font-size: 8.5px; color: var(--state-warning);
  font-weight: 600; margin-left: 8px;
  padding: 1px 7px;
  border: 1px solid var(--state-warning);
  border-radius: 3px;
  animation: evo-pulse 1.6s ease-in-out infinite;
}
@keyframes evo-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}
</style>
