<script setup>
import { computed } from 'vue'

const props = defineProps({
  kind: { type: String, required: true },
  districts: { type: Array, default: () => [] },
  coverage: { type: Array, default: () => [] },
})
const maxPopulation = computed(() => Math.max(1, ...props.districts.map(d => d.pop)))
const maxGdp = computed(() => Math.max(1, ...props.districts.map(d => d.gdp)))
const axes = ['医疗', '救援', '交通', '避难']
const center = [120, 86]
function point(index, radius) {
  const angle = -Math.PI / 2 + index * Math.PI / 2
  return [center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius]
}
function ring(radius) { return axes.map((_, i) => point(i, radius).join(',')).join(' ') }
const coveragePoints = computed(() => props.coverage.map((value, i) => point(i, 56 * value).join(',')).join(' '))
const labels = [[120, 17], [199, 90], [120, 162], [41, 90]]
</script>

<template>
  <svg v-if="kind === 'bars'" class="overview-chart" viewBox="0 0 340 180" role="img" aria-label="区县人口与 GDP 对比，两个指标分别按各自最大值缩放">
    <g font-size="9" fill="#91a2b7">
      <rect x="115" y="5" width="10" height="5" fill="#00d9ff" /><text x="129" y="11">人口（万）</text>
      <rect x="213" y="5" width="10" height="5" fill="#647d98" /><text x="227" y="11">GDP（亿）</text>
      <path d="M 61 21 V 172 H 328" stroke="#29405b" fill="none" />
      <g v-for="(district, i) in districts" :key="district.name" :transform="`translate(0,${23 + i * (145 / Math.max(districts.length, 1))})`">
        <text x="55" y="8" text-anchor="end">{{ district.name }}</text>
        <rect x="62" y="0" :width="258 * district.pop / maxPopulation" height="5" rx="1" fill="#00d9ff" fill-opacity=".75">
          <title>{{ district.name }}人口 {{ district.pop.toFixed(1) }} 万</title>
        </rect>
        <rect x="62" y="6" :width="258 * district.gdp / maxGdp" height="5" rx="1" fill="#647d98">
          <title>{{ district.name }} GDP {{ district.gdp.toFixed(1) }} 亿</title>
        </rect>
      </g>
    </g>
  </svg>
  <svg v-else class="overview-chart" viewBox="0 0 240 175" role="img" aria-label="四系统独立功能率雷达图">
    <polygon v-for="radius in [14, 28, 42, 56]" :key="radius" :points="ring(radius)" fill="none" stroke="#29405b" />
    <line v-for="(_, i) in axes" :key="i" :x1="center[0]" :y1="center[1]" :x2="point(i, 56)[0]" :y2="point(i, 56)[1]" stroke="#29405b" />
    <polygon :points="coveragePoints" fill="#00d9ff" fill-opacity=".16" stroke="#00d9ff" stroke-width="2" />
    <g v-for="(label, i) in axes" :key="label">
      <text :x="labels[i][0]" :y="labels[i][1]" text-anchor="middle" fill="#91a2b7" font-size="11">{{ label }}</text>
      <circle :cx="point(i, 56 * (coverage[i] || 0))[0]" :cy="point(i, 56 * (coverage[i] || 0))[1]" r="3" fill="#00d9ff">
        <title>{{ label }} {{ ((coverage[i] || 0) * 100).toFixed(1) }}%</title>
      </circle>
    </g>
  </svg>
</template>

<style scoped>
.overview-chart { display:block; width:100%; height:100%; min-height:0; }
</style>
