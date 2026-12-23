<script setup>
import { Download, FileText } from 'lucide-vue-next'
defineProps({ evidence: Object })
const emit = defineEmits(['preview'])
</script>
<template>
  <section class="task-summary" aria-label="本次推演摘要">
    <div class="summary-heading"><h2><FileText :size="17" />本次推演摘要</h2><button :disabled="!evidence" @click="emit('preview')"><Download :size="14" />预览与导出报告</button></div>
    <p v-if="!evidence" role="status">当前情景数据未就绪，暂不能生成建议或导出。</p>
    <template v-else>
      <div class="summary-grid"><article><span>发现</span><h3>{{evidence.findingText}}</h3><p>M{{evidence.scenario.magnitude.toFixed(1)}} · {{evidence.scenario.scope}}模型 · 关注{{evidence.scenario.focus}}</p></article><article><span>建议与取舍</span><p>{{evidence.comparison.reason}}</p></article><article><span>需要核实</span><p>道路实际条件、医院接诊能力、干预效果与费用。在线资源与算路证据应在核查后采用。</p></article></div>
      <details><summary>查看数字依据、方法与适用条件</summary><table><thead><tr><th>系统</th><th>独立功能率</th><th>依赖折减后</th><th>设定阈值</th></tr></thead><tbody><tr v-for="r in evidence.findings" :key="r.key"><th>{{r.name}}</th><td>{{(r.base*100).toFixed(2)}}%</td><td :class="{breach:r.breached}">{{(r.after*100).toFixed(2)}}%</td><td>{{(r.threshold*100).toFixed(0)}}%</td></tr></tbody></table><p>{{evidence.model.method}} · {{evidence.model.version}} · {{evidence.scenario.snapshotDate}}</p><ul><li v-for="x in evidence.comparison.assumptions" :key="x">{{x}}</li><li v-for="x in evidence.limitations" :key="x">{{x}}</li></ul></details>
    </template>
  </section>
</template>
<style scoped>
.task-summary{padding:22px;border:1px solid var(--primary-border);background:linear-gradient(120deg,rgba(0,217,255,.035),#0b1320)}.summary-heading{display:flex;justify-content:space-between;gap:15px;align-items:center;margin-bottom:20px}.summary-heading h2{display:flex;align-items:center;gap:9px;font-size:16px}.summary-heading button{display:flex;align-items:center;gap:8px;padding:9px 13px;background:var(--primary-dim);color:var(--av-primary);border:1px solid var(--primary-border);cursor:pointer;font-size:11px}.summary-heading button:disabled{opacity:.4;cursor:default}.summary-grid{display:grid;grid-template-columns:1fr 1.2fr 1fr;gap:25px}.summary-grid article>span{font-size:10px;color:var(--av-primary);letter-spacing:1px}.summary-grid h3{font-size:14px;line-height:1.8;font-weight:500;margin:8px 0}.summary-grid p{font-size:12px;line-height:1.9;color:#a8b6c9;margin-top:8px}details{margin-top:20px;border-top:1px solid var(--av-border);padding-top:12px;font-size:11px;color:var(--av-muted-foreground)}summary{cursor:pointer;color:#a8b6c9}table{width:100%;border-collapse:collapse;margin:15px 0;text-align:left}th,td{padding:8px;border-bottom:1px solid var(--av-border);font-size:11px}.breach{color:#ff7474}details ul{padding-left:18px;line-height:2}details p{font-family:var(--av-font-mono);font-size:10px;margin:10px 0}@media(max-width:850px){.summary-grid{grid-template-columns:1fr;gap:18px}.task-summary{padding:16px}}
</style>
