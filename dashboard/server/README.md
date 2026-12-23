# 本地分析服务

服务采用 Node.js 内置 HTTP 与 fetch，无新增运行依赖。当前仅监听 `127.0.0.1`。它提供候选医院查询、日常驾车路线比较、基于任务证据的 AI 解释，不重新计算 Python 地震模型。

## 启动

从 `dashboard` 目录运行：

```powershell
node server/index.mjs
```

默认端口为 `8787`，开发前端通过 Vite `/api` 代理访问。若端口已占用，配置 `ANALYSIS_API_PORT`，并同步修改前端代理。服务本身不负责公网部署。

将 `dashboard/.env.example` 复制为 `dashboard/.env` 后填入自己的凭据，重启服务生效。也可通过当前进程环境变量配置。加载顺序为进程环境、项目根目录 `.env`、`dashboard/.env`；已有变量不会被后续文件覆盖。实际 `.env` 不应进入源码仓库。

| 变量 | 用途 |
|---|---|
| `AMAP_API_KEY` | 高德 Web 服务 Key；兼容旧名 `AMAP_KEY`，优先使用新名 |
| `LLM_BASE_URL` | OpenAI-compatible 服务的版本根地址，例如 `https://api.openai.com/v1` |
| `LLM_API_KEY` | AI 服务凭据；兼容 `OPENAI_API_KEY` |
| `LLM_MODEL` | 账号已开通的模型名称；没有默认模型 |
| `ANALYSIS_API_PORT` | 本地服务端口，默认 `8787` |

## 接口

- `GET /api/health`：只返回能力是否已配置，不代表上游调用成功。
- `POST /api/amap/pois`：`{ district, keyword }`。限定合肥及所属区县、医院分类，最多返回十个候选，保留 POI ID、查询参数、时间和来源。
- `POST /api/amap/routes`：`{ origin, coordinateSystem: "GCJ02", candidates: [{id,name,location}] }`。每次一至三个目的地，按本次成功返回的日常驾车时间排序；失败或没有路线不会填成零时间。
- `POST /api/explain`：`{ question, evidence: [{id,label,data}] }`。只发送摘要，不发送凭据。要求模型返回 `answer` 和引用的 `evidenceIds`，对未知引用和依据之外的数字拒绝采用。

未配置对应凭据时，接口返回明确的 `503`；上游失败返回 `502`、超时返回 `504`。没有模拟成功、离线伪造 POI 或默认 AI 文案。

## 适用边界

POI 查询不保证全量，医院位置与名称不证明接诊能力或救援资质。路线输入必须明确为高德 GCJ-02 坐标；不将 WGS84、CGCS2000 坐标直接用于算路。日常路线没有应用项目模拟地震阻断，不能证明震后通行。候选医院和日常路径结果用于补充预案讨论中的核查清单，不直接改变全市系统功能率。

AI 提示词将数据视为引用材料，检查引用编号和数字来源；这些检查不能代替人工复核模型解释及其语义。服务代码完成和模拟上游测试通过，不证明实际高德/AI账号已经成功调用，实际验证须保留脱敏请求证据。

## 测试

```powershell
node --test tests/service-api.test.js tests/service-explanation-gate.test.js
```

测试使用本地隔离的模拟上游，验证输入约束、失败状态、凭据脱敏、候选排序、AI引用与数字约束，以及预算等依据变化时旧 AI 响应和旧错误不会写回当前任务；不消耗真实服务额度。
