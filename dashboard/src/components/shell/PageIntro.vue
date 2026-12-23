<script setup>
import { ArrowRight, HelpCircle } from 'lucide-vue-next'
defineProps({question:String,action:String,meaning:String,nextLabel:String,nextDisabled:Boolean})
const emit=defineEmits(['next'])
</script>
<template>
  <section class="page-intro">
    <div class="intro-content"><div class="intro-label"><HelpCircle :size="12" />本页任务</div><h2>{{question}}</h2><p>{{action}}</p><p class="intro-meaning">{{meaning}}</p></div>
    <button class="intro-next" :disabled="nextDisabled" @click="emit('next')">{{nextLabel}}<ArrowRight :size="15" /></button>
  </section>
</template>
<style scoped>
.page-intro{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:18px 20px;background:linear-gradient(100deg,rgba(0,217,255,.055),rgba(17,26,42,.4));border:1px solid var(--av-border);border-left:3px solid var(--av-primary);flex-shrink:0}.intro-label{display:flex;align-items:center;gap:5px;font-size:10px;color:var(--av-primary);margin-bottom:5px}.page-intro h2{font-size:17px;font-weight:600;color:var(--av-foreground);margin:0 0 6px}.page-intro p{font-size:12px;color:#a6b4c7;line-height:1.75;margin:0}.page-intro .intro-meaning{font-size:10px;color:var(--av-muted-foreground);margin-top:3px}.intro-next{display:flex;align-items:center;justify-content:center;gap:9px;background:rgba(0,217,255,.11);border:1px solid var(--primary-border);color:var(--av-primary);padding:11px 16px;font-size:12px;white-space:nowrap;cursor:pointer}.intro-next:hover:enabled{background:rgba(0,217,255,.2)}.intro-next:disabled{opacity:.4;cursor:default}@media(max-width:800px){.page-intro{align-items:flex-start;padding:14px;flex-direction:column;gap:10px}.page-intro h2{font-size:15px}.intro-next{align-self:flex-end}}
</style>
