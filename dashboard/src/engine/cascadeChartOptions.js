export function createCascadeResponseOption({ magLabels, chartData, thCollapse }) {
  return {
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
  }
}

export function createCascadeEvolutionOption(steps, currentStepIdx) {
  const labels = steps.map(s => s.label)
  const seriesCfg = [
    { key: 'medical', name: '医疗', color: '#FF4444' },
    { key: 'transport', name: '交通', color: '#FFB800' },
    { key: 'rescue', name: '救援', color: '#FF3366' },
    { key: 'shelter', name: '避难', color: '#00FF94' },
  ]

  return {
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
          xAxis: currentStepIdx,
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
  }
}
