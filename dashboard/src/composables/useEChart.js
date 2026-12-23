import { onBeforeUnmount, watch } from 'vue'
import echarts from '../engine/echartsSetup.js'

// Keep an instance tied to its rendered element, including conditional views.
export function useEChart(element, getOption, { notMerge = true } = {}) {
  let chart = null
  let observer = null

  function dispose() {
    observer?.disconnect()
    observer = null
    chart?.dispose()
    chart = null
  }

  function update() {
    if (!chart) return
    const option = getOption()
    if (option) chart.setOption(option, { notMerge })
    else chart.clear()
  }

  watch(element, target => {
    dispose()
    if (!target) return
    chart = echarts.init(target, null, {
      width: target.clientWidth || 300,
      height: target.clientHeight || 150,
    })
    update()
    observer = new ResizeObserver(() => chart?.resize())
    observer.observe(target)
  }, { flush: 'post', immediate: true })

  watch(getOption, update, { flush: 'post' })
  onBeforeUnmount(dispose)
}
