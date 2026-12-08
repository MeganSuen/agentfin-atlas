# AgentFin Atlas 开发与本机运行

## 工具和资源

- 工程声明 Node.js ≥22.12.0，npm 使用仓库的 v3 锁文件与 `npm ci`。8C 在 macOS arm64 上用 Node 24.14.0、npm 11.9.0 验证。最低声明版本及其他平台未做本轮实测，建议用已验证组合复现问题。
- 开发与构建使用省域统计，无需矢量地图。
- 图谱、发现、检索与三个独立合成示例（含 Word 与示例二维码）只需要前端。自填或编辑案例后生成需要本机 Node、获准的正式 SimBank FINAL、运行 Python 桥的解释器及经授权的 Qwen 凭据。FINAL 的获取和使用权限独立于源码。
- Python 桥以正式包的 Python 3.9+ 契约和依赖各自的版本限制为准。macOS arm64 的复现组合使用 Python 3.12.14，约束文件锁定该环境的传递依赖。其他平台或 Python 版本需核对对应轮子与兼容性。

在工程根运行：

```sh
npm ci
npm run dev
```

打开 `http://127.0.0.1:5196/`。可用 `npm run build` 生成隔离环境中的常规单页产物，再用 `npm run preview` 在默认 5197 端口预览。构建写当前副本的 `dist/`。保全旧产物或受限资产时，请在获准独立副本运行。

## 完整本机模式

从工程根新建虚拟环境并安装正式 Python 桥依赖。以下是 8C 验证的平台组合。

```sh
python3.12 -m venv tmp/atlas-venv
tmp/atlas-venv/bin/python -m pip install -r server/requirements.txt -c server/requirements-macos-arm64-py312.txt
tmp/atlas-venv/bin/python -m pip check
```

配置从进程环境读取。请把示例中的路径替换为本机获准的正式 FINAL 入口。两个命令行终端使用一致的端口，按需调整当前可用的端口。例如，在服务端终端运行：

```sh
export ATLAS_ASSISTANT_PORT=15298
export ATLAS_SHARE_PORT=15299
export ATLAS_RUN_ID=local-dev
export ATLAS_SIMBANK_ROOT='/path/to/authorized/FINAL'
export ATLAS_SIMBANK_PYTHON='./tmp/atlas-venv/bin/python'
npm run assistant:dev
```

需要实际生成时，由获授权的服务端启动环境注入 `DASHSCOPE_API_KEY`。可复用本机凭据管理器。无 Key 时仍可做健康检查和浏览三个合成案例。

开发终端设置同一个助手端口并开启开发前端：

```sh
export ATLAS_FRONTEND_PORT=15297
export ATLAS_ASSISTANT_PORT=15298
export ATLAS_SHARE_PORT=15299
npm run dev
```

构建后进行完整本机运行时，在相同端口配置下运行 `npm run build:local` 和 `npm start`。若使用构建后默认前端端口 5197，可省略两个命令的 `ATLAS_FRONTEND_PORT`。构建时的前端端口应与启动时一致。浏览器访问配置的 `http://127.0.0.1:<前端端口>/`，真实请求由该页同源代理转发到环回 Node。LAN 只读分享由 Node 独立监听并保留可信网络与令牌限制。

停止时在对应终端按 Ctrl+C。三个端口应互异，端口被占用时可检查归属或显式选另一组端口。指定不同前端端口后，开发模式重启前端，构建模式重新执行 `build:local`。端口配置不会修改已有分享记录。

## 配置与故障定位

`.env.example` 列出安全占位。维护入口读取已导出的环境变量，Vite 不加载项目 dotenv 文件。模型配置只供服务端使用。下表默认值在对应变量省略时生效。

| 变量 | 作用与默认值 |
| --- | --- |
| `ATLAS_FRONTEND_PORT` | Vite 开发 5196，静态预览或本机构建运行 5197。 |
| `ATLAS_ASSISTANT_PORT` | Node 与 Vite 上游共享，默认 5198。 |
| `ATLAS_SHARE_PORT` | 独立分享服务端口，默认 5199。可信网络选择仍由现有分享流程管理。 |
| `ATLAS_RUN_ID` | 可选。使用字母、数字、连字符和下划线，首字符为字母或数字，最长 64 字符。指定后使用项目 `tmp/atlas-runs/<ID>/audit` 和 `tmp/atlas-runs/<ID>/delivery`。省略时保留原 `tmp/assistant-runtime-v4`、`tmp/assistant-delivery-v6`。 |
| `ATLAS_SIMBANK_ROOT` | 指向具有有效 CURRENT 和许可的正式 FINAL。必须显式配置，路径可绝对指定；没有相邻目录默认值。 |
| `ATLAS_SIMBANK_PYTHON` | 解释器命令或路径。独立安装示例指向新虚拟环境。省略时调用 PATH 中的 python3。 |
| `ATLAS_MODEL_PROVIDER` | 现行支持 `qwen`，默认同值。 |
| `ATLAS_QWEN_MODEL` | 默认 `qwen4-max`。 |
| `ATLAS_QWEN_BASE_URL` | 默认 `https://dashscope.aliyuncs.com/compatible-mode/v1`，按现有 HTTPS 主机及路径规则验证。 |
| `DASHSCOPE_API_KEY` | 自填或编辑任务的服务端凭据。从获准的服务端进程环境注入；项目不读取凭据管理器。 |

已知健康路径是 Node `/health` 和前端同源 `/api/assistant/health`。服务启动时可执行 `npm run assistant:smoke` 做只读健康检查，使用同一助手端口环境。健康成功和 `modelConfigured` 分别表示知识就绪和凭据配置状态。缺 Key 的有效请求返回 `MODEL_KEY_MISSING`。`KB_PYTHON_UNAVAILABLE` 表示解释器未启动，`KB_PYTHON_DEPENDENCIES` 表示解释器缺正式依赖，`KB_ROOT` 表示找不到带有效配置入口的 FINAL。知识版本、Schema 或摘要错误应检查正式包来源。模型服务故障按返回的阶段及状态定位，避免用真实报告或私有审计作为调试输入外发。

项目内 `tmp/`、`.local/`、Git 数据和密钥文件由本机开发服务器拦截。运行目录持有历史快照、分享索引、旧案例及审计。测试使用独立临时目录，清理只覆盖测试自己创建的文件。正式运行目录的删除、迁移与分享记录变更须按项目保全约定办理。SimBank FINAL 由桥接器以隔离 Python 子进程只读核验和消费。

## 验证与模块定位

```sh
npm run check
npm run assistant:check
npm test
npm run test:integration
npm run build
```

`npm test` 测产业数据、交互、工作流契约、模型替身、文档、报告分享及产物资产规则，无需正式 FINAL。`npm run test:integration` 运行 `tests/assistant-workflow.test.ts` 中标为 `[SimBank]` 的测试，包括正式适配、匹配、两阶段外发校验与本机 HTTP 持久化。先配置 Python 和获准 FINAL。依赖缺失时集成测试失败，独立测试的通过计数只代表其自身范围。完整构建执行前端检查、独立测试、打包及产物扫描。工程审核另执行后端类型检查和正式集成测试。浏览器使用已有 Chrome，保持开发前端运行、完成常规构建后执行 `npm run test:browser`。改端口时可设置 `ATLAS_BROWSER_ORIGIN` 为实际 URL，含末尾斜线。

| 位置 | 职责 |
| --- | --- |
| `src/`、`data/public/` | React 星图、目录、发现、助手及同源报告渲染，使用结构化产业资料。 |
| `vite.config.ts`、`scripts/` | 开发和构建入口、环回代理、数据及产物扫描。二维码构建保留锁定依赖的矩阵与现有 SVG 渲染，省去未使用的 GIF 编码。 |
| `server/index.ts`、`server/model-provider.ts`、`server/assistant-outbound.ts` | 本机服务、阶段 A/B API 与获准外发投影。 |
| `server/simbank.ts`、`server/simbank_bridge.py`、`server/assistant-decision.ts` | 校验正式 FINAL、运行 Python 参考检索匹配，并在本机完成专业决策。 |
| `server/operating-report.ts`、`server/report-store.ts`、`server/report-share.ts` | 本机报告组装、审计关联、版本化交付快照与可信局域网只读分享。 |
| `tests/` | 数据、工程、契约、专业匹配及报告交付回归。 |

`check:release` 是独立的发行门禁。资产与公开范围由相应发布审核确认。

## 外置知识接口

已验兼容基线是 SimBank 正式 FINAL 1.1.1 / Schema 3.1.0，身份为 Shanghai Tech Bank 的正式消费契约。只配置你已合法获得、且许可覆盖当前项目及本地使用的知识包。双 A/B 真实生成需要同时具备合法兼容包、Python 环境与获准使用的自己的 Qwen Key。检查健康、读取公开候选和运行独立测试无需访问付费模型。工作流可用有权外置的包配合 A/B 替身做零模型验收。

桥接按 `CURRENT.json` 及目录/消费规约定位 manifest，核对版本、身份、分发状态、允许项目及本地只读许可，逐路径比较摘要，拒绝路径逃逸、软链接、额外文件、不合 Schema 及不闭合的候选。包接口需要知识、信号、条件、门槛与审计数据，索引/chunk、集成声明、参考检索/匹配程序及测试注册表。消费固定同次快照；缺包、摘要变化、结构不兼容及未授权均阻断。生成失败不清空草稿。在 A/B 返回及合成后生成同源报告。A/B 只接授权投影，B 限于受控任务/经营锚点；正式知识、匹配、规则、本地决定和审计不进入投影。请勿向模型提交没有权利外发的表单信息。

知识库将来如另行发行、更新，由独立项目审查权利、维护接口并发布。Atlas 本地候选不携带知识库、自动下载或绑定外部仓库。版本改变需独立验证，当前没有已核准的公开包下载渠道。

公开默认仅含合成产业数据和合成报告。独立本机数据的结构、权利与另行构建方式见 [DATA_AND_ASSETS.md](DATA_AND_ASSETS.md)。具有真实合法包时可执行公开集成合同；正式产品专属断言由有权本机单独复核。
