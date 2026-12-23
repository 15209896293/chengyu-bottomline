<script setup>
import { Hexagon, FileText, BookOpen, CircleHelp } from 'lucide-vue-next'
defineProps({ modeName: String, modeSub: String, modeEn: String, statusTag: String, statusTagType: String, magTag: String, canExport: Boolean })
const emit = defineEmits(['export', 'evidence', 'guide'])
</script>
<template>
  <header class="top-bar">
    <Hexagon :size="25" class="brand-icon" />
    <div class="brand"><strong>城域底线</strong><span>城市地震救援保障推演</span></div>
    <div class="top-page">{{ modeName }}<small>{{ modeSub }}</small></div>
    <div class="top-actions">
      <span class="tag" :class="`tag-${statusTagType || 'accent'}`" role="status">{{ statusTag }}</span>
      <span class="tag tag-accent">{{ magTag }}</span>
      <button class="top-action" data-guide="launcher" @click="emit('guide')"><CircleHelp :size="14" />操作指引</button>
      <button class="top-action" @click="emit('evidence')"><BookOpen :size="14" />分析依据</button>
      <button class="top-action" :disabled="!canExport" @click="emit('export')"><FileText :size="14" />预览报告</button>
    </div>
  </header>
</template>
<style scoped>
.brand-icon{color:var(--av-primary);flex-shrink:0}.brand{display:flex;flex-direction:column;line-height:1.35;white-space:nowrap}.brand strong{font-size:16px;letter-spacing:2px}.brand span{font-size:10px;color:var(--av-muted-foreground)}.top-page{font-weight:600;border-left:1px solid var(--av-border);padding-left:16px;white-space:nowrap}.top-page small{font-size:10px;color:var(--av-muted-foreground);margin-left:10px}.top-actions{display:flex;align-items:center;gap:10px;margin-left:auto}.top-action{display:flex;align-items:center;gap:5px;border:1px solid var(--av-border);background:transparent;color:var(--av-foreground);padding:5px 9px;font-size:11px;cursor:pointer}.top-action:disabled{opacity:.4;cursor:default}.top-action:hover:enabled{border-color:var(--av-primary)}@media(max-width:900px){.top-page,.top-actions>.tag{display:none}.top-actions{gap:5px}.top-bar{padding:0 10px;gap:8px}}
</style>
