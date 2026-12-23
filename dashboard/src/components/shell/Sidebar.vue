<script setup>
import { LayoutGrid, Activity, GitBranch, ShieldCheck, FlaskConical, CheckCircle2, Gauge } from 'lucide-vue-next'
defineProps({ modes: Array, currentMode: Number })
const emit = defineEmits(['switch'])
const iconMap = {'layout-grid':LayoutGrid,activity:Activity,'git-branch':GitBranch,'shield-check':ShieldCheck,'flask-conical':FlaskConical,'check-circle':CheckCircle2,gauge:Gauge}
</script>
<template>
  <nav class="sidebar task-sidebar" aria-label="分析导航">
    <template v-for="group in ['核心','高级']" :key="group">
      <div class="nav-group">{{ group === '核心' ? '推演任务' : '高级分析' }}</div>
      <button v-for="m in modes.filter(x => x.group === group)" :key="m.id" class="task-nav-item" :class="{active:currentMode === m.id}" :aria-current="currentMode === m.id ? 'page' : undefined" :aria-label="`${m.name}：${m.sub}`" :title="`${m.name}：${m.sub}`" @click="emit('switch',m.id)">
        <component :is="iconMap[m.icon]" :size="17" />
        <span>{{ m.name }}<small>{{ m.sub }}</small></span>
      </button>
    </template>
    <div class="nav-note">情景推演<br>数据与假设可追溯</div>
  </nav>
</template>
<style scoped>
.task-sidebar{width:174px;align-items:stretch;padding:12px 8px;gap:5px;overflow-y:auto}.nav-group{font-size:10px;color:var(--av-muted-foreground);padding:8px 10px;letter-spacing:1px}.task-nav-item{display:flex;align-items:center;gap:10px;text-align:left;padding:11px 9px;border:1px solid transparent;background:transparent;color:var(--av-muted-foreground);cursor:pointer;min-height:56px}.task-nav-item span{font-size:12px;font-weight:600}.task-nav-item small{display:block;font-size:9px;font-weight:400;opacity:.75;margin-top:3px}.task-nav-item:hover,.task-nav-item.active{background:rgba(0,217,255,.06);border-color:var(--primary-border);color:var(--av-primary)}.nav-note{margin-top:auto;padding:22px 10px 8px;font-size:10px;line-height:1.9;color:var(--av-muted-foreground)}@media(max-width:900px){.task-sidebar{width:56px;padding:8px 4px}.task-nav-item{justify-content:center;min-height:45px;padding:8px}.task-nav-item span,.nav-note{display:none}.nav-group{font-size:8px;padding:6px 0;text-align:center}}
</style>
