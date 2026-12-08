import type {Store} from './schema';
import {validLocation,locationIn} from './geography';

export type DiscoveryFilter={mode:'quarter'|'recent'|'year'|'months';from:string;to:string;regions:string[];query:string;page:number;scrollTop:number};
export const initialDiscoveryFilter=():DiscoveryFilter=>({mode:'recent',from:'',to:'',regions:[],query:'',page:0,scrollTop:0});
export const todayISO=(date=new Date())=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
const day=(date:Date)=>date.toISOString().slice(0,10);
export function publicationDate(value:unknown){
 if(typeof value!=='string')return null;
 const m=value.match(/^(\d{4})-(\d{2})(?:-(\d{2})(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)?)?$/);
 if(!m||value.includes('T')&&!Number.isFinite(Date.parse(value)))return null;const y=Number(m[1]),month=Number(m[2]),d=m[3]?Number(m[3]):1;
 if(y<1900||month<1||month>12||d<1||d>new Date(Date.UTC(y,month,0)).getUTCDate())return null;
 const start=day(new Date(Date.UTC(y,month-1,d))),end=m[3]?start:day(new Date(Date.UTC(y,month,0)));
 return {display:m[3]?start:start.slice(0,7),start,end,precision:m[3]?'day' as const:'month' as const};
}
export function discoveryWindow(filter:DiscoveryFilter,today=todayISO()){
 const current=publicationDate(today)!;
 if(filter.mode==='months'){
  const a=publicationDate(filter.from),b=publicationDate(filter.to);
  if(!a||!b||a.start>b.end)return {start:'',end:'',error:'请选择有效的起止月份，开始月份不能晚于结束月份。'};
  const end=b.end<current.end?b.end:current.end;
  if(a.start>end)return {start:'',end:'',error:'开始月份不能晚于当前日期。'};
  return {start:a.start,end,error:''};
 }
 const y=Number(today.slice(0,4)),m=Number(today.slice(5,7)),d=Number(today.slice(8,10));
 const months=filter.mode==='quarter'?3:filter.mode==='year'?12:6;
 const target=new Date(Date.UTC(y,m-1-months,1)),last=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate();
 target.setUTCDate(Math.min(d,last));return {start:day(target),end:today,error:''};
}
const mediaHosts=['xinhuanet.com','news.cn','thepaper.cn','youth.cn','cnr.cn','cnstock.com','chinanews.com','chinanews.com.cn','tidenews.com.cn','hzdaily.hangzhou.com.cn','mdaily.hangzhou.com.cn','news.chengdu.cn'];
const hostMatches=(host:string,domain:string)=>host===domain||host.endsWith('.'+domain);
/** Conservative structural rules, not a date inferred from URL or check time. */
export function reportSourceType(source:any):{kind:'media'|'government'|'company'|'example'|null;reason:string}{
 if(source?.public===false||source?.is_test||['internal','restricted','government_restricted','research_note','test_fixture'].includes(source?.data_scope))return {kind:null,reason:'非公开或测试资料'};
 if(!source?.url||!/^https?:\/\/\S+$/.test(source.url))return {kind:null,reason:'缺少单一有效来源链接'};
 let url:URL;try{url=new URL(source.url)}catch{return {kind:null,reason:'无效链接'}}
 const h=url.hostname.toLowerCase(),p=url.pathname.toLowerCase(),type=source.source_type||'';
 if(source.synthetic===true)return h==='example.invalid'&&type==='synthetic_notice'?{kind:'example',reason:'独立合成观察'}:{kind:null,reason:'无效的示例身份'};
 if(/文档|技术资料|产品|任务页|联系页|年度报告|官方介绍/.test(type)||/\/docs?\/|\/documentation\/|\/pricing(?:\/|$)|\/about(?:[./_-]|$)|\/legal\/|agreement|\.pdf$|\/products?\/|\/solutions?\//.test(p)||/^docs?\.|^help\.|^support\.|^learn\./.test(h))return {kind:null,reason:'官网／产品说明／技术文档，非报道'};
 if(/ccgp\.gov\.cn$|chnenergybidding|jianyu360/.test(h)||/\/zfbgswj\/|\/gwk\/|\/202502bgtwj\//.test(p))return {kind:null,reason:'政策、采购或名单公示，非本窗口报道'};
 if(mediaHosts.some(domain=>hostMatches(h,domain))&&(/\.(?:html?|shtml)$|newsdetail|\/article|\/c\.html$|\/news\.html/.test(p)))return {kind:'media',reason:'媒体报道／转载的明确文章地址'};
 if(h==='finance.sina.com.cn'&&/\/doc-|\/jjxw\//.test(p))return {kind:'media',reason:'媒体文章地址'};
 if(h.endsWith('.gov.cn')&&/\/nw4411\/|\/nw15343\/|xwzx|mtjj|gzdt|rmtzx|\/qxkx\/|\/jrtt\/|\/wldt\/|\/tsyq\/|\/zmjxs\/|\/dsxxjyzl\/|\/zxxx\/|dthg|\/202607zbhqygd\//.test(p))return {kind:'government',reason:'政府公开新闻栏目文章'};
 if((h==='www.shnu.edu.cn'&&/\/page\.htm$/.test(p))||(h==='www.sic.ac.cn'&&/\/xwzx\//.test(p)))return {kind:'government',reason:'事业单位公开新闻／转载'};
 if(/企业公开新闻|公司新闻|corporate_news/.test(type)||h.startsWith('news.')&&/\d{4}/.test(p)||/\/news(?:room)?\/[^/]+|\/newsdetails$|\/news_detail\/[^/]+|\/xwrd\/|\/shinesa_gywmxwzxzhxw\//.test(p))return {kind:'company',reason:'独立企业新闻栏目文章'};
 return {kind:null,reason:'未取得可确定的报道类型；普通官网或未知资料'};
}
function canonicalArticle(url:string){const u=new URL(url);for(const k of [...u.searchParams.keys()])if(/^utm_|^siteId$|^source$/.test(k))u.searchParams.delete(k);u.hash='';return u.href;}
export function buildDiscoveryIndex(store:Store){
 const owners=new Map<string,Map<string,Set<string>>>();
 const associate=(subject:string,ids:string[],basis:string)=>{if(!store.subjects[subject]||(store.subjects[subject].public===false||store.subjects[subject].is_test))return;let refs=owners.get(subject);if(!refs){refs=new Map();owners.set(subject,refs)}for(const id of ids||[]){if(!refs.has(id))refs.set(id,new Set());refs.get(id)!.add(basis)}};
 for(const [id,s]of Object.entries(store.subjects))associate(id,s.source_ids,'主体来源关联');
 for(const b of Object.values(store.businesses))if(b.owner_id&&!b.is_test)associate(b.owner_id,b.source_ids,'业务归属：'+b.id);
 for(const card of Object.values(store.businessCards)){const owner=card.subject_id||store.businesses[card.business_id]?.owner_id;if(owner)associate(owner,[...(card.source_ids||[]),...card.facts.flatMap(f=>f.source_ids||[])],'经营卡证据：'+card.business_id);}
 for(const [id,p]of Object.entries(store.products))if(!p.is_test&&(p.owner_id||p.subject_id))associate(p.owner_id||p.subject_id,p.source_ids,'产品归属：'+id);
 const excluded=Object.values(store.sources).map(source=>({id:source.id,date:publicationDate(source.published_at),...reportSourceType(source)}));
 const records=[...owners].flatMap(([id,refs])=>{
  const byURL=new Map<string,any>();
  for(const [sid,basis]of refs){const source=store.sources[sid],date=publicationDate(source?.published_at),kind=reportSourceType(source).kind;if(!source||!date||!kind)continue;
   const url=canonicalArticle(source.url),old=byURL.get(url),item={sourceId:sid,sourceIds:[sid],url:source.url,publisher:source.publisher&&source.publisher!=='未知'?source.publisher:new URL(source.url).hostname+'（发布方未标注）',date,kind,basis:[...basis]};
   if(old){old.sourceIds.push(sid);old.basis=[...new Set([...old.basis,...basis])];if(old.date.display!==date.display)old.dateConflict=true;}else byURL.set(url,item);
  }
  const reports=[...byURL.values()].filter(r=>!r.dateConflict).sort((a,b)=>b.date.end.localeCompare(a.date.end)||a.url.localeCompare(b.url));if(!reports.length)return [];
  const subject=store.subjects[id],businesses=Object.values(store.businesses).filter(b=>b.owner_id===id&&!b.is_test),products=Object.values(store.products).filter(p=>(p.owner_id||p.subject_id)===id);
  const locations=((store as any).geography?.records||[]).filter((r:any)=>r.subject_id===id&&validLocation(r));
  const search=[subject.name,subject.display_name,subject.aliases,...products.map(p=>p.name),...businesses.flatMap(b=>[b.name,b.summary,b.task])].join(' ').toLocaleLowerCase();
  return [{id,subject,businesses,products,locations,reports,search}];
 });
 return {records,excluded};
}
export type DiscoveryIndex=ReturnType<typeof buildDiscoveryIndex>;
export function queryDiscovery(store:Store,index:DiscoveryIndex,filter:DiscoveryFilter,today=todayISO()){
 const window=discoveryWindow(filter,today),query=filter.query.trim().toLocaleLowerCase();
 const rows=window.error?[]:index.records.flatMap(record=>{
  if(query&&!record.search.includes(query))return [];
  if(filter.regions.length&&!record.locations.some((r:any)=>locationIn(store,r,filter.regions))&&!(filter.regions.includes('UNKNOWN')&&!record.locations.length))return [];
  const pastReports=record.reports.filter(r=>r.date.start<=today),reports=pastReports.filter(r=>r.date.end>=window.start&&r.date.start<=window.end);if(!reports.length)return [];
  return [{...record,reports:pastReports,matchedReports:reports,latest:reports[0]}];
 }).sort((a,b)=>b.latest.date.end.localeCompare(a.latest.date.end)||a.id.localeCompare(b.id));
 const pageCount=Math.max(1,Math.ceil(rows.length/12)),page=Math.max(0,Math.min(filter.page,pageCount-1));return {rows,total:rows.length,page,pageCount,pageRows:rows.slice(page*12,(page+1)*12),window};
}
