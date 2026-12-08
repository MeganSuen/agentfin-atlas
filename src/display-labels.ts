// S5 presentation labels only. Full source names remain in titles, search and dossiers.
export const displayLabels:Record<string,string>={
 'classification:V3-DEV-KNOW':'知识与|记忆','classification:V3-BASE-DATA':'模型与|数据',
 'classification:V3-DEV-FRAME':'框架与|编排','classification:V3-DEV-TOOLS':'工具与|质量',
 'classification:V3-OP-TRADE':'交易与|结算','classification:V3-OP-DELIVERY':'项目与|内容',
 'classification:V3-SUP-PRO':'专业与|金融','classification:V3-LAW':'财税法务|知识产权',
 'classification:V3-SUP-COMM':'政府与|社区','classification:V3-OP-PRODUCT':'产品与|订阅','classification:V3-DISTRIBUTION':'应用分发','classification:V3-SUBSCRIPTION':'订阅与|分账','classification:V3-SOFTWARE':'软件与Skills|销售','classification:V3-BASE-COMPUTE':'算力与云',

};

// These six semantic pairs retain a four-column label cell when line breaks
// change. The shared layout uses that cell for conservative text occupancy;
// shorter wording must not pull an already placed root around its band.
export const displayLabelColumns:Record<string,number>={
 'classification:V3-DEV-KNOW':4,'classification:V3-BASE-DATA':4,
 'classification:V3-DEV-FRAME':4,'classification:V3-DEV-TOOLS':4,
 'classification:V3-OP-TRADE':4,'classification:V3-OP-DELIVERY':4,
};
