import { ref, computed } from 'vue'

const MODES = [
  { id: 1, key: 'pattern', name: '认识现状', sub: '范围与保障资源', en: 'CITY CONTEXT', icon: 'layout-grid', group: '核心',
    question: '我们关注哪里，现有的救援保障资源在哪里？',
    action: '查看道路与医院，选择一个关注区县。区县选择用于聚焦地图，全市模型范围保持不变。',
    meaning: '点位表示资源位置；设施容量和可投入救援的能力仍需核实。', next: '设定一次地震', nextId: 2 },
  { id: 2, key: 'threshold', name: '设定地震', sub: '情景与保障阈值', en: 'EARTHQUAKE SCENARIO', icon: 'activity', group: '核心',
    question: '在这次设定地震下，哪些保障环节开始承压？',
    action: '选择震级，比较医疗、交通、救援、避难的独立功能率与各自设定阈值。',
    meaning: '这里查看预计算情景，不是实际灾情；低于阈值是模型判定。', next: '理解连锁影响', nextId: 3 },
  { id: 3, key: 'cascade', name: '连锁影响', sub: '从受损到保障不足', en: 'LIFELINE DEPENDENCIES', icon: 'git-branch', group: '核心',
    question: '为什么单独评估尚可，考虑其他系统后却可能不足？',
    action: '点选系统节点，比较依赖折减前后的功能率，并查看主要依赖方向。',
    meaning: '箭头表示设定的系统依赖；权重与时间演化均不代表真实灾情观测。', next: '比较准备方案', nextId: 4 },
  { id: 4, key: 'resilience', name: '准备方案', sub: '措施比较与推演摘要', en: 'PREPAREDNESS OPTIONS', icon: 'shield-check', group: '核心',
    question: '有限预算下，优先论证哪种准备措施，依据是什么？',
    action: '选择目标和预算，对比同一情景下的候选措施，再核查候选医院和日常路线。',
    meaning: '措施效果为注明假设的一阶估计；建议用于预案讨论，需结合现场和专业复核。', next: '检查分析依据', nextId: 6 },
  { id: 5, key: 'sandbox', name: '参数与不确定性', sub: '高级 · 敏感性实验', en: 'SENSITIVITY', icon: 'flask-conical', group: '高级',
    question: '改变参数假设，结果会有多敏感？', action: '调整参数，观察一阶插值估计；随包蒙特卡洛图表为预计算结果。',
    meaning: '这是独立实验快照，不会替换当前任务的方案结果。', next: '返回准备方案', nextId: 4 },
  { id: 6, key: 'validation', name: '分析依据与范围', sub: '高级 · 证据与限制', en: 'EVIDENCE & LIMITS', icon: 'check-circle', group: '高级',
    question: '哪些环节已有对照，哪些仍需要验证？', action: '查看历史烈度对照、误差与数据限制，区分每个模型环节的验证状态。',
    meaning: '历史烈度对照不等于整条救援决策链已获真实验证。', next: '返回准备方案', nextId: 4 },
  { id: 7, key: 'stress', name: '极端情景检查', sub: '高级 · 独立压测快照', en: 'STRESS SCENARIOS', icon: 'gauge', group: '高级',
    question: '在更不利的设定条件下，系统短板会如何变化？', action: '查看独立连续扫描与模型损失分布，核对其方法和版本。',
    meaning: '压测采用独立实验口径，不与主流程的单次依赖折减数值混合。', next: '返回准备方案', nextId: 4 },
]

const currentMode = ref(1) // 默认从格局模式开始

export function useMode() {
  const mode = computed(() => MODES.find(m => m.id === currentMode.value))

  function switchMode(id) {
    if (MODES.some(m => m.id === id)) currentMode.value = id
  }

  return { modes: MODES, currentMode, mode, switchMode }
}
