# 城域底线 — 城市地震救援保障推演

## GitHub Pages

在线静态演示入口为 https://15209896293.github.io/chengyu-bottomline/ 。页面支持随包情景、连锁影响、措施比较和报告预览导出。高德资源查询与 AI 解释需要本地分析服务及有效密钥，静态页面会显示运行说明。

旧版备份保留在远端分支 `backup/pages-20261223`，对应提交 `9dfe5c3`。需要恢复时，可在 master 上撤销本次上线提交并推送，GitHub Actions 会重新构建 Pages。请勿强制覆盖分支。

> 面向应急预案编制和演练人员：设定一次地震，理解城市救援保障的薄弱环节，比较有限资源下的准备方案。
>
> 原仓库曾标注为“中国大学生计算机设计大赛参赛作品”；获奖史、主要完成人与其他赛事参赛资格仍待核实，不能因改名视为已符合新赛事资格。

## 本地运行

Windows 双击根目录 **启动城域底线.cmd**。已有 Node.js 22.12 或以上版本（本次使用 24.21.0）时，首次自动安装锁定依赖并启动页面和本地分析服务。

也可在终端执行：

```powershell
cd dashboard
npm ci
npm run start
```

打开 **http://127.0.0.1:5173/chengyu-bottomline/**。前端端口 5173，分析服务端口 8787；只监听本机，不是公网部署。结束时按 Ctrl+C。

高德与 AI 配置见 [分析服务说明](dashboard/server/README.md)。将 `dashboard/.env.example` 复制为 `dashboard/.env`，填入自己的高德 Web 服务 Key 与可用的 AI 服务账号，再重启服务。未配置时显示待配置，离线情景分析仍可用；代码或测试通过不表示实际账号调用成功。

## 四步使用

1. **认识现状**：了解道路与医疗等资源，选择关注区县。区县用于地图聚焦和资源查询，全市统计范围保持合肥全市。
2. **设定地震**：选择 M5.0 至 M7.5 六档预计算情景，查看各系统独立功能率和各自阈值。
3. **连锁影响**：比较同一情景在单次依赖折减前后的变化；随包 M6.0 救援功能率由 44.81% 降为 33.32%，低于模型设定的 40%。
4. **准备方案**：设置假设预算和目标，比较道路、医疗补点和组合措施；核查在线候选医院及日常路线，先预览推演报告，再下载 HTML/TXT 或复制正文。

顶部“操作指引”可按当前页面定位关键控件，解释要做什么、结果代表什么。主界面直接展示情景条件和地图，不再用大幅介绍卡占据首屏。

参数、历史对照和极端压测保留在高级分析。高级迭代实验与主流程单次依赖折减是不同方法，结果不能混用。

## 当前证据边界

- 主流程沿用 2026-08-01 随包 JSON，原始 JSON 未改写；数据版本和参数见 `dashboard/src/engine/modelSnapshot.json`。
- 主流程 step15 采用单次依赖折减；浏览器高级引擎采用迭代模型。两者共享已核对基础值，但输出不是同一种方法。
- 旧六档 JSON 的 `prevention` 完全相同且基线存在冲突，已退出主流程措施比较，保留为历史证据。
- 新比较将既有 step26 的 M6.5 干预增益、单位成本作为**未经实证的一阶假设**，在同一基础值、同一依赖方法下计算前后结果。跨震级复用适用性未验证，不承诺真实效果、投资回报或临界震级推移。
- POI 位置不证明医院接诊能力、公园可启用避难或消防车辆数量；部分旧字段为估算。高德日常路径不证明真实震后通行，也没有应用本项目的模拟阻断。
- 工程一致性测试不等于科学验证、实际采用或业务收益验证。独立 2.0 研究版的状态需在其仓库单独核验。

## 检查与构建

```powershell
cd dashboard
npm test
npm run test:offline
npm run audit:data
npm run build
```

测试覆盖同情景一致性、缺失数据、快速切换竞态、预算目标取舍、摘要证据、接口失败与脱敏等。服务测试使用隔离的模拟上游，不消耗真实账号额度。浏览器验收及参赛准备项见 [产品改造与验收记录](docs/产品改造与验收_2026-12-22.md)。

---

以下保留原算法与历史交付说明。旧名称、旧结论与旧部署说明用于追溯，当前运行入口和方法边界以上文为准。

## 核心创新

| 创新点 | 方法 | 学术依据 |
|--------|------|----------|
| 烈度衰减模型 | 俞言祥2013中国东部分区衰减关系 | GB18306-2015 国家地震动参数区划图 |
| 易损性矩阵 | 烈度-破坏概率分布 | DB53/T 1475 区域地震灾害损失预评估规范 |
| 破裂带参数 | Wells & Coppersmith 1994 经验关系 | BSSA 84(4):974-1002 |
| 级联传播模型 | 迭代传播至收敛（Leontief框架） | Haimes & Jiang 2001, J. Infrastructure Systems |
| 敏感性分析 | 蒙特卡洛500次 + OAT + Spearman秩相关 | Saltelli et al. 2008, Global Sensitivity Analysis |
| 历史验证 | 汶川2008/唐山1976等震线对比 | 中国地震局官方烈度分布图 |

## 技术栈

**算法层（Python）**: numpy, pandas, geopandas, networkx, osmnx, shapely
**前端层（Vue 3）**: Vue 3.5, ECharts 5.6, Leaflet 1.9, TailwindCSS 4, Vite 6
**设计风格**: 暗色科技风（#0A1320 + #00D4FF）

## 目录结构

```
城域底线/
├── 算法脚本/                    # Python 算法管线
│   ├── config.yaml              # 全局参数配置中心
│   ├── config_loader.py         # 配置加载器
│   ├── intensity_model.py       # 烈度衰减模型（俞言祥2013）
│   ├── vulnerability_matrix.py  # 易损性矩阵（DB53/T 1475）
│   ├── rupture_model.py         # 破裂带参数（Wells & Coppersmith 1994）
│   ├── cascade_model.py         # 迭代传播级联模型
│   ├── step1-step15             # 主分析管线
│   ├── step16_time_stepping.py  # 时间步进演化（T+0→T+72h）
│   ├── step17_sensitivity.py    # 蒙特卡洛敏感性分析
│   ├── step18_historical_validation.py  # 历史震例验证
│   └── step19_multi_source.py   # 多震源情景对比
├── dashboard/                   # Vue 3 前端
│   ├── src/
│   │   ├── components/modes/    # 6个分析模式
│   │   │   ├── PatternMode.vue      # 1.格局：网络拓扑
│   │   │   ├── ThresholdMode.vue    # 2.临界：崩溃阈值
│   │   │   ├── CascadeMode.vue      # 3.级联：传播路径+时间推演
│   │   │   ├── ResilienceMode.vue   # 4.韧性：策略优化
│   │   │   ├── SandboxMode.vue      # 5.沙盘：参数敏感性
│   │   │   └── ValidationMode.vue   # 6.验证：历史震例+多震源
│   │   ├── composables/         # Vue 组合式函数
│   │   └── assets/styles/       # 设计令牌 + 全局样式
│   └── public/data/             # 前端数据文件
├── 数据文件/                    # 算法工作区（输入 + 输出中间产物）
│   └── archive_202607/         # 归档：可再生/备份中间产物（simulated 备份、调试 HTML）
├── uii设计/                    # 历史 UI 设计稿（HTML 原型）
│   └── archive_旧4模式模板/    # 归档：旧 4 模式交互模板（格局/临界/级联/韧性）
└── docs/                        # 项目文档（计划书/研究报告/开发日志等）
```

## 快速开始

### 环境准备

```bash
# 1. 创建 conda 环境
conda create -n zhenmai python=3.10
conda activate zhenmai

# 2. 安装 GDAL/PROJ
conda install -c conda-forge gdal proj-data

# 3. 安装 Python 依赖
pip install -r requirements.txt
```

### 运行算法管线

```bash
cd 算法脚本

# 按顺序执行（step1 需先完成数据采集）
python step2_fault_buffer.py         # 断裂带缓冲区
python step3_hospital_poi.py         # 医疗设施POI
python step4_grid_exposure.py        # 网格暴露度
python step5_road_blocking.py        # 道路阻断
python step6_generate_facilities.py  # 设施生成
python step7_cascade_analysis.py     # 级联分析
python step8_loss_recalculation.py   # 损失重算
python step9_unified_accessibility.py # 可达性分析
python step10_collapse_threshold.py  # 崩溃阈值
python step12_export_json.py         # 导出JSON
python step13_resilience_index.py    # 韧性指数
python step14_prevention_strategy.py # 防御策略
python step15_cascade_propagation.py # 级联传播

# 高级分析（基于核心模型）
python step16_time_stepping.py       # 时间步进演化
python step17_sensitivity.py         # 敏感性分析
python step18_historical_validation.py  # 历史验证
python step19_multi_source.py        # 多震源对比
python step20_reverse_stress.py      # 逆压测 + VaR/CVaR + 动态传染
python step21_fault_risk_profile.py  # 断裂带风险剖面
python step22_vulnerable_facilities.py  # 脆弱群体设施暴露（需高德配额）
python step23_budget_optimization.py # 预算约束韧性投资优化
python stressor_model.py             # 压力源抽象层自检
```

### 启动前端

```bash
cd dashboard
npm install
npm run dev      # 开发模式
npm run build    # 生产构建
```

### 双形态交付

**① 本地离线演示（断网可用）**

```bash
# Windows: 双击 start-offline.bat，打开 http://127.0.0.1:8080/chengyu-bottomline/
# macOS/Linux: bash start-offline.sh
```

此入口要求先运行 `npm run build` 生成 dist，随后只需要 Python 3。已修正子路径资源映射，支持断网的随包情景分析；底图断网降级。高德与AI在线核查在此模式明确不可用。历史离线压缩包并未在本次重新打包，不能直接当作本次交付版本。

**② Cloudflare Pages 线上部署**

```bash
# 1. 仓库推送 GitHub main 分支后，CI（.github/workflows/deploy.yml）自动构建
# 2. 仓库 Secrets 配置：
#    CLOUDFLARE_API_TOKEN    # Cloudflare 平台 API Token（Pages 权限）
#    CLOUDFLARE_ACCOUNT_ID   # Cloudflare 账户 ID
# 3. Cloudflare Pages 创建项目 chengyu-bottomline，构建命令 npm run build，
#    输出目录 dashboard/dist（CI 使用 wrangler pages deploy 直推）
```

## 分析模式说明

| 模式 | 名称 | 功能 |
|------|------|------|
| 1 | 格局 PATTERN | 城市基础设施网络拓扑 + 空间格局分析 |
| 2 | 临界 COLLAPSE THRESHOLD | 4系统崩溃阈值 + 跨震级临界点识别 + 实时推演探针 |
| 3 | 级联 CASCADE | 迭代传播路径 + T+0→T+72h时间步进推演 |
| 4 | 韧性 RESILIENCE | 3策略对比 + ROI分析 + 阈值推移效果 |
| 5 | 沙盘 SENSITIVITY | 8参数交互滑块 + 蒙特卡洛 + 龙卷风图 |
| 6 | 验证 VALIDATION | 汶川/唐山等震线验证 + 4震源情景对比 + 误差归因 |
| 7 | 压测 REVERSE STRESS | 逆压测（临界震级/破裂位置扫描）+ VaR/CVaR + 动态传染 + 预算优化 + 脆弱群体暴露 |

## 震级情景

6个震级情景：M5.0, M5.5, M6.0, M6.5, M7.0, M7.5

震中：郯庐断裂带合肥段几何质心（117.28°E, 31.82°N）

## 关键参数

所有参数集中在 `config.yaml` 中管理，包括：
- 烈度衰减系数（俞言祥2013）
- 易损性矩阵（DB53/T 1475）
- 跨系统依赖权重矩阵
- 崩溃阈值
- 时间步进参数
- 蒙特卡洛采样参数

## 参考文献

1. 俞言祥. 中国分区地震动衰减关系的确定. 震灾防御技术, 2013.
2. Wells, D.L., Coppersmith, K.J. New empirical relationships among magnitude, rupture length, rupture width, rupture area, and surface displacement. BSSA, 84(4):974-1002, 1994.
3. Haimes, Y.Y., Jiang, P. Leontief-based model of risk in complex interconnected infrastructures. J. Infrastructure Systems, 7(1):1-12, 2001.
4. DB53/T 1475. 区域地震灾害损失预评估技术规范.
5. GB 18306-2015. 中国地震动参数区划图.
6. Saltelli, A. et al. Global Sensitivity Analysis: The Primer. Wiley, 2008.
