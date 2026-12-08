# AgentFin Atlas 技术架构

[返回 README](../README.zh-CN.md) · [English](ARCHITECTURE.md)

## 1. 设计目标

产业图谱用于组织可追溯的业务资料，经营助手用于将获准资料和任务输入转化为可执行的拜访计划。本地应用掌握金融判断及最终报告的控制权，模型只承担各阶段授权范围内的语言理解和组织工作。应用、产业数据和金融知识独立管理。

![系统架构](diagrams/system-architecture.svg)

## 2. 模块划分

| 层 | 职责 | 代表性源码 |
| --- | --- | --- |
| 交互与产业图谱 | 稳定 ID、对象关系、空间布局、下钻、导览与检索 | `src/schema.ts`, `src/store.ts`, `src/engine.ts`, `src/layout.ts`, `src/tours.ts`, `src/directory.tsx`, `src/discovery-model.ts` |
| 本机应用边界 | 同源代理、请求契约、身份消歧、授权及输入指纹 | `vite.config.ts`, `scripts/assistant-proxy.ts`, `src/assistant-local.ts`, `src/assistant-contract.ts`, `src/assistant-directory.ts`, `server/index.ts`, `server/atlas-tools.ts` |
| Agent 编排 | 模型阶段 A/B、结构化输出校验、受权投影、经营事实归组 | `server/assistant-workflow.ts`, `server/model-provider.ts`, `server/assistant-outbound.ts`, `server/assistant-analysis.ts` |
| 专业决策 | 外置知识参考检索与匹配、融资意愿及条件校验、候选取舍 | `server/simbank.ts`, `server/simbank_bridge.py`, `server/assistant-decision.ts` |
| 报告与交付 | 同源报告组装、网页、原生 OOXML、快照和分享 | `server/operating-report.ts`, `src/report-delivery.ts`, `src/report-pages.tsx`, `src/report-word.ts`, `server/report-store.ts`, `server/report-share.ts` |
| 工程与发行 | 配置、构建、路径与摘要检查、发行范围核验 | `server/local-config.ts`, `scripts/build-atlas.mjs`, `scripts/check-public.mjs`, `scripts/release-check.mjs`, `docs/release-files.json` |

## 3. 请求到报告的真实调用链

![两阶段智能体工作流](diagrams/agent-workflow.svg)

1. **请求与身份校验。** 四类经营任务共用请求契约 `agentfin.assistant-request.v3`。本机检查版本、对象、候选 ID、草稿修订和输入指纹；身份不清时要求重新选择，而不是自动归属到某家企业。
2. **事实检索及阶段 A。** 从本地结构化资料中筛选可使用内容，区分来源事实、自述、新闻关联、任务线索及合成假设。只有获准信息进入 A 投影。模型整理经营情境并标注证据；不选择金融产品。
3. **本地证据验证。** 核对主体、项目、合同、交易、用途、时点与引用的对应关系，缺少证据时保留未知或待确认，不以模型生成文字补足事实。
4. **本地知识与专业决定。** Node 通过 Python 子进程执行已授权外置包的参考检索和匹配，并保持同一知识版本与清单摘要。确定性决策综合可验证资金缺口、融资意愿、业务阶段与支持条件，处理主备选及非信贷路径。
5. **阶段 B。** B 投影由授权输入与经校验的 A 输出构造，只提供获准经营锚点、任务上下文。知识正文、产品条款、具体匹配、本地金融决定及审计不进入 B 投影。B 组织沟通切口、拜访问题与后续行动；本机再校验动作及报告边界。
6. **报告与交付。** 本机组装 `agentfin.client-operating-report.v3`，正式快照采用版本与摘要验证。网页及浏览器侧生成的可编辑 Word 使用同一报告对象；LAN 只读查看需要有效快照和授权。

默认模型提供方是 Qwen 百炼兼容接口。工作流总时限 150 秒，单次模型请求超时 32 秒，每阶段最多首次请求及一次符合条件的补试。模型 Key 由服务端进程注入。上述参数是现有工程配置，不是性能承诺。

## 4. 数据与知识契约

`data/public/atlas.json` 与 `data/public/product-relations.json` 为默认合成数据入口。企业、产品、业务、经营卡、社区、分类、地域、来源及其关系必须能通过稳定 ID 解析；地域统计对同一省域内主体去重。默认合成记录明确标识，`example.invalid` 不是真实取证来源。

开发者可在独立副本中替换合法数据，采用 `local_authorized` 标识，并为允许外发的对象及来源明确授权。`npm run build:data` 输出独立 `dist-local-data`，不属于默认发行产物。参见 [数据与资产](DATA_AND_ASSETS.md)。

知识包以 `ATLAS_SIMBANK_ROOT` 指定，解释器以 `ATLAS_SIMBANK_PYTHON` 指定（不指定时查找 PATH 中的 python3）。桥接层只读检查 CURRENT、目录身份、版本、manifest、权限、路径、文件 SHA、Schema 及匹配引用；拒绝非法路径、软链、额外文件及不兼容输入。同次工作流不混用版本。实测兼容 SimBank 1.1.1 / Schema 3.1.0。正式知识资产不随 Atlas 发行，接口并非任意知识库的通用适配器。

## 5. 运行和交付模式

| 模式 | 条件 | 输出与限制 |
| --- | --- | --- |
| 普通离线 | `npm ci`、`npm run build`；打开 `dist/index.html` | 图谱、查询、原样离线案例及 Word；无模型请求。示例 QR 为普通固定文本。 |
| 本机开发 | `npm run dev`；真实助手另启 `npm run assistant:dev` | 精确 Origin、环回前端与助手配置；需要 Python、合法知识、模型 Key 才能运行实时专业链。 |
| 本机构建 | 助手服务保持运行，另一个终端 `npm run build:local` 后 `npm start` | 本机服务、报告快照、可撤销的受控 LAN 分享；不作为公网部署指南。 |

固定案例与实时生成是两个明确分支：编辑过的案例和自填任务不会静默返回固定报告。即使手动改回原文，仍需要重新装入原样案例才恢复离线资格。LAN 分享受网段、令牌和期限控制；与离线文本二维码区别开来。

## 6. 安全、验证及限制

真实业务外发由本机投影约束，而非简单依赖 Prompt 提示；合法数据和用户自填信息仍须有相应外发权。审计与真实报告保留在受控本机运行区。发行检查依据路径、摘要和资产许可同时核查源码及实际 HTML，知识、地图、凭据与私有报告不属于默认发行范围。

候选通过 59 项独立测试和 4 项公开集成契约测试。授权本机执行全套 13 项专业复验（包含 4 项公开契约）；模型调用使用替身，Python 正式知识匹配实测。另有断网浏览、Word 渲染、二维码解码及权限负例。详见 [开发说明](DEVELOPMENT.md) 和 [资产许可](ASSET-LICENSES.md)。未复验平台及公网安全不作保证。
