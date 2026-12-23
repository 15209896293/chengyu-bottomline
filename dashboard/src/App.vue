<script setup>
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue'
import { ArrowRight, RotateCcw, LoaderCircle } from 'lucide-vue-next'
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
    <template v-else>
      <section class="analysis-stage" :class="{'plan-stage':currentMode === 4 || currentMode === 7, 'advanced-stage':currentMode === 5 || currentMode === 6}" :aria-label="`${mode.name}分析视图`">
        <component :is="components[currentMode]" :key="currentMode" />
      </section>
      <template v-if="currentMode === 4">
        <ResourceCheck :magnitude="currentMag" :district="task.district" :evidence="evidence" @evidence="setResourceEvidence" @explanation="setExplanation" />
        <TaskSummary :evidence="evidence" @preview="previewReport" />
      </template>
      <footer class="task-footer"><span>{{mode.meaning}}</span><button :disabled="isCore && !scenario.valid" @click="changeMode(mode.nextId)">{{mode.next}}<ArrowRight :size="14" /></button></footer>
    </template>
  </AppShell>
  <TaskGuide :open="guideOpen" :mode-id="currentMode" @close="guideOpen = false" />
  <ReportPreview :open="reportOpen" :evidence="evidence" @close="reportOpen = false" />
</template>

<style scoped>
.analysis-stage{display:flex;width:100%;height:calc(100dvh - 195px);min-height:500px;position:relative;overflow:hidden;border-bottom:1px solid var(--av-border)}.analysis-stage :deep(.mode-root){width:100%}.plan-stage,.advanced-stage{height:auto;min-height:0;overflow:visible}.plan-stage :deep(.mode-root){overflow:visible}.task-state{display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center;min-height:300px;border:1px solid var(--av-border);background:rgba(11,16,24,.6);color:var(--av-muted-foreground);font-size:12px}.task-state strong{font-size:16px;color:var(--av-foreground)}.state-error p{max-width:700px;padding:0 20px;color:#ffb878;line-height:1.8}.task-state button,.task-footer button{display:flex;align-items:center;gap:8px;background:var(--primary-dim);border:1px solid var(--primary-border);color:var(--av-primary);padding:9px 14px;cursor:pointer;font-size:12px}.task-footer{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:10px 0}.task-footer span{color:var(--av-muted-foreground);font-size:11px;line-height:1.7}.task-footer button{white-space:nowrap}.task-footer button:disabled{opacity:.4;cursor:default}.spin{animation:spin 1s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}@media(max-width:800px){.analysis-stage{height:720px;min-width:0;overflow-x:auto}.analysis-stage :deep(.three-col){grid-template-columns:190px minmax(290px,1fr) 190px}.task-footer{align-items:flex-end;flex-direction:column}.plan-stage,.advanced-stage{height:auto}}
</style>
