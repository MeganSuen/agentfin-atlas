export type Kind='root'|'classification'|'business'|'community'|'entry'|'subject'|'product'|'workflow'|'test_fixture'|'archive'|'source';
export type ObjectRef={kind:Kind;id:string};export const keyOf=(r:ObjectRef)=>r.kind+':'+r.id;
export const ref=(kind:Kind,id:string):ObjectRef=>({kind,id});
export type Layer={id:string;name:string;ppt_number:string;color:string;highlight:string;text_color:string};
export type Classification={id:string;name:string;classification_kind:string;layer_id:string;parent_id:string;sort:number;icon?:string;summary?:string;source_ids?:string[]};
export type Fact={id:string;label:string;text:string;status:string;source_ids:string[];as_of:string|null;numeric_kind:string|null;metric_value?:string|null};
export type Business={id:string;kind:'business';name:string;display_name?:string;owner_id:string|null;product_ids:string[];workflow_id?:string;primary_container_id?:string;primary_layer_id:string;sort:number;can_render:boolean;summary?:string;source_ids:string[];is_test?:boolean;[k:string]:unknown};
export type BusinessCard={business_id:string;subject_id:string;product_ids:string[];title:string;operator:string;subtitle:string;facts:Fact[];source_ids:string[];assets:string[];image_placeholder?:boolean;unknown:string[];mode_status:string;is_test?:boolean};
export type Fixture={kind:'test_fixture';id:string;fixture_id:string;name:string;host_ref:ObjectRef;primary_layer_id:string;sort:number;render_role:string;is_fixture:true;summary:string};
export type Evidence={source_ids:string[];status?:string;as_of?:string;relation_id?:string;[k:string]:unknown};
export type ProductRelation={
 id:string;from_ref:ObjectRef;to_ref:ObjectRef;
 relation:'variant_of'|'member_of_product_family';source_ids:string[];status:'public_documented';
};
export type Store={schema:string;package_id:string;version:string;data_version:string;root:{id:string;name:string;kind:'root'};layers:Layer[];classifications:Record<string,Classification>;subjects:Record<string,any>;products:Record<string,any>;businesses:Record<string,Business>;workflows:Record<string,any>;communities:Record<string,any>;entries:Record<string,any>;businessCards:Record<string,BusinessCard>;modePolicy?:{formal_statuses:string[];candidate_statuses:string[]};relations:{mounts:any[];communityLinks:any[];modeLinks:any[];opcSelection:any};legacyNavAliases:Record<string,string>;sources:Record<string,any>;assets:Record<string,any>;archive:Record<string,any>;unresolved:{source_id:string;at:string;status:string}[];testOverlay:Fixture[];build_scope:string};
export type DisplaySet={memberKind:Kind|null;members:ObjectRef[];evidence:Record<string,Evidence[]>;formalCount:number;fixtureCount:number;canFocus:boolean;canPreview:boolean};
export type Scope={fixtures:boolean;audience?:'all'|'opc'};
export type PlanetObject={ref:ObjectRef;key:string;name:string;layer:string;sort:number;icon:string;summary:string;isFixture:boolean};
