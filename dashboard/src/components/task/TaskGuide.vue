<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
const props = defineProps({ open: Boolean, modeId: Number })
const emit = defineEmits(['close'])
const index = ref(0)
const rect = ref(null)
const guides = {
  1: [
    ['[data-guide="scope"]','选关注范围','区县用于地图聚焦与资源查询；全市功能率不会随区县选择重算。'],
    ['.analysis-stage .map-toolbar','查看资源位置','点击地图查看设施与模拟受阻路段。点位只说明位置，不说明灾后可用能力。'],
    ['.task-footer button','进入地震情景','认识现有资源后，设定一次震级，查看保障环节承压情况。'],
  ],
  2: [
    ['[data-guide="magnitude"]','设定震级','切换预计算地震情景。当前数值是模型快照，不是实时灾情。'],
    ['.analysis-stage .three-col > .col-panel:first-child','比较功能率与阈值','逐项查看医疗、交通、救援和避难。低于阈值表示模型中的保障不足。'],
    ['.task-footer button','继续追问原因','下一步看系统依赖怎样进一步折减功能率。'],
  ],
  3: [
    ['.network-graph','点选系统','沿箭头查看设定依赖，比较独立受损与考虑依赖后的结果。箭头不是观测到的传播时间。'],
    ['.task-footer button','转向准备方案','找出保障短板后，进入同一情景下的措施比较。'],
  ],
  4: [
    ['.control-panel','设定讨论条件','设预算与比较目标，再选择措施包。预算用于筛选固定方案，并非逐路段优化。'],
    ['.impact-panel','看前后差异','比较措施前后功能率和阈值。效果是一阶假设试算，不是真实实施收益。'],
    ['.resource-check','核查可用资源','若已配置高德服务，可核查候选医院与日常路线；震后可用性仍需现场确认。'],
    ['.task-summary','带走待核查事项','先在报告预览中检查内容，再复制或下载。'],
  ],
  5: [['.slider-groups','改变一个参数','拖动滑块观察局部一阶近似；这不会重跑完整算法或改写主任务。'],['.panel-tornado','看敏感方向','图中是单参数扰动结果。其余图来自独立预计算实验快照。']],
  6: [['.analysis-stage','核对证据范围','查看历史烈度对照与数据限制。局部对照不代表整条救援决策链已真实验证。']],
  7: [['.analysis-cards','检查更不利假设','本页使用独立的连续扫描口径，不能把数值直接接到四步主任务。']],
}
const steps = computed(() => guides[props.modeId] || [])
const step = computed(() => steps.value[index.value])
const bubbleStyle = computed(() => {
  if (!rect.value) return { top: '100px', left: '16px' }
  const r = rect.value
  if (r.height > 250) return { top: `${Math.max(100, r.top + 12)}px`, left: `${Math.max(12, Math.min(innerWidth - 352, r.left + r.width - 352))}px` }
  return { top: `${r.bottom + 190 > innerHeight ? Math.max(12, r.top - 190) : r.bottom + 12}px`, left: `${Math.max(12, Math.min(innerWidth - 352, r.left))}px` }
})
function updateRect() {
  if (!props.open || !step.value) return
  const element = document.querySelector(step.value[0]) || document.querySelector('.analysis-stage')
  if (element) { const r = element.getBoundingClientRect(); rect.value = { top:r.top,left:r.left,width:r.width,height:r.height,bottom:r.bottom } }
}
async function focusStep() {
  await nextTick()
  document.querySelector(step.value?.[0])?.scrollIntoView({ block:'nearest', inline:'nearest', behavior:'smooth' })
  updateRect()
  setTimeout(updateRect, 260)
}
function close() { emit('close') }
function next() { if (index.value < steps.value.length - 1) index.value++; else close() }
function onKey(event) { if (props.open && event.key === 'Escape') close() }
watch(() => [props.open, props.modeId, index.value], ([open, mode], old) => {
  if (!open) { rect.value = null; return }
  if (old && old[1] !== mode) { index.value = 0; return }
  focusStep()
}, { immediate:true })
window.addEventListener('resize',updateRect)
document.addEventListener('scroll',updateRect,true)
window.addEventListener('keydown',onKey)
onBeforeUnmount(() => { window.removeEventListener('resize',updateRect); document.removeEventListener('scroll',updateRect,true); window.removeEventListener('keydown',onKey) })
</script>
<template>
  <div v-if="open && step" class="guide-layer" aria-live="polite">
    <div v-if="rect" class="guide-outline" :style="{top:`${rect.top-4}px`,left:`${rect.left-4}px`,width:`${rect.width+8}px`,height:`${rect.height+8}px`}" aria-hidden="true"></div>
    <aside class="guide-bubble" :style="bubbleStyle" aria-label="操作指引">
      <div class="guide-head"><span>操作指引 · {{index+1}} / {{steps.length}}</span><button type="button" aria-label="关闭指引" @click="close">×</button></div>
      <h2>{{step[1]}}</h2><p>{{step[2]}}</p>
      <div class="guide-actions"><button type="button" :disabled="index===0" @click="index--">上一步</button><button type="button" @click="next">{{index===steps.length-1?'完成':'下一步'}}</button></div>
    </aside>
  </div>
</template>
<style scoped>
.guide-layer{position:fixed;inset:0;z-index:100;pointer-events:none}.guide-outline{position:fixed;border:2px solid #00d9ff;border-radius:5px;box-shadow:0 0 0 4px #00d9ff25,0 0 20px #00d9ff80;pointer-events:none}.guide-bubble{position:fixed;box-sizing:border-box;width:min(340px,calc(100vw - 24px));min-width:250px;padding:14px 16px;background:#102139;border:1px solid #00b8e6;box-shadow:0 15px 40px #000c;color:#dceaf7;pointer-events:auto}.guide-head,.guide-actions{display:flex;align-items:center;justify-content:space-between;gap:8px}.guide-head{font-size:11px;color:#00d9ff}.guide-head button{font-size:20px;line-height:1;border:0;background:none;color:#dceaf7;cursor:pointer}.guide-bubble h2{font-size:15px;margin:12px 0 5px}.guide-bubble p{font-size:12px;line-height:1.7;color:#b9c9da;margin:0 0 16px}.guide-actions{justify-content:flex-end}.guide-actions button{background:#0c2d43;border:1px solid #28617a;color:#dceaf7;padding:7px 12px;cursor:pointer}.guide-actions button:last-child{background:#00bfea;color:#061722;border-color:#00bfea}.guide-actions button:disabled{opacity:.45;cursor:default}
</style>
