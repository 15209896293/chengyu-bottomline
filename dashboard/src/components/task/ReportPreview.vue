<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { X, Download, Copy, FileText, LayoutTemplate } from 'lucide-vue-next'
import { downloadTaskEvidence, renderTaskReportBody, renderTaskText } from '../../engine/taskEvidence.js'

const props = defineProps({ open: Boolean, evidence: Object })
const emit = defineEmits(['close'])
const dialog = ref(null)
const closeButton = ref(null)
const textArea = ref(null)
const view = ref('document')
const message = ref('')
const copying = ref(false)
let opener = null
let originalOverflow = null
let actionVersion = 0

const report = computed(() => {
  try { return { html: renderTaskReportBody(props.evidence), text: renderTaskText(props.evidence), error: null } }
  catch (error) { return { html: '', text: '', error: error.message || '当前分析结果暂不能生成报告' } }
})
function close() { emit('close') }
function releaseFocus() {
  if (originalOverflow !== null) { document.body.style.overflow = originalOverflow; originalOverflow = null }
  if (opener?.isConnected) opener.focus({ preventScroll: true })
  opener = null
}
watch(() => props.open, async open => {
  actionVersion++; message.value = ''; copying.value = false; view.value = 'document'
  if (open) {
    opener = document.activeElement
    originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    await nextTick(); if (props.open) closeButton.value?.focus()
  } else releaseFocus()
}, { immediate: true })
watch(() => props.evidence, () => { actionVersion++; message.value = ''; copying.value = false }, { deep: true })
onBeforeUnmount(releaseFocus)

function onKeydown(event) {
  if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return }
  if (event.key !== 'Tab') return
  const controls = [...dialog.value.querySelectorAll('button:not([disabled]),textarea:not([disabled]),a[href],[tabindex="0"]')].filter(el => el.getClientRects().length)
  const first = controls[0], last = controls.at(-1)
  if (!first) { event.preventDefault(); dialog.value.focus(); return }
  if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.value)) { event.preventDefault(); last.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
}
function download(format) {
  try {
    const file = downloadTaskEvidence(props.evidence, { format })
    message.value = `已发起下载：${file.filename}。若浏览器未显示文件，可点击“复制正文”或切换到纯文本手动复制。`
  } catch (error) { message.value = error.message || '下载未发起，请先复制报告正文。' }
}
async function copyReport() {
  if (report.value.error || copying.value) return
  const version = ++actionVersion, content = report.value.text
  copying.value = true
  try {
    if (!navigator.clipboard?.writeText) throw new Error('需要手动复制')
    await navigator.clipboard.writeText(content)
    if (version === actionVersion) message.value = '报告正文已复制，可粘贴到 Word、WPS 或聊天中。'
  } catch {
    if (version !== actionVersion) return
    view.value = 'text'; await nextTick(); textArea.value?.focus(); textArea.value?.select()
    let copied = false
    try { copied = document.execCommand('copy') } catch { /* selected text remains available for manual copy */ }
    if (version === actionVersion) message.value = copied ? '报告正文已复制，可粘贴到 Word、WPS 或聊天中。' : '浏览器未允许自动复制，正文已选中。请按 Ctrl+C（Mac 为 ⌘C）复制。'
  } finally { if (version === actionVersion) copying.value = false }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="report-overlay" @mousedown.self="close">
      <section ref="dialog" class="report-dialog" role="dialog" aria-modal="true" aria-labelledby="report-preview-title" aria-label="推演报告预览" tabindex="-1" @keydown="onKeydown">
        <header class="preview-header"><div><span class="preview-eyebrow">先预览，再导出</span><h2 id="report-preview-title"><FileText :size="18" />推演报告预览</h2></div><button ref="closeButton" class="close-preview" aria-label="关闭报告预览" @click="close"><X :size="20" /></button></header>
        <div class="preview-toolbar"><div class="preview-views" aria-label="报告查看方式"><button :aria-pressed="view === 'document'" @click="view = 'document'"><LayoutTemplate :size="14" />排版预览</button><button :aria-pressed="view === 'text'" @click="view = 'text'"><FileText :size="14" />纯文本 / 手动复制</button></div><span v-if="!report.error" class="format-note">HTML 可用浏览器打开 · TXT 可用记事本打开</span></div>
        <div v-if="report.error" class="preview-empty" role="alert"><strong>当前报告暂不可用</strong><p>{{ report.error }}</p><p>请关闭预览，取得完整的当前情景后重试。</p></div>
        <div v-else class="preview-content"><div v-if="view === 'document'" class="report-paper" v-html="report.html" /><div v-else class="report-text"><p>下面是报告完整正文。可选中后复制到 Word、WPS 或记事本。</p><textarea ref="textArea" aria-label="报告纯文本" :value="report.text" readonly spellcheck="false" /></div></div>
        <footer class="preview-footer"><p class="export-message" role="status" aria-live="polite">{{ message || '报告包含当前情景、比较依据、措施假设、资源核查与待核事项。' }}</p><div class="export-actions"><button :disabled="!!report.error || copying" @click="copyReport"><Copy :size="14" />{{ copying ? '正在复制…' : '复制正文' }}</button><button :disabled="!!report.error" @click="download('txt')"><Download :size="14" />下载 TXT</button><button class="primary-export" :disabled="!!report.error" @click="download('html')"><Download :size="14" />下载 HTML 报告</button></div></footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.report-overlay{position:fixed;inset:0;z-index:1500;background:rgba(2,8,16,.78);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:24px}.report-dialog{width:min(1100px,100%);height:min(850px,calc(100dvh - 48px));display:flex;flex-direction:column;min-height:0;background:#0c1726;border:1px solid #294458;box-shadow:0 24px 90px #0009;color:#dbe8f4;outline:none}.preview-header{display:flex;align-items:center;justify-content:space-between;padding:17px 23px;border-bottom:1px solid #23374a;flex-shrink:0}.preview-eyebrow{font-size:10px;letter-spacing:1px;color:#72a7b9}.preview-header h2{display:flex;align-items:center;gap:8px;font-size:18px;margin:5px 0 0}.close-preview{width:32px;height:32px;border:1px solid #2b4156;background:transparent;color:#b4c9da;display:flex;align-items:center;justify-content:center;cursor:pointer}.preview-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 23px;background:#0a1421;flex-shrink:0}.preview-views{display:flex;gap:5px}.preview-views button{display:flex;align-items:center;gap:6px;padding:7px 10px;font-size:11px;border:1px solid transparent;background:transparent;color:#8da3b7;cursor:pointer}.preview-views button[aria-pressed=true]{color:#00d4ed;border-color:#246075;background:#0e2939}.format-note{font-size:10px;color:#8098ad}.preview-content{min-height:0;flex:1;overflow-y:auto;background:#dfe7ed;padding:20px 25px}.report-paper{width:100%;max-width:960px;margin:auto;color:#172b40;line-height:1.8;font-size:14px;background:#fff;box-shadow:0 4px 20px #23364d15}.report-paper :deep(.report-document){padding:40px 46px}.report-paper :deep(.report-kicker){color:#087b93;font-size:11px;letter-spacing:1px}.report-paper :deep(h1){font-size:26px;line-height:1.5;margin:9px 0 5px;font-weight:700}.report-paper :deep(.report-subtitle){font-size:13px;color:#65778b;margin:0 0 23px}.report-paper :deep(.report-meta){display:grid;grid-template-columns:1fr 1fr;gap:6px 25px;padding:16px 20px;background:#f3f7fa;border-left:3px solid #009fbd;font-size:12px}.report-paper :deep(.report-meta p){margin:0}.report-paper :deep(h2){font-size:18px;margin:27px 0 12px;padding-bottom:8px;border-bottom:1px solid #dce5ec;font-weight:650}.report-paper :deep(h3){font-size:14px;margin:17px 0 8px;font-weight:600}.report-paper :deep(.report-lead){font-size:16px;font-weight:600;color:#173b50}.report-paper :deep(.report-table-wrap){overflow-x:auto}.report-paper :deep(table){border-collapse:collapse;width:100%;margin:14px 0;font-size:12px}.report-paper :deep(th),.report-paper :deep(td){text-align:left;border-bottom:1px solid #dce5ec;padding:9px 10px;vertical-align:top;white-space:normal}.report-paper :deep(th){background:#f1f6f9;font-weight:600}.report-paper :deep(td.alert){color:#a94828;font-weight:600}.report-paper :deep(ul){padding-left:21px;margin:10px 0;list-style:disc}.report-paper :deep(li){margin:5px 0}.report-paper :deep(.report-notice){padding:10px 14px;background:#fff7e7;border-left:3px solid #d19a32;font-size:12px}.report-paper :deep(.report-source){overflow-wrap:anywhere;color:#65778b;font-size:11px}.report-paper :deep(.report-muted){color:#65778b;font-size:12px}.report-paper :deep(.report-footer){border-top:1px solid #dce5ec;margin-top:28px;padding-top:14px;font-size:11px;color:#65778b}.report-text{height:100%;display:flex;flex-direction:column;gap:10px;color:#344d62}.report-text p{font-size:12px;margin:0}.report-text textarea{resize:none;min-height:360px;flex:1;width:100%;background:#fff;color:#1c3449;border:1px solid #c0ced9;padding:20px;line-height:1.9;font-size:13px;font-family:inherit}.preview-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;font-size:12px;color:#9bb1c5;padding:25px}.preview-empty strong{font-size:18px;color:#dbe8f4}.preview-footer{padding:13px 23px;display:flex;gap:20px;align-items:center;justify-content:space-between;border-top:1px solid #23374a;flex-shrink:0}.export-message{font-size:11px;color:#91a9bc;line-height:1.7;max-width:480px;margin:0}.export-actions{display:flex;gap:8px;flex-shrink:0}.export-actions button{display:flex;align-items:center;justify-content:center;gap:6px;background:transparent;color:#afc8d9;border:1px solid #2b4156;padding:9px 12px;font-size:11px;white-space:nowrap;cursor:pointer}.export-actions .primary-export{background:#073846;color:#44e4f1;border-color:#167083}button:disabled{opacity:.4;cursor:default}button:focus-visible,textarea:focus-visible{outline:2px solid #00d4ed;outline-offset:2px}@media(max-width:800px){.report-overlay{padding:10px}.report-dialog{height:calc(100dvh - 20px)}.preview-header,.preview-toolbar,.preview-footer{padding:12px 14px}.format-note{display:none}.preview-content{padding:12px}.report-paper :deep(.report-document){padding:25px 19px}.report-paper :deep(h1){font-size:22px}.report-paper :deep(.report-meta){grid-template-columns:1fr}.preview-footer{align-items:stretch;flex-direction:column;gap:9px}.export-actions{justify-content:flex-end}.report-text textarea{min-height:240px}}
</style>
