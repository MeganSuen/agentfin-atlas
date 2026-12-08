# 数据和资产接入

默认随工程提供独立合成示例。主体、产品、经营卡、社区、关联和日期用于验证实际查询，其虚构来源使用 `example.invalid`，不能证明真实经营事实。省域统计按示例的有效地域记录在省内去重。三例固定演练独立于模型生成。数据、案例与五项 Atlas 自有美术适用 [资产许可](ASSET-LICENSES.md)。

## 合法本机数据

在独立工程副本替换 `data/public/atlas.json` 及 `data/public/product-relations.json`。使用 `src/schema.ts` 的 `Store`、`BusinessCard`、`Evidence`、`ProductRelation`，以及示例 JSON 中的地域和导览形状。保持 `schema=agentfin.atlas.store.v0.1`。为人工选用的数据明确设 `build_scope=local_authorized`，给可核的根、层级、对象、来源和版本稳定 ID。

- `subjects`、`products`、`businesses`、`businessCards`、`communities`、`sources` 等以 ID 作为键。业务引用实际存在的 `owner_id`、`product_ids` 和 `primary_container_id`；卡片引用业务与来源。分类的父 ID 需有效，无循环。产品关系必须同主、无环，来源引用有效。
- 地域用 `geography.node_definitions`、行政 ID 路径与主体/社区记录，标清 `query_eligible`、地点证据及日期。报道地与经营地分开。已知日、已知月和未知日期保持原精度，不能依据 URL 补日。导览路径引用有效的分类、社区和业务，OPC 集合引用真实可用的主体。
- 资料以获准的事实、时间和来源为限。给确定有权向配置模型发送的主体、社区与来源明确标 `assistant_outbound:true`。未标明的本机资料可供本机检索，不能提升为模型证据。示例标记的来源在两种模式都不能成为真实事实。
- 运行 `node scripts/check-public.mjs --local-data`。失败信息指明 profile、身份、来源、字段或坏引用；启动或加载会另检查分类树、对象和产品关系。运行 `npm run build:data` 输出 `dist-local-data/index.html`，供本机审阅。该产物不符合默认发行目标。默认 `npm run build` 和精确 `check:release` 拒绝未受审数据或本机产物。配合法外置知识及服务端 Key 时可用现有 `npm run dev` 和助手服务运行真实链。取用数据前按权利状态移除未授权个人、报告、凭据与受限事实。
