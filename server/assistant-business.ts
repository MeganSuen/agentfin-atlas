import type {OperatingTask} from '../src/assistant-contract';

export type Question={who:string;topic:string;text:string;aim:string};
type BusinessPractice={name:string;lookup:string;steps:string[];approach:string;question:Question;follow:string;
  bankAction?:string;secondQuestion?:Question};

const practices:Record<string,BusinessPractice>={
  finance_tools:{name:'财务软件',lookup:'中小微财务数字化 软件授权 实施费 对公收款',
    steps:['向中小微企业提供财务工具','核软件授权与实施是否分开收费','按实际签约主体安排收款'],
    approach:'先分清软件授权费、实施费和持续服务费，再和实际收款主体设计首笔对账。',
    question:{who:'产品或经营负责人',topic:'billing',text:'客户购买软件使用权还是也购买实施服务？两笔费用由谁签约、怎么收？',aim:'比较授权收费和实施回款，选择首笔收款场景'},
    follow:'在下一次软件授权或实施收费前，确认收款主体、开票与到账核对方式。'},
  marketing:{name:'营销服务',lookup:'营销服务 验收 基础服务费 效果佣金 投放垫付 结算',
    steps:['了解定制服务或效果付费','分清投放费用由谁承担','按服务费或佣金做净额对账'],
    approach:'先核服务费与效果佣金是否分开、投放由谁付款，再设计结算与回款对账。',
    question:{who:'经营负责人',topic:'billing',text:'服务费按交付还是按效果结算？广告投放由客户直接付，还是由团队先垫？',aim:'拆开实收服务费与代垫投放款，确定对账口径'},
    follow:'下次活动结算前选一笔业务核对预算承担方、服务费和实际净收款。'},
  content:{name:'内容制作与发行',lookup:'内容制作 发行 平台分账 定制验收 回款 净入账',
    steps:['剧本与制作投入','待核定制验收或发行分账','到账后分列扣费与退款'],
    approach:'有委托单时核签约、验收和付款。有平台分账时核结算主体、扣费及净到账。',
    bankAction:'经经营者同意后选一笔作品款试对账。若确有先付成本和缺口，再核回款来源及融资意愿。',
    question:{who:'制作或发行负责人',topic:'billing',text:'最近一单由委托方付款还是平台结算？按什么节点入账？',aim:'区分合同尾款与平台净分账，约一笔对账'},
    secondQuestion:{who:'制作或发行负责人',topic:'cash_gap',text:'若制作费早于回款，谁先支付，由哪笔回款或可用资金覆盖？',aim:'测算本单缺口及覆盖，有缺口再询融资意愿'},
    follow:'约在下一笔委托验收或分账出账前，核收款主体和费用扣减，再给对账建议。'},
  teaching:{name:'订阅工具',lookup:'软件会员订阅 续费 退款 平台 净入账 算力成本',
    steps:['教师使用批改工具','核会员续费、退款与平台扣费','以净入账做订阅对账'],
    approach:'若按订阅收费，核签约方、收款渠道及入账账户，用一批续费对上退款、扣费与净到账。',
    bankAction:'经同意与经营者试对账，核下期费用及可用余额。如有持续可用余额，再谈日常资金管理。',
    question:{who:'产品或经营负责人',topic:'billing',text:'若有订阅续费，谁付款、谁签约收款？退款扣费后进哪个账户？',aim:'对一批净入账，判断能否承接经营收款'},
    secondQuestion:{who:'经营或财务负责人',topic:'cash_control',text:'若有云费等续期支出，下次何时付？预留待付款后有多少可用余额？',aim:'先排支付，有稳定可用余额再谈资金管理'},
    follow:'在下个续费或平台结算日，拿一批实际收退记录验证对账方案。'},
  industrial:{name:'工业软件实施',lookup:'工业软件部署 点检 工单 实施 验收 回款 交付成本',
    steps:['部署、接入工单系统','按实施里程碑核验收责任','核预收与尾款条件'],
    approach:'区分软件许可、系统接入及维护服务，查预收覆盖实施成本的程度和验收后的回款。',
    question:{who:'实施或财务负责人',topic:'delivery',text:'点检系统按许可还是按实施节点收费？系统接入、验收和后续运维由谁负责？',aim:'分开软件收费及实施回款，再梳理预收与运营费用'},
    follow:'在下一次客户部署或验收前，先对一份里程碑、付款和验收责任清单。'},
  equipment:{name:'装备与运营交付',lookup:'装备运营 城配 设备所有权 交付 运营费用 回款 售后',
    steps:['分清整车交付或运营服务','核车辆权属与维保责任','按交付或运营结算对账'],
    approach:'先分车辆交付与车队运营，查车款或服务费、设备归属和维护成本承担。',
    question:{who:'运营或交付负责人',topic:'payer',text:'客户主要买车、租用还是买运营服务？车辆、维保由谁承担，按什么节点结算？',aim:'确定付款和权属关系，再评估交易结算及设备服务'},
    follow:'在首批车辆交付或下一次运营结算前，用一笔合同款验证付款和维保责任。'},
  energy:{name:'能源技术验证',lookup:'能源系统 技术验证 试用 试点 转付费 客户承担 研发',
    steps:['锁定电厂等实际应用方','区分试用验证与付费试点','约定转付费所需可核结果'],
    approach:'先明确电厂或运营方验证什么和谁买单，再确定付费试点、收款与算力承担。',
    question:{who:'产品或经营负责人',topic:'customer_validation',text:'哪类电厂或运营方参与验证？谁评价效果，达到什么指标才会付费？',aim:'明确付费试点的买方、验证目标与接洽条件'},
    follow:'等试点方同意前，先形成技术验证指标与费用分工，按下一场验证安排复访。'},
};

export function businessPractice(facts:{text:string;use?:string}[]){
  const business=facts.filter(f=>f.use===undefined||f.use==='business').map(f=>f.text).join(' ');
  const key=[
    ['teaching',/作文批改|写作反馈/],['finance_tools',/财务数据|数字化财务/],
    ['marketing',/营销增长|数字化营销/],['content',/漫剧|剧本.{0,15}发行|视频生成.{0,10}制作/],
    ['equipment',/无人配送车|城配自动驾驶|自动机巢|穿戴设备/],
    ['industrial',/设备点检|工业点检|维修工单/],['energy',/能源大模型|虚拟电厂/],
  ].find(([,test])=>(test as RegExp).test(business))?.[0];
  return key?practices[String(key)]:null;
}

export const taskQueries:Record<OperatingTask,string>={
  region_outreach:'区域拓客 运营渠道 批量筛选 属地 分户 首笔交易',
  community_visit:'社区走访 渠道经营 自愿引荐 运营质量 订阅 分账',
  industry_visit:'产业链拓客 技术验证 细分业务 交付节点 合同角色',
  company_visit:'单户经营 首次拜访 收入诊断 现金节点 本笔业务',
};
