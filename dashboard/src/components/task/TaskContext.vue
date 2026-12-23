<script setup>
import { useMagnitude } from '../../composables/useMagnitude.js'
import { useAnalysisTask } from '../../composables/useAnalysisTask.js'

defineProps({ generatedAt: String, epicenter: Object, loading: Boolean })
const { currentMag, magnitudes, setMagnitude } = useMagnitude()
const { task, setDistrict } = useAnalysisTask()
const districts = ['庐阳区','瑶海区','蜀山区','包河区','长丰县','肥东县','肥西县','庐江县','巢湖市']
</script>

<template>
  <section class="task-context" aria-label="当前分析条件">
    <label data-guide="scope"><span>关注范围</span><select aria-label="关注范围" :value="task.district" @change="setDistrict($event.target.value)"><option value="">合肥全市</option><option v-for="d in districts" :key="d">{{d}}</option></select></label>
    <label data-guide="magnitude"><span>地震情景</span><select aria-label="设定震级" :value="currentMag" @change="setMagnitude(Number($event.target.value))"><option v-for="m in magnitudes" :key="m" :value="m">M{{m.toFixed(1)}}</option></select></label>
    <div class="context-meta">预设震源 · 郯庐断裂带合肥段 <span v-if="epicenter">{{epicenter.lng}}°E / {{epicenter.lat}}°N</span></div>
    <div class="context-meta">情景快照 {{ loading ? '读取中' : generatedAt?.slice(0,10) || '时间未记录' }}</div>
    <details class="scope-info"><summary>口径说明</summary><p>区县选择用于地图聚焦与资源查询；功能率仍按合肥全市模型计算。结果为随包预计算情景，措施比较为注明假设的试算。</p></details>
  </section>
</template>

<style scoped>
.task-context{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:8px 12px;border:1px solid var(--av-border);background:rgba(11,16,24,.65);min-height:56px}.task-context label{display:flex;align-items:center;gap:7px;white-space:nowrap}.task-context label>span{font-size:10px;color:var(--av-muted-foreground)}.task-context select{background:#101e30;border:1px solid #273a51;padding:6px 24px 6px 8px;color:var(--av-foreground);font-size:12px;min-width:106px}.context-meta{font-size:10px;color:#91a3b9}.context-meta span{margin-left:8px;color:var(--av-muted-foreground);font-family:var(--av-font-mono)}.scope-info{position:relative;margin-left:auto;font-size:10px;color:var(--av-primary);z-index:8}.scope-info summary{cursor:pointer;white-space:nowrap}.scope-info p{position:absolute;right:0;top:100%;width:min(350px,80vw);padding:12px;background:#0d1b2c;border:1px solid var(--av-border);box-shadow:0 12px 24px #0009;line-height:1.7;color:#afbed0}@media(max-width:1000px){.context-meta{display:none}.scope-info{margin-left:0}}@media(max-width:560px){.task-context{gap:8px;padding:8px}.task-context label{gap:4px}.task-context select{min-width:90px;padding-right:12px}.scope-info{font-size:10px}}
</style>
