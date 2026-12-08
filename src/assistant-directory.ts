import {data,queries} from './engine';
import {canonicalRegion,isWithin,locationIn,validLocation} from './geography';
import type {GeoDefinition} from './geography';
import {classificationCatalogue} from './search';
import type {AtlasTarget,RegionSelection,TargetKind} from './assistant-contract';

type Location = {subject_id?:string;community_id?:string;place?:unknown;query_eligible?:boolean;conflict?:boolean;public?:boolean};
export const geography=(data as unknown as {geography:{node_definitions:Record<string,GeoDefinition>;records:Location[];community_records:Location[]}}).geography;
const definitions=geography.node_definitions;
const direct=new Set(['CN-P-11','CN-P-12','CN-P-31','CN-P-50']);
const provinces=Object.values(definitions).filter(node=>!node.parent_id&&(node.level==='province'||node.level==='region'));
const sort=(a:GeoDefinition,b:GeoDefinition)=>a.sort-b.sort||a.name.localeCompare(b.name,'zh-CN');
const provinceName=(node:GeoDefinition)=>direct.has(node.id)&&!node.name.endsWith('市')?node.name+'市':node.name;
export const regionDirectory=provinces.map(node=>({...node,name:provinceName(node)})).sort((a,b)=>a.id==='CN-P-31'?-1:b.id==='CN-P-31'?1:sort(a,b));
const cityName=(node:GeoDefinition)=>node.level==='city' && /[\p{Script=Han}]/u.test(node.name) && !/(市|自治州|地区|盟)$/.test(node.name)?node.name+'市':node.name;
export const regionLevels=(provinceId:string)=>Object.values(definitions).filter(node=>
  node.level===(direct.has(provinceId)?'district':'city') && isWithin(definitions,node.id,provinceId) &&
  canonicalRegion(data,node.id)===node.id).sort(sort);
export const subregionLabel=cityName;
export const subregionHeading=(provinceId:string)=>direct.has(provinceId)?'区':'市';
export const regionKey=(r:RegionSelection)=>r.subregionId??r.provinceId;
export const regionText=(r:RegionSelection)=>[definitions[r.provinceId]&&provinceName(definitions[r.provinceId]),r.subregionId ? cityName(definitions[r.subregionId]) : null].filter(Boolean).join(' / ');
export function resolveRegion(r:RegionSelection):RegionSelection|null {
  const provinceId=canonicalRegion(data,r.provinceId),subregionId=r.subregionId&&canonicalRegion(data,r.subregionId);
  if(!regionDirectory.some(node=>node.id===provinceId))return null;
  if(subregionId&&subregionId!==provinceId&&!regionLevels(provinceId).some(node=>node.id===subregionId))return null;
  return {provinceId,subregionId:subregionId===provinceId?null:subregionId};
}

export const industryDirectory=classificationCatalogue(queries);
export const normalizeName=(text:string)=>text.normalize('NFKC').toLowerCase().replace(/[\s·（）()／/]/g,'');
type PublicRow={public?:boolean;is_test?:boolean;data_scope?:string;name?:string;display_name?:string;aliases?:string|string[]};
export const isPublic=(row:PublicRow|null|undefined)=>!!row&&row.public!==false&&!row.is_test&&
  !['internal','restricted','government_restricted','test_fixture','research_note'].includes(row.data_scope??'');
export function locations(kind:'subject'|'community',id:string) {
  return (kind==='subject'?geography.records:geography.community_records).filter(r=>
    (kind==='subject'?r.subject_id:r.community_id)===id&&validLocation(r));
}
export function inRegion(kind:'subject'|'community',id:string,region:RegionSelection) {
  return locations(kind,id).some(row=>locationIn(data,row,[regionKey(region)]));
}
const names=(row:PublicRow)=>[row.display_name,row.name,...(Array.isArray(row.aliases)?row.aliases:(row.aliases??'').split(/[、,，；;|]/))]
  .filter((name):name is string=>!!name).map(normalizeName);
export function atlasTarget(kind:TargetKind,id:string):AtlasTarget|null {
  const row=kind==='classification'?data.classifications[id]:kind==='community'?data.communities[id]:data.subjects[id];
  if (!row || !isPublic(row) || (kind!=='classification'&&(row.assistant_outbound===false||
      data.build_scope==='local_authorized'&&row.assistant_outbound!==true)) || kind==='classification'&&!industryDirectory.some(item=>item.id===id))return null;
  const label=('display_name' in row&&typeof row.display_name==='string'?row.display_name:null)||row.name;
  return {kind,id,label,mode:'atlas'};
}
export function findTargetChoices(kind:TargetKind,text:string,region?:RegionSelection,exactOnly=false):AtlasTarget[] {
  const query=normalizeName(text);
  const exact=new Set<string>(),matches=new Set<string>();
  const collect=(id:string,row:PublicRow)=>{
    if(!isPublic(row))return;
    const aliases=names(row);
    if(query&&aliases.includes(query))exact.add(id);
    if(!exactOnly&&aliases.some(n=>n.includes(query)))matches.add(id);
  };
  if(kind==='classification'){
    const hit=new Set(industryDirectory.filter(n=>normalizeName(n.name).includes(query)).map(n=>n.id));
    for(const node of industryDirectory)if(hit.has(node.id)||[...hit].some(id=>isWithin(data.classifications,id,node.id)))matches.add(node.id);
  } else {
    for(const [id,row] of Object.entries(kind==='subject'?data.subjects:data.communities))collect(id,row);
    if(kind==='subject'&&query)for(const product of Object.values(data.products)){
      const owner=product.owner_id||product.subject_id;
      if(owner)collect(owner,product);
    }
  }
  return [...new Set([...exact,...matches])].flatMap(id=>{
    if(kind!=='classification'&&region&&!inRegion(kind,id,region))return [];
    const target=atlasTarget(kind,id);
    return target?[target]:[];
  });
}
