import { reactive, watch } from 'vue'
import { useMagnitude } from './useMagnitude.js'

export const task = reactive({
  district: '', budget: 2, objective: 'rescue', strategy: 'baseline',
  resourceEvidence: null, explanation: null,
})
function clearDerived() {
  task.strategy = 'baseline'
  task.resourceEvidence = null
  task.explanation = null
}
watch(useMagnitude().currentMag, clearDerived)
export function useAnalysisTask() {
  return {
    task,
    setDistrict(value) { task.district = typeof value === 'string' ? value : ''; clearDerived() },
    setBudget(value) { const n = Number(value); if (Number.isFinite(n) && n >= 0) { task.budget = n; task.explanation = null } },
    setObjective(value) { if (['rescue', 'medical', 'balanced'].includes(value)) { task.objective = value; task.explanation = null } },
    setStrategy(value) { if (['baseline', 'A', 'B', 'C'].includes(value)) { task.strategy = value; task.explanation = null } },
    setResourceEvidence(value) { task.resourceEvidence = value; task.explanation = null },
    setExplanation(value) { task.explanation = value },
    clearDerived,
  }
}
