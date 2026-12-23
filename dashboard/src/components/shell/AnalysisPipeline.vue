<script setup>
import { ArrowRight } from 'lucide-vue-next'
defineProps({modes:Array,currentMode:Number})
const emit = defineEmits(['switch'])
</script>
<template>
  <nav class="pipeline" aria-label="四步推演流程">
    <span class="pipeline-label">一次推演</span>
    <template v-for="(m,i) in modes.filter(x=>x.group === '核心')" :key="m.id">
      <ArrowRight v-if="i" :size="12" class="pipeline-arrow" />
      <button class="pipeline-step" :class="{active:currentMode === m.id}" @click="emit('switch',m.id)"><span class="pipeline-idx">0{{m.id}}</span>{{m.name}}</button>
    </template>
    <span v-if="currentMode > 4" class="advanced-context">正在查看高级分析 · <button @click="emit('switch',4)">返回任务</button></span>
  </nav>
</template>
<style scoped>
.pipeline{display:flex;align-items:center;gap:12px;padding:9px 18px;border-bottom:1px solid var(--av-border);background:rgba(11,16,24,.65);overflow-x:auto;white-space:nowrap;flex-shrink:0}.pipeline-label{font-size:10px;color:var(--av-muted-foreground);margin-right:10px}.pipeline-step{display:flex;align-items:center;gap:8px;padding:6px 13px;background:transparent;border:1px solid transparent;color:var(--av-muted-foreground);font-size:12px;cursor:pointer}.pipeline-step.active{background:var(--primary-dim);color:var(--av-primary);border-color:var(--primary-border)}.pipeline-idx{font-family:var(--av-font-mono);font-size:10px;opacity:.6}.pipeline-arrow{color:var(--av-muted-foreground);flex-shrink:0}.advanced-context{margin-left:auto;font-size:10px;color:var(--av-muted-foreground)}.advanced-context button{color:var(--av-primary);border:0;background:none;cursor:pointer}@media(max-width:700px){.pipeline{gap:4px;padding:7px 8px}.pipeline-label{display:none}.pipeline-step{padding:5px 7px;font-size:11px}.advanced-context{display:none}}
</style>
