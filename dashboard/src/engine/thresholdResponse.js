export function buildThresholdResponseOption(magnitudes, rows, selectedIndex) {
  const idx = selectedIndex
  const magLabels = magnitudes.map(m => 'M' + m.toFixed(1))
  const chartData = magnitudes.map(mag => rows.find(row => row.mag === mag) ?? null)
  return {
    grid: { left: 38, right: 18, top: 28, bottom: 25 },
    legend: {
      top: 0,
      textStyle: { color: '#5A6B82', fontSize: 9 },
      itemWidth: 10, itemHeight: 2,
      data: ['医疗', '救援', '交通', '避难']
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#0B1018',
      borderColor: '#1B2640',
      textStyle: { color: '#DCE6F0', fontSize: 10 },
      formatter: (params) => {
        let html = '<div style="color:#00D9FF;font-weight:600;margin-bottom:2px;">' + params[0].axisValue + '</div>'
        params.forEach(p => {
          html += '<div>' + p.marker + ' ' + p.seriesName + ': ' + (typeof p.value === 'number' ? p.value.toFixed(1) + '%' : '未读取') + '</div>'
        })
        return html
      }
    },
    xAxis: {
      type: 'category',
      data: magLabels,
      axisLine: { lineStyle: { color: '#1E3A5F' } },
      axisLabel: { color: '#5A6B82', fontSize: 9 },
      axisTick: { show: false }
    },
    yAxis: {
      type: 'value',
      min: 0, max: 105,
      axisLine: { show: false },
      axisLabel: { color: '#5A6B82', fontSize: 9, formatter: '{value}%' },
      splitLine: { lineStyle: { color: '#1E3A5F' } }
    },
    series: [
      {
        name: '医疗', type: 'line', smooth: true,
        data: chartData.map(d => d?.medical == null ? null : +(d.medical * 100).toFixed(1)),
        lineStyle: { color: '#FF4444', width: 2 },
        itemStyle: { color: '#FF4444' },
        symbol: 'circle',
        symbolSize: (val, params) => params.dataIndex === idx ? 8 : 5
      },
      {
        name: '救援', type: 'line', smooth: true,
        data: chartData.map(d => d?.rescue == null ? null : +(d.rescue * 100).toFixed(1)),
        lineStyle: { color: '#FF3366', width: 2 },
        itemStyle: { color: '#FF3366' },
        symbol: 'circle',
        symbolSize: (val, params) => params.dataIndex === idx ? 8 : 5
      },
      {
        name: '交通', type: 'line', smooth: true,
        data: chartData.map(d => d?.transport == null ? null : +(d.transport * 100).toFixed(1)),
        lineStyle: { color: '#FFB800', width: 2 },
        itemStyle: { color: '#FFB800' },
        symbol: 'circle',
        symbolSize: (val, params) => params.dataIndex === idx ? 8 : 5
      },
      {
        name: '避难', type: 'line', smooth: true,
        data: chartData.map(d => {
          if (d?.shelter == null) return null
          const v = d.shelter
          return +(Math.min(v, 1.0) * 100).toFixed(1)
        }),
        lineStyle: { color: '#00FF94', width: 2 },
        itemStyle: { color: '#00FF94' },
        symbol: 'circle',
        symbolSize: (val, params) => params.dataIndex === idx ? 8 : 5,
        markLine: {
          silent: true,
          symbol: ['none', 'none'],
          data: [
            {
              yAxis: 30,
              lineStyle: { color: '#FF4444', type: 'dashed', width: 1, opacity: 0.5 },
              label: { show: true, formatter: '医/避30%参考', color: '#FF4444', fontSize: 8, position: 'end' }
            },
            {
              xAxis: idx,
              lineStyle: { color: '#00D9FF', type: 'dashed', width: 1, opacity: 0.4 }
            }
          ]
        }
      }
    ]
  }
}
