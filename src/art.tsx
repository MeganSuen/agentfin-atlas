import React from 'react';
import {layers} from './engine';
import {BAND_TINTS as bandTints,BAND_LIGHTS as bandLights,BAND_OVERVIEW} from './band-material';
import overviewPlanet from './assets/cosmos/overview-planet-20261203.webp?inline';
import overviewSky from './assets/cosmos/overview-sky-20261203.webp?inline';
import mineralSurface from './assets/cosmos/mineral-20261128.webp?inline';
const paths:Record<string,React.ReactNode>={
  layers:<><path d="M2 10 16 3l14 7-14 7ZM3 17l13 7 13-7M3 24l13 7 13-7"/></>,
  back:<path d="m20 6-10 10 10 10"/>,
  overview:<path d="M4 4h9v9H4ZM19 4h9v9h-9ZM4 19h9v9H4ZM19 19h9v9h-9Z"/>,
  search:<><circle cx="13" cy="13" r="9"/><path d="m20 20 8 8"/></>,
  compass:<><circle cx="16" cy="16" r="13"/><path d="m21 11-3 7-7 3 3-7Z"/></>,
  message:<><path d="M28 13c0 7-6 11-13 11h-3l-6 5 1-7c-3-2-4-5-4-8C3 7 8 3 16 3c7 0 12 4 12 10Z"/><path d="M10 14h.1m6 0h.1m6 0h.1" strokeWidth="2.2"/></>,
  external:<path d="M17 4h11v11M28 4 14 18M24 18v10H4V8h10"/>,
  person:<><circle cx="13" cy="8" r="5.5"/><path d="M2 28v-3c0-9 22-9 22 0v3m4-5 3 2v4"/></>,
  'person-add':<><circle cx="12" cy="8" r="5.5"/><path d="M1 28v-3c0-9 22-9 22 0v3m5-15v12m-6-6h12"/></>,
  people:<><circle cx="12" cy="9" r="5"/><circle cx="25" cy="11" r="4"/><path d="M2 29v-3c0-11 20-11 20 0v3ZM24 19c6 0 8 4 8 9"/></>,
  building:<><path d="M1 12 16 3l15 9ZM4 29h24M1 32h30M7 14v12M16 14v12M25 14v12"/></>,
  document:<><path d="M7 2h14l6 6v23H7ZM21 2v7h6M12 15h10M12 21h10M12 27h6"/></>,
  code:<><path d="m10 9-8 8 8 8M23 9l8 8-8 8M20 3l-7 29"/></>,
  cube:<><path d="M16 2 29 9v15l-13 8L3 24V9ZM3 9l13 8 13-8M16 17v15M9 6l13 8"/></>,
  database:<><ellipse cx="16" cy="6" rx="12" ry="5"/><path d="M4 6v20c0 7 24 7 24 0V6M4 13c0 7 24 7 24 0M4 20c0 7 24 7 24 0"/></>,
  book:<><path d="M16 7C11 3 6 3 2 5v24c5-2 10-2 14 1 4-3 9-3 14-1V5c-5-2-10-2-14 2ZM16 7v23"/></>,
  chart:<><path d="M3 2v28h28M8 23h4V13H8ZM17 23h4V5h-4ZM26 23h4V10h-4"/></>,
  cloud:<><path d="M9 28C-3 28-2 11 8 11 10-2 29 0 28 14c9 0 10 14-1 14Z"/></>,
  server:<><rect x="3" y="2" width="27" height="12" rx="2"/><rect x="3" y="20" width="27" height="12" rx="2"/><path d="M8 8h1M8 26h1M17 8h9M17 26h9"/></>,
  workflow:<><circle cx="6" cy="8" r="5"/><circle cx="27" cy="25" r="5"/><circle cx="6" cy="27" r="5"/><path d="M11 8h9q7 0 7 12M6 13v9"/></>,
  wallet:<><rect x="2" y="5" width="29" height="26" rx="4"/><path d="M7 5V1h18v4M23 14h8v11h-8q-7-5 0-11Z"/><circle cx="24" cy="19" r="1"/></>,
  shop:<><path d="M2 12h29L27 2H6ZM4 12v19h24V12M11 31V20h10v11M2 12c0 8 9 8 9 0 0 8 10 8 10 0 0 8 10 8 10 0"/></>,
  calendar:<><rect x="3" y="5" width="27" height="27" rx="3"/><path d="M3 13h27M10 1v8M23 1v8M10 20h4M20 20h4M10 26h4"/></>,
  play:<><rect x="2" y="3" width="29" height="27" rx="3"/><path d="m12 9 12 8-12 8Z"/></>,
  science:<><path d="M11 2h11M13 2v10L3 29q-2 3 2 3h24q3 0 1-3L20 12V2M8 22h17"/><circle cx="14" cy="26" r="1"/></>,
  industry:<><path d="M2 31V14l10-7v10l10-7v21ZM23 31V2h6v29M7 24h3M16 24h3"/></>,
  education:<><path d="M1 11 16 3l16 8-16 8ZM7 15v11c7 5 13 5 20 0V15M32 11v15"/></>,
  health:<><path d="M11 2h11v9h9v11h-9v10H11V22H1V11h10Z"/></>,
  monitor:<><rect x="2" y="3" width="29" height="21" rx="2"/><path d="M16 24v8M9 32h14"/></>,
  box:<><path d="M2 10 16 2l15 8v21H2ZM2 10h29M16 10v21M8 19h3M22 19h3"/></>,
  shield:<><path d="M16 2 29 7v10c0 8-7 13-13 16C10 30 3 25 3 17V7ZM16 7v20M9 14h14"/></>,
 };
export const Glyph=React.memo(function Glyph({name,size=32}:{name:string;size?:number}){

 return <svg width={size} height={size} viewBox="-2 -2 38 38" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]||paths.layers}</svg>;
});

// One distant key light, different material responses. Geometry and hit areas
// belong to the scene engine; this module only supplies original static art.
const materialTints:Record<string,string>={support:'#aacceb',foundation:'#91c9ec',development:'#8abbe9',operation:'#b0c3ef',application:'#add9f7'};
const materialMids:Record<string,string>={support:'#5485b4',foundation:'#438fca',development:'#4a8dd6',operation:'#688fd4',application:'#649fe0'};
export const Defs=React.memo(function Defs(){return <defs>
 {layers.map(l=><React.Fragment key={l.id}>
  <linearGradient id={'overview-band-'+l.id} x1=".06" y1="0" x2=".72" y2="1">
   <stop stopColor={BAND_OVERVIEW[l.id].base} stopOpacity=".18"/>
   <stop offset=".34" stopColor={BAND_OVERVIEW[l.id].base} stopOpacity=".24"/>
   <stop offset=".63" stopColor={BAND_OVERVIEW[l.id].base} stopOpacity={BAND_OVERVIEW[l.id].near}/>
   <stop offset=".83" stopColor={BAND_OVERVIEW[l.id].edge} stopOpacity=".32"/>
   <stop offset="1" stopColor={BAND_OVERVIEW[l.id].base} stopOpacity=".36"/>
  </linearGradient>
  <linearGradient id={'overview-band-focus-'+l.id} x1=".06" y1="0" x2=".72" y2="1">
   <stop stopColor={BAND_OVERVIEW[l.id].base} stopOpacity=".27"/>
   <stop offset=".34" stopColor={BAND_OVERVIEW[l.id].base} stopOpacity=".35"/>
   <stop offset=".63" stopColor={BAND_OVERVIEW[l.id].base} stopOpacity={BAND_OVERVIEW[l.id].near+.15}/>
   <stop offset=".83" stopColor={BAND_OVERVIEW[l.id].edge} stopOpacity=".47"/>
   <stop offset="1" stopColor={BAND_OVERVIEW[l.id].base} stopOpacity=".48"/>
  </linearGradient>
  <linearGradient id={'overview-edge-'+l.id} x1="0" y1=".05" x2=".64" y2="1">
   <stop stopColor={BAND_OVERVIEW[l.id].edge} stopOpacity=".06"/>
   <stop offset=".26" stopColor={BAND_OVERVIEW[l.id].edge} stopOpacity=".23"/>
   <stop offset=".43" stopColor={BAND_OVERVIEW[l.id].edge} stopOpacity=".11"/>
   <stop offset=".68" stopColor={BAND_OVERVIEW[l.id].edge} stopOpacity=".58"/>
   <stop offset=".84" stopColor={BAND_OVERVIEW[l.id].edge} stopOpacity=".75"/>
   <stop offset="1" stopColor={BAND_OVERVIEW[l.id].ice} stopOpacity=".24"/>
  </linearGradient>
  <radialGradient id={'overview-luster-'+l.id} cx={l.id==='application'?'44%':l.id==='support'?'76%':'60%'} cy="82%" r="39%">
   <stop stopColor={BAND_OVERVIEW[l.id].ice} stopOpacity=".38"/>
   <stop offset=".25" stopColor={BAND_OVERVIEW[l.id].edge} stopOpacity=".19"/>
   <stop offset=".76" stopColor={BAND_OVERVIEW[l.id].base} stopOpacity=".05"/>
   <stop offset="1" stopColor={BAND_OVERVIEW[l.id].base} stopOpacity="0"/>
  </radialGradient>
  <radialGradient id={'sphere-'+l.id} cx="23%" cy="16%" r="93%">
   <stop stopColor="#eff9ff"/><stop offset=".14" stopColor={materialTints[l.id]}/><stop offset=".31" stopColor={materialMids[l.id]}/><stop offset=".47" stopColor="#356da4"/><stop offset=".65" stopColor="#193f70"/><stop offset=".86" stopColor="#082447"/><stop offset="1" stopColor="#03132b"/>
  </radialGradient>
  <radialGradient id={'small-body-'+l.id} cx="27%" cy="23%" r="81%">
   <stop stopColor="#f0faff"/><stop offset=".18" stopColor="#c5e5ff"/><stop offset=".4" stopColor={materialTints[l.id]}/><stop offset=".56" stopColor={materialMids[l.id]}/><stop offset=".75" stopColor="#1d538a"/><stop offset=".9" stopColor="#092951"/><stop offset="1" stopColor="#03132d"/>
  </radialGradient>
  <linearGradient id={'layer-chip-'+l.id} x1="0" y1="0" x2=".2" y2="1"><stop stopColor={bandTints[l.id]} stopOpacity=".32"/><stop offset=".45" stopColor="#0d2232" stopOpacity=".86"/><stop offset="1" stopColor="#091b2a" stopOpacity=".91"/></linearGradient>
  <linearGradient id={'layer-chip-active-'+l.id} x1="0" y1="0" x2=".2" y2="1"><stop stopColor={bandTints[l.id]} stopOpacity=".6"/><stop offset=".5" stopColor="#183444" stopOpacity=".94"/><stop offset="1" stopColor="#0c1c2a" stopOpacity=".96"/></linearGradient>
  <linearGradient id={'orbit-'+l.id} x1="0" y1=".05" x2="1" y2=".9"><stop stopColor={l.color} stopOpacity=".08"/><stop offset=".38" stopColor={materialTints[l.id]} stopOpacity=".4"/><stop offset=".64" stopColor={l.color}/><stop offset="1" stopColor={materialTints[l.id]} stopOpacity=".16"/></linearGradient>
  <linearGradient id={'band-surface-'+l.id} x1=".08" y1="0" x2=".75" y2="1">
   <stop stopColor={bandTints[l.id]} stopOpacity=".12"/><stop offset=".28" stopColor={bandTints[l.id]} stopOpacity=".19"/><stop offset=".47" stopColor={bandTints[l.id]} stopOpacity=".28"/><stop offset=".66" stopColor={bandTints[l.id]} stopOpacity=".6"/><stop offset=".84" stopColor={bandTints[l.id]} stopOpacity=".9"/><stop offset="1" stopColor={bandTints[l.id]} stopOpacity=".62"/>
  </linearGradient>
  <linearGradient id={'band-fiber-light-'+l.id} x1="0" y1="0" x2="1" y2=".25"><stop stopColor={bandLights[l.id]} stopOpacity="0"/><stop offset=".22" stopColor={bandLights[l.id]} stopOpacity=".24"/><stop offset=".53" stopColor={bandLights[l.id]} stopOpacity=".58"/><stop offset=".83" stopColor={bandLights[l.id]} stopOpacity=".18"/><stop offset="1" stopColor={bandLights[l.id]} stopOpacity="0"/></linearGradient>
  {/* Original static laminar streaks, clipped by the actual ribbon envelope.
      A single reusable tile per layer adds no geometry work during hover. */}
  <pattern id={'band-fiber-'+l.id} width="384" height="112" patternUnits="userSpaceOnUse" patternTransform="rotate(-7)">
   <path d="M-12 53C44 26 104 74 176 53S296 28 396 48" fill="none" stroke={'url(#band-fiber-light-'+l.id+')'} strokeWidth="9" opacity=".16"/>
   <path d="M-12 53C44 26 104 74 176 53S296 28 396 48" fill="none" stroke={'url(#band-fiber-light-'+l.id+')'} strokeWidth="3" opacity=".25"/>
   <path d="M-18 91C69 105 107 68 205 85S314 113 398 88" fill="none" stroke={'url(#band-fiber-light-'+l.id+')'} strokeWidth="6" opacity=".18"/>
   <path d="M12 18C94 3 139 37 208 23S307 7 371 21" fill="none" stroke={'url(#band-fiber-light-'+l.id+')'} strokeWidth="1.2" opacity=".28"/>
  </pattern>
 </React.Fragment>)}
 <linearGradient id="band-label-rim" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#c5dce6" stopOpacity=".82"/><stop offset=".5" stopColor="#9ab7c8" stopOpacity=".38"/><stop offset="1" stopColor="#648294" stopOpacity=".44"/></linearGradient>
 <linearGradient id="overview-glint" x1="0" x2="1" y1="0" y2=".15">
  <stop stopColor="#48AFF4" stopOpacity="0"/><stop offset=".28" stopColor="#48AFF4" stopOpacity=".57"/>
  <stop offset=".50" stopColor="#DCF5FF" stopOpacity=".98"/><stop offset=".68" stopColor="#6DC4FA" stopOpacity=".46"/><stop offset="1" stopColor="#48AFF4" stopOpacity="0"/>
 </linearGradient>
 <radialGradient id="overview-body" cx="28%" cy="23%" r="80%" fx="17%" fy="10%">
  <stop stopColor="#BDE4FF"/><stop offset=".28" stopColor="#397FBC"/><stop offset=".57" stopColor="#15375E"/><stop offset="1" stopColor="#041323"/>
 </radialGradient>
 <radialGradient id="overview-preview-child" cx="28%" cy="23%" r="80%" fx="17%" fy="10%">
  <stop stopColor="#C0C8CE"/><stop offset=".28" stopColor="#5B6570"/><stop offset=".57" stopColor="#303A44"/><stop offset="1" stopColor="#141B22"/>
 </radialGradient>
 <radialGradient id="overview-preview-film" cx="50%" cy="49%" r="51%">
  <stop stopColor="#91C9F1" stopOpacity=".034"/><stop offset=".70" stopColor="#629DD0" stopOpacity=".037"/>
  <stop offset=".89" stopColor="#89BEE8" stopOpacity=".092"/><stop offset=".973" stopColor="#ABCDEC" stopOpacity=".19"/>
  <stop offset="1" stopColor="#78B0DE" stopOpacity=".068"/>
 </radialGradient>
 <linearGradient id="overview-preview-edge" x1="0" y1=".04" x2=".8" y2=".98">
  <stop stopColor="#EDF9FF" stopOpacity=".86"/><stop offset=".36" stopColor="#A6D5F7" stopOpacity=".65"/>
  <stop offset=".68" stopColor="#74ACD4" stopOpacity=".37"/><stop offset="1" stopColor="#B5DDF5" stopOpacity=".64"/>
 </linearGradient>
 <radialGradient id="overview-core" cx="28%" cy="23%" r="85%" fx="15%" fy="9%">
  <stop stopColor="#D6F1FF"/><stop offset=".20" stopColor="#68B5F2"/><stop offset=".45" stopColor="#236DB8"/><stop offset=".72" stopColor="#0B2C60"/><stop offset="1" stopColor="#031124"/>
 </radialGradient>
 <radialGradient id="overview-gold" cx="28%" cy="23%" r="91%" fx="21%" fy="12%">
  <stop stopColor="#FFF1C4"/><stop offset=".23" stopColor="#E5B867"/><stop offset=".52" stopColor="#A67536"/><stop offset="1" stopColor="#392A19"/>
 </radialGradient>
 <radialGradient id="overview-terminator" cx="16%" cy="11%" r="100%">
  <stop offset=".25" stopColor="#000" stopOpacity="0"/><stop offset=".54" stopColor="#021029" stopOpacity=".05"/>
  <stop offset=".78" stopColor="#010D23" stopOpacity=".45"/><stop offset="1" stopColor="#020D22" stopOpacity=".68"/>
 </radialGradient>
 <linearGradient id="overview-planet-rim" x1="0" y1="0" x2=".92" y2=".84">
  <stop stopColor="#E5F7FF"/><stop offset=".30" stopColor="#83C7EF" stopOpacity=".75"/><stop offset=".73" stopColor="#3B9BEC" stopOpacity=".24"/><stop offset="1" stopColor="#578EBF" stopOpacity=".55"/>
 </linearGradient>
 <linearGradient id="overview-atmosphere" x1="0" y1=".1" x2=".75" y2="1">
  <stop stopColor="#F5FAFF"/><stop offset=".42" stopColor="#75D1FF" stopOpacity=".85"/><stop offset=".8" stopColor="#308DFA" stopOpacity=".40"/><stop offset="1" stopColor="#478FD4" stopOpacity=".04"/>
 </linearGradient>
 <radialGradient id="overview-corona" cx="34%" cy="28%" r="73%">
  <stop offset=".5" stopColor="#69BBFC" stopOpacity=".06"/><stop offset=".65" stopColor="#57B1F9" stopOpacity=".12"/><stop offset=".87" stopColor="#429BE5" stopOpacity=".04"/><stop offset="1" stopColor="#429BE5" stopOpacity="0"/>
 </radialGradient>
 <linearGradient id="overview-gold-orbit" x1="0" y1="1" x2="1" y2=".35">
  <stop stopColor="#8D6127" stopOpacity=".20"/><stop offset=".26" stopColor="#E8BF72" stopOpacity=".55"/><stop offset=".64" stopColor="#FFD998" stopOpacity=".72"/><stop offset=".84" stopColor="#FFEEBD"/><stop offset="1" stopColor="#E8BF72" stopOpacity=".30"/>
 </linearGradient>
 <radialGradient id="core-body" cx="23%" cy="16%" r="93%"><stop stopColor="#edf9ff"/><stop offset=".13" stopColor="#b5dff8"/><stop offset=".3" stopColor="#78b5df"/><stop offset=".46" stopColor="#3d7db4"/><stop offset=".64" stopColor="#1b4d7c"/><stop offset=".84" stopColor="#09294d"/><stop offset="1" stopColor="#03132a"/></radialGradient>
 <radialGradient id="planet-dark" cx="23%" cy="16%" r="93%"><stop offset=".35" stopColor="#000" stopOpacity="0"/><stop offset=".68" stopColor="#01060d" stopOpacity=".15"/><stop offset=".9" stopColor="#01050b" stopOpacity=".76"/><stop offset="1" stopColor="#000309" stopOpacity=".93"/></radialGradient>
 <radialGradient id="planet-shadow"><stop offset=".25" stopColor="#000" stopOpacity=".65"/><stop offset="1" stopColor="#000" stopOpacity="0"/></radialGradient>
 <linearGradient id="planet-rim" x1="0" y1="0" x2="1" y2=".85"><stop stopColor="#d8eeff" stopOpacity=".8"/><stop offset=".32" stopColor="#90c7f0" stopOpacity=".45"/><stop offset=".68" stopColor="#2c5583" stopOpacity=".08"/><stop offset="1" stopColor="#699bcb" stopOpacity=".25"/></linearGradient>
 <linearGradient id="small-reflection" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#effaff" stopOpacity=".95"/><stop offset=".42" stopColor="#c6e8ff" stopOpacity=".45"/><stop offset=".62" stopColor="#82b9ed" stopOpacity=".12"/><stop offset="1" stopColor="#85c5f9" stopOpacity=".6"/></linearGradient>
 <path id="small-planet-relief" d="M-77-57A96 96 0 0 1 11-95M47 83A96 96 0 0 0 94 17" fill="none" stroke="url(#small-reflection)" strokeWidth="4.8"/>
 <linearGradient id="orbit-rim" x1=".1" y1="0" x2=".85" y2="1"><stop stopColor="#9aaebd" stopOpacity=".18"/><stop offset=".36" stopColor="#aec9d5" stopOpacity=".32"/><stop offset=".64" stopColor="#d4e6eb"/><stop offset="1" stopColor="#9ca4c9" stopOpacity=".15"/></linearGradient>
 <radialGradient id="band-sheen" cx="36%" cy="79%" r="53%"><stop stopColor="#d9e9ef" stopOpacity=".38"/><stop offset=".36" stopColor="#b9cfdd" stopOpacity=".18"/><stop offset=".78" stopColor="#8cabbf" stopOpacity="0"/></radialGradient>
 <radialGradient id="core-corona"><stop offset=".63" stopColor="#8fc9ff" stopOpacity="0"/><stop offset=".79" stopColor="#8fc9ff" stopOpacity=".06"/><stop offset=".83" stopColor="#aedbff" stopOpacity=".09"/><stop offset="1" stopColor="#689ed7" stopOpacity="0"/></radialGradient>
 <radialGradient id="opc-gold-sphere" cx="23%" cy="16%" r="93%"><stop stopColor="#ffedc9"/><stop offset=".14" stopColor="#e5cea0"/><stop offset=".33" stopColor="#b69a65"/><stop offset=".53" stopColor="#7b5c32"/><stop offset=".73" stopColor="#3b2b17"/><stop offset="1" stopColor="#09090a"/></radialGradient>
 <linearGradient id="opc-rim" x1="0" y1="0" x2="1" y2=".85"><stop stopColor="#f1e3bb" stopOpacity=".85"/><stop offset=".45" stopColor="#b99b63" stopOpacity=".4"/><stop offset=".7" stopColor="#4d3c24" stopOpacity=".1"/><stop offset="1" stopColor="#b09566" stopOpacity=".35"/></linearGradient>
 <radialGradient id="opc-halo"><stop offset=".65" stopColor="#e8bf71" stopOpacity="0"/><stop offset=".78" stopColor="#e8bf71" stopOpacity=".11"/><stop offset="1" stopColor="#e8bf71" stopOpacity="0"/></radialGradient>
 <clipPath id="material-clip"><circle r="99"/></clipPath>
 <image id="overview-globe" href={overviewPlanet} x="-100" y="-100" width="200" height="200" pointerEvents="none"/>
 <g id="mineral-strata" clipPath="url(#material-clip)"><image href={mineralSurface} x="-100" y="-100" width="200" height="200" opacity=".32" preserveAspectRatio="xMidYMid slice"/></g>
 <g id="core-strata" clipPath="url(#material-clip)"><image href={mineralSurface} x="-100" y="-100" width="200" height="200" opacity=".24" preserveAspectRatio="xMidYMid slice"/></g>
 </defs>});

export const PlanetMaterial=React.memo(function PlanetMaterial({layer,core=false,application=false,opc=false,overview=false,previewChild=false,active=false}:{layer:string;core?:boolean;application?:boolean;opc?:boolean;overview?:boolean;previewChild?:boolean;active?:boolean}){
 const body=overview?(opc?'overview-gold':core?'overview-core':previewChild?'overview-preview-child':'overview-body'):
  (opc?'opc-gold-sphere':core?'core-body':'sphere-'+layer);
 const rim=opc?'url(#opc-rim)':overview?'url(#overview-planet-rim)':'url(#planet-rim)';
 const strata=overview&&!opc?'#overview-globe':core||overview?'#core-strata':'#mineral-strata';
 const accent=overview?'M-95 23A98 98 0 0 1 28-94':'M-78-59A98 98 0 0 1 13-97';
 return <>
  <ellipse pointerEvents="none" cx={overview?12:18} cy={overview?17:21} rx={overview?112:116} ry={overview?108:106} fill="url(#planet-shadow)"/>
  {(core||opc)&&<circle pointerEvents="none" r={overview&&core?130:125} fill={core?(overview?'url(#overview-corona)':'url(#core-corona)'):'url(#opc-halo)'}/>}
  <circle className={'sphere'+(opc?' opc-sphere':'')+(core?' core-sphere':'')} r="100"
   fill={`url(#${body})`} stroke={active?(overview?BAND_OVERVIEW[layer].ice:materialTints[layer]||'#d2e7ef'):rim}
   strokeWidth={active?2.8:overview?1.5:1}/>
  <use pointerEvents="none" href={strata} opacity={overview?(opc?.67:core?.86:previewChild?.23:.78):opc?.5:1}/>
  <circle pointerEvents="none" r="99" visibility={overview&&!opc?'hidden':'visible'} fill={overview?'url(#overview-terminator)':'url(#planet-dark)'} opacity={overview?.56:1}/>
  <path pointerEvents="none" d={accent} fill="none" stroke={opc?'#FFF1C4':overview?'url(#overview-atmosphere)':'#e5f5f6'}
   strokeWidth={core?1.7:1.25} strokeOpacity={overview?(core?.85:.65):opc?.58:.43}/>
  {application&&<path pointerEvents="none"
   d={overview?'M-149 40C-143 85-28 95 71 61C133 40 166-2 146-36C135-52 109-56 87-51':'M36 91A98 98 0 0 0 96 20'}
   fill="none" stroke={overview?'url(#overview-gold-orbit)':'#87bfca'} strokeWidth={overview?1.2:1} strokeOpacity={overview?1:.42}/>}
 </>;
});

// One backing layer stays in place through the camera transition.
export const Background=React.memo(function Background(){
 return <img className="cosmic-background overview-sky" src={overviewSky} alt="" aria-hidden="true"/>;
});
