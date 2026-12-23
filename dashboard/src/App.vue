<script setup>
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue'
import { RotateCcw, LoaderCircle } from 'lucide-vue-next'
import { useMode } from './composables/useMode.js'
import { useMagnitude } from './composables/useMagnitude.js'
import { useDashboardData } from './composables/useDashboardData.js'
import { useAnalysisTask } from './composables/useAnalysisTask.js'
import { describeScenario } from './engine/analysisModel.js'
import { buildTaskEvidence } from './engine/taskEvidence.js'
import AppShell from './components/shell/AppShell.vue'
import TaskContext from './components/task/TaskContext.vue'
import TaskGuide from './components/task/TaskGuide.vue'
import TaskSummary from './components/task/TaskSummary.vue'
import ResourceCheck from './components/task/ResourceCheck.vue'
import ReportPreview from './components/task/ReportPreview.vue'

const components = {
  1: defineAsyncComponent(() => import('./components/modes/PatternMode.vue')),
  2: defineAsyncComponent(() => import('./components/modes/ThresholdMode.vue')),
  3: defineAsyncComponent(() => import('./components/modes/CascadeMode.vue')),
  4: defineAsyncComponent(() => import('./components/modes/ResilienceMode.vue')),
  5: defineAsyncComponent(() => import('./components/modes/SandboxMode.vue')),
  6: defineAsyncComponent(() => import('./components/modes/ValidationMode.vue')),
  7: defineAsyncComponent(() => import('./components/modes/StressMode.vue')),
}
const { modes, currentMode, mode, switchMode } = useMode()
const { currentMag } = useMagnitude()
const { data, loading, error, reload } = useDashboardData()
const { task, setResourceEvidence, setExplanation } = useAnalysisTask()
const scenario = computed(() => describeScenario(data))
const evidence = computed(() => loading.value || error.value ? null : buildTaskEvidence(data, task))
const guideOpen = ref(false)
const reportOpen = ref(false)
const isCore = computed(() => currentMode.value <= 4)
// Keep the active view alive while another magnitude loads, including playback state.
const coreReadyOnce = ref(false)
watch([loading, error, scenario], () => {
  if (!loading.value && !error.value && scenario.value.valid) coreReadyOnce.value = true
}, { immediate: true })
const statusTag = computed(() => {
  if (!isCore.value) return '高级 · 独立实验快照'
  if (loading.value) return '正在读取情景'
  if (error.value || !scenario.value.valid) return '数据未就绪'
  if (currentMode.value === 1) return '资源与情景快照'
  if (currentMode.value === 4) return '注明假设的措施比较'
  const breached = scenario.value.rows.filter(r => currentMode.value === 2 ? r.base < r.threshold : r.breached)
  return breached.length ? `${breached.map(r=>r.name).join('、')}低于设定阈值` : '未低于设定阈值'
})
const statusType = computed(() => !scenario.value.valid || error.value ? 'yellow' : (currentMode.value === 3 && scenario.value.cityBreached ? 'red' : 'accent'))
async function changeMode(id) {
  guideOpen.value = false
  switchMode(id)
  await nextTick()
  document.querySelector('.task-main')?.scrollTo({ top: 0, behavior: 'instant' })
}
watch(evidence, value => { if (!value) reportOpen.value = false })
function previewReport() { if (evidence.value) reportOpen.value = true }
</script>

<template>
  <AppShell :mode-name="mode.name" :mode-en="mode.en" :mode-sub="mode.sub" :modes="modes" :current-mode="currentMode" :status-tag="statusTag" :status-tag-type="statusType" :mag-tag="isCore ? `M${currentMag.toFixed(1)} 情景` : '独立分析口径'" :can-export="!!evidence" @switch-mode="changeMode" @export="previewReport" @guide="guideOpen = !guideOpen">
    <TaskContext v-if="isCore" :generated-at="data.meta?.generate_time" :epicenter="data.meta?.epicenter" :loading="loading" />
    <div v-if="isCore && loading" class="task-state" role="status"><LoaderCircle class="spin" :size="23" /><strong>正在读取 M{{currentMag.toFixed(1)}} 情景</strong><p>完成后再形成当前情景的分析与建议。</p></div>
    <div v-else-if="isCore && (error || !scenario.valid)" class="task-state state-error" role="alert"><strong>当前情景暂不可用</strong><p>{{error || scenario.warnings.join(' ')}}</p><button @click="reload"><RotateCcw :size="14" />重新读取</button></div>
    <section v-if="!isCore || coreReadyOnce" v-show="!isCore || (!loading && !error && scenario.valid)" class="analysis-stage" :class="{'plan-stage':currentMode === 4 || currentMode === 7, 'advanced-stage':currentMode === 5 || currentMode === 6, 'cascade-stage':currentMode === 3}" :aria-label="`${mode.name}分析视图`">
        <component :is="components[currentMode]" :key="currentMode" />
    </section>
    <template v-if="currentMode === 4 && !loading && !error && scenario.valid">
        <ResourceCheck :magnitude="currentMag" :district="task.district" :evidence="evidence" @evidence="setResourceEvidence" @explanation="setExplanation" />
        <TaskSummary :evidence="evidence" @preview="previewReport" />
    </template>
  </AppShell>
  <TaskGuide :open="guideOpen" :mode-id="currentMode" @close="guideOpen = false" />
  <ReportPreview :open="reportOpen" :evidence="evidence" @close="reportOpen = false" />
</template>

<style scoped>
.analysis-stage {
  display: flex;
  width: 100%;
  height: clamp(610px, calc(100dvh - 145px), 1100px);
  min-width: 0;
  position: relative;
  overflow: visible;
}
.analysis-stage :deep(.mode-root) { width: 100%; min-width: 0; min-height: 0; }
.analysis-stage :deep(.three-col) { min-width: 0; min-height: 0; }
.analysis-stage :deep(.col-center) { min-width: 0; min-height: 0; }
.analysis-stage :deep(.chart-panel) { min-width: 0; min-height: 0; }
.analysis-stage :deep(.chart-body) { min-width: 0; min-height: 0; }
.analysis-stage :deep(.bottom-panels) { grid-template-columns: repeat(2, minmax(0, 1fr)); height: clamp(210px, 25vh, 290px); }
.analysis-stage :deep(.threshold-content) { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.cascade-stage, .plan-stage, .advanced-stage { height: auto; min-height: 0; }
.cascade-stage :deep(.mode-root), .plan-stage :deep(.mode-root), .advanced-stage :deep(.mode-root) { overflow: visible; }
.cascade-stage :deep(.three-col) { height: clamp(520px, calc(100dvh - 205px), 950px); flex: none; }
.cascade-stage :deep(.evo-panel) { height: auto; }
.cascade-stage :deep(.evo-body) { min-height: 245px; }
.task-state { display: flex; flex-direction: column; gap: 12px; align-items: center; justify-content: center; min-height: 300px; border: 1px solid var(--av-border); background: rgba(11,16,24,.6); color: var(--av-muted-foreground); font-size: 12px; }
.task-state strong { font-size: 16px; color: var(--av-foreground); }
.state-error p { max-width: 700px; padding: 0 20px; color: #ffb878; line-height: 1.8; }
.task-state button { display: flex; align-items: center; gap: 8px; background: var(--primary-dim); border: 1px solid var(--primary-border); color: var(--av-primary); padding: 9px 14px; cursor: pointer; font-size: 12px; }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (max-width: 1050px) {
  .analysis-stage { height: auto; min-height: 0; }
  .analysis-stage :deep(.mode-root), .analysis-stage :deep(.threshold-content) { overflow: visible; flex: none; }
  .analysis-stage :deep(.mode-root .three-col) { grid-template-columns: minmax(0, 1fr); height: auto; flex: none; overflow: visible; }
  .analysis-stage :deep(.col-center) { order: -1; overflow: visible; }
  .analysis-stage :deep(.col-panel) { max-height: none; }
  .analysis-stage :deep(.map-container) { height: 360px; min-height: 360px; flex: none; }
  .analysis-stage :deep(.bottom-panels) { height: 230px; }
  .cascade-stage :deep(.evo-body) { grid-template-columns: minmax(0, 1fr); }
  .cascade-stage :deep(.evo-chart-wrap) { height: 240px; }
}
@media (max-width: 600px) {
  .analysis-stage :deep(.bottom-panels) { height: auto; grid-template-columns: minmax(0, 1fr); }
  .analysis-stage :deep(.chart-panel) { height: 230px; }
}
</style>
