// ==================== TORNADO CHART ====================
export function buildTornadoOption(tornado, activeParam, chartWidth = 600) {
  if (!tornado?.length) return null
  const base = tornado[0].base_resilience
  const activeIdx = activeParam ? tornado.findIndex(t => t.param === activeParam) : -1
  const values = [base, ...tornado.flatMap(t => [t.low_resilience, t.high_resilience])]
  const span = Math.max(...values) - Math.min(...values)
  const padding = Math.max(span * .12, .015)
  const compact = (chartWidth || 600) < 570
  const barSeries = (name, low) => ({
    name, type: 'custom',
    renderItem(params, api) {
      const start = api.coord([api.value(1), api.value(0)])
      const end = api.coord([api.value(2), api.value(0)])
      const active = params.dataIndex === activeIdx
      const color = low ? (active ? '#FF91A7' : '#FF607F') : (active ? '#68F2C0' : '#00D9A0')
      const height = Math.min(13, api.size([0, 1])[1] * .28)
      return {
        type: 'rect',
        shape: { x: Math.min(start[0], end[0]), y: start[1] + (low ? -height - 1 : 1), width: Math.max(Math.abs(end[0] - start[0]), 1.5), height },
        style: { fill: color, opacity: active ? 1 : .8, stroke: active ? '#DCE6F0' : color, lineWidth: active ? 1 : 0 },
      }
    },
    encode: { x: [1, 2], y: 0 },
    data: tornado.map((t, index) => [index, base, low ? t.low_resilience : t.high_resilience]),
  })
  return {
    animationDurationUpdate: 180,
    backgroundColor: 'transparent',
    grid: { left: compact ? 108 : 138, right: 22, top: 20, bottom: 42 },
    xAxis: {
      type: 'value', min: Math.max(0, Math.min(...values) - padding), max: Math.min(1, Math.max(...values) + padding),
      axisLine: { lineStyle: { color: '#26394F' } }, axisLabel: { color: '#91A2B7', fontSize: 10, formatter: v => v.toFixed(2) },
      splitLine: { lineStyle: { color: '#1B2B40', type: 'dashed' } },
      name: '韧性指数', nameLocation: 'middle', nameGap: 28, nameTextStyle: { color: '#71849B', fontSize: 10 },
    },
    yAxis: {
      type: 'category', data: tornado.map(t => t.label), inverse: true,
      axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { formatter: (value, index) => index === activeIdx ? `{a|${value}}` : `{n|${value}}`,
        rich: { a: { color: '#00D9FF', fontSize: compact ? 10 : 11, fontWeight: 'bold' }, n: { color: '#B8C7D9', fontSize: compact ? 9 : 10 } } },
    },
    series: [
      barSeries('参数取低值', true), barSeries('参数取高值', false),
      { name: '基准线', type: 'line', data: tornado.map((_, i) => [base, i]), symbol: 'none', lineStyle: { color: '#00D9FF', width: 1.5, type: 'dashed' }, silent: true },
    ],
    tooltip: { trigger: 'item', backgroundColor: '#101D2D', borderColor: '#26394F', textStyle: { color: '#DCE6F0', fontSize: 11 }, formatter: p => {
      const t = tornado[p.dataIndex]
      return t ? `<b>${t.label}</b><br/>参数取低值 ${t.low.toFixed(3)} → 指数 ${t.low_resilience.toFixed(4)}<br/>参数取高值 ${t.high.toFixed(3)} → 指数 ${t.high_resilience.toFixed(4)}<br/>基准指数 ${base.toFixed(4)}` : ''
    } },
  }
}


// ==================== CONFIDENCE INTERVAL CHART ====================
export function buildConfidenceOption(ci) {
  if (!ci) return null

  return {
    backgroundColor: 'transparent',
    grid: { left: 60, right: 60, top: 30, bottom: 40 },
    xAxis: {
      type: 'category',
      data: ci.map(s => s.name),
      axisLine: { lineStyle: { color: '#1B2640' } },
      axisLabel: { color: '#DCE6F0', fontSize: 13 },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 1,
      axisLine: { lineStyle: { color: '#1B2640' } },
      axisLabel: { color: '#5A6B82', fontSize: 11, formatter: '{value}' },
      splitLine: { lineStyle: { color: '#0B1018' } },
      name: '功能率',
      nameLocation: 'middle',
      nameGap: 35,
      nameTextStyle: { color: '#5A6B82', fontSize: 11 },
    },
    series: [
      {
        name: 'P5-P95 置信区间',
        type: 'custom',
        renderItem: (params, api) => {
          const p5 = api.coord([api.value(0), api.value(1)])
          const p95 = api.coord([api.value(0), api.value(2)])
          const mean = api.coord([api.value(0), api.value(3)])
          const color = ci[params.dataIndex]?.color || ['#00D9FF', '#FFB800', '#FF607F', '#00D9A0'][params.dataIndex % 4]
          return {
            type: 'group',
            children: [
              { type: 'rect', shape: { x: p5[0] - 15, y: p95[1], width: 30, height: p5[1] - p95[1] },
                style: { fill: color, opacity: 0.2 } },
              { type: 'line', shape: { x1: p5[0] - 15, y1: p95[1], x2: p5[0] + 15, y2: p95[1] },
                style: { stroke: color, lineWidth: 2 } },
              { type: 'line', shape: { x1: p5[0] - 15, y1: p5[1], x2: p5[0] + 15, y2: p5[1] },
                style: { stroke: color, lineWidth: 2 } },
              { type: 'line', shape: { x1: p5[0], y1: p95[1], x2: p5[0], y2: p5[1] },
                style: { stroke: color, lineWidth: 1, opacity: 0.5 } },
              { type: 'circle', shape: { cx: mean[0], cy: mean[1], r: 5 },
                style: { fill: color } },
            ],
          }
        },
        encode: { x: 0, y: [1, 2, 3] },
        data: ci.map((s, i) => ({
          value: [i, s.p5, s.p95, s.mean],
          itemStyle: { color: s.color },
        })),
      },
    ],
    tooltip: {
      trigger: 'item',
      formatter: (p) => {
        const s = ci[p.dataIndex]
        if (!s) return ''
        return `<b>${s.name}系统</b><br/>` +
               `均值: ${s.mean.toFixed(4)}<br/>` +
               `标准差: ${s.std.toFixed(4)}<br/>` +
               `90% CI: [${s.p5.toFixed(4)}, ${s.p95.toFixed(4)}]`
      },
    },
  }
}


// ==================== COLLAPSE PROBABILITY CHART ====================
export function buildCollapseOption(sensitivity, globalReport, currentMag, magnitudes) {

  let probs = {}
  if (globalReport?.monte_carlo?.collapse_probabilities) {
    probs = globalReport.monte_carlo.collapse_probabilities
  } else if (sensitivity) {
    const mk = `M${currentMag.toFixed(1)}`
    probs[mk] = sensitivity.collapse_probability
  }

  const mags = magnitudes.map(m => `M${m.toFixed(1)}`)
  const values = magnitudes.map(m => {
    const key = `M${m.toFixed(1)}`
    return probs[key] || 0
  })

  return {
    backgroundColor: 'transparent',
    grid: { left: 60, right: 30, top: 30, bottom: 40 },
    xAxis: {
      type: 'category',
      data: mags,
      axisLine: { lineStyle: { color: '#1B2640' } },
      axisLabel: { color: '#5A6B82', fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 1,
      axisLine: { lineStyle: { color: '#1B2640' } },
      axisLabel: { color: '#5A6B82', fontSize: 11, formatter: value => `${Math.round(value * 100)}%` },
      splitLine: { lineStyle: { color: '#0B1018' } },
    },
    series: [{
      type: 'bar',
      data: values.map(v => ({
        value: v,
        itemStyle: {
          color: v > 0.95 ? '#FF4444' : v > 0.5 ? '#FFB800' : '#00FF94',
          borderRadius: [4, 4, 0, 0],
        }
      })),
      barWidth: '50%',
      label: {
        show: true,
        position: 'top',
        color: '#DCE6F0',
        fontSize: 11,
        formatter: (p) => `${(p.value * 100).toFixed(1)}%`,
      },
    }],
    tooltip: {
      trigger: 'item',
      formatter: (p) => `${p.name}<br/>崩溃概率: ${(p.value * 100).toFixed(1)}%`,
    },
  }
}


// ==================== DISTRIBUTION CHART ====================
export function buildDistributionOption(sensitivity, globalReport) {

  let dist = null
  if (globalReport?.monte_carlo?.threshold_magnitude_distribution) {
    dist = globalReport.monte_carlo.threshold_magnitude_distribution
  } else if (sensitivity?.threshold_distribution) {
    dist = sensitivity.threshold_distribution
  }

  if (!dist) return null

  // 从 values 构建直方图
  const values = dist.values || []
  const bins = {}
  for (const v of values) {
    const key = `M${v.toFixed(1)}`
    bins[key] = (bins[key] || 0) + 1
  }
  const sortedKeys = Object.keys(bins).sort((a, b) => {
    return parseFloat(a.slice(1)) - parseFloat(b.slice(1))
  })

  return {
    backgroundColor: 'transparent',
    grid: { left: 60, right: 30, top: 30, bottom: 40 },
    xAxis: {
      type: 'category',
      data: sortedKeys,
      axisLine: { lineStyle: { color: '#1B2640' } },
      axisLabel: { color: '#5A6B82', fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      axisLine: { lineStyle: { color: '#1B2640' } },
      axisLabel: { color: '#5A6B82', fontSize: 11 },
      splitLine: { lineStyle: { color: '#0B1018' } },
      name: '频次',
      nameLocation: 'middle',
      nameGap: 35,
      nameTextStyle: { color: '#5A6B82', fontSize: 11 },
    },
    series: [{
      type: 'bar',
      data: sortedKeys.map(k => ({
        value: bins[k],
        itemStyle: {
          color: '#5A6B82',
          borderRadius: [4, 4, 0, 0],
        }
      })),
      barWidth: '60%',
      markLine: {
        data: [
          { xAxis: `M${dist.median.toFixed(1)}`, label: { formatter: '中位数', color: '#00D9FF' },
            lineStyle: { color: '#00D9FF', width: 2, type: 'dashed' } },
        ],
      },
    }],
    tooltip: {
      trigger: 'item',
      formatter: (p) => `${p.name}<br/>频次: ${p.value}`,
    },
  }
}
