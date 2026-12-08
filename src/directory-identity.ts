const badges = {
  company: {category:'company', label:'企业'},
  brand: {category:'brand', label:'品牌'},
  companyOrBrand: {category:'brand', label:'品牌／企业'},
  person: {category:'person', label:'个人'},
  team: {category:'team', label:'团队'},
  project: {category:'team', label:'项目'},
  organization: {category:'organization', label:'组织'},
  pending: {category:'pending', label:'主体待核'},
} as const;

type BadgeKey = keyof typeof badges;

const subjectTypes = new Map<string, BadgeKey>([
  ['报道具名创业者', 'person'],
  ['报道企业简称，法人未核', 'company'],
  ['报道企业名称，工商未穿透', 'company'],
  ['非营利开放数据组织', 'organization'],
  ['个人产品工作室／法人待核', 'person'],
  ['个人经营者', 'person'],
  ['个人经营者／公开账号', 'person'],
  ['公开产品提供方／项目维护组织', 'pending'],
  ['海外经营品牌／收款法人另列', 'brand'],
  ['经营品牌／法律主体待核', 'brand'],
  ['经营品牌/团队，法人未核', 'brand'],
  ['经营项目／法人待核', 'project'],
  ['具名客户品牌（非新增智能体供应商）', 'brand'],
  ['企业（报道具名，法定名待核）', 'company'],
  ['企业（公开经营身份，法定名见核验口径）', 'company'],
  ['企业（公开具名）', 'company'],
  ['企业（官网披露，法定名待核）', 'company'],
  ['企业（官网披露法定名称）', 'company'],
  ['企业或经营品牌（法定身份按逐项披露）', 'companyOrBrand'],
  ['企业经营品牌，法定主体待核', 'brand'],
  ['生态服务组织／运营身份待核', 'organization'],
  ['团队', 'team'],
  ['项目/团队，法人未核', 'project'],
]);

const publicProviderStatuses = new Map<string, BadgeKey>([
  ['产品提供方品牌；具体签约法人待核', 'brand'],
  ['企业身份以官网披露为限，未做工商尽调', 'company'],
  ['官网提供方集团品牌；具体地区签约实体待核', 'brand'],
]);

export function directoryIdentityBadge(type?: string, status?: string) {
  const badge = type === '公开提供方身份'
    ? publicProviderStatuses.get(status || '')
    : subjectTypes.get(type || status || '');
  return badges[badge ?? 'pending'];
}
