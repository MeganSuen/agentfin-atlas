import {trackPoint,trackPath,type Point,type Track} from './layout';

// Presentation only: the scene's band centers, widths and 7-degree projection
// remain owned by layout.ts. These surfaces never participate in hit testing.
export const BAND_TINTS:Record<string,string>={
 support:'#719fd8',foundation:'#71b5e7',development:'#82aef0',
 operation:'#a8b6ed',application:'#add6fa',
};
export const BAND_LIGHTS:Record<string,string>={
 support:'#c6e0fa',foundation:'#bfE7ff',development:'#c9e1ff',
 operation:'#d4deff',application:'#ddf0ff',
};
export const BAND_OVERVIEW:Record<string,{base:string;edge:string;ice:string;near:number}> = {
 support:{base:'#173B61',edge:'#6FA6CE',ice:'#B5D5E9',near:.34},
 foundation:{base:'#123F78',edge:'#4298E0',ice:'#86C9F8',near:.41},
 development:{base:'#124D76',edge:'#57B4DA',ice:'#A1E3EF',near:.43},
 operation:{base:'#243E78',edge:'#7592CD',ice:'#A9BDEB',near:.40},
 application:{base:'#214D80',edge:'#80CDF7',ice:'#D5EEFF',near:.45},
};
export const BAND_RESPONSE:Record<string,number>={support:.86,foundation:.93,development:1,operation:1.04,application:1.10};
export const BAND_FACE_RATIO=.78;
export const BAND_FEATHER_RATIO=.94;
export type BandMaterialPaths={envelope:string;feather:string;surface:string;glint:string};
const glintStarts:Record<string,number>={support:74,foundation:68,development:79,operation:86,application:88};
const cache=new Map<string,{signature:string;paths:BandMaterialPaths}>();
const line=(points:Point[])=>points.map((p,i)=>(i?'L':'M')+p.x.toFixed(2)+' '+p.y.toFixed(2)).join('');

/** Two closed contours form the translucent ribbon foundation. Broad surface
 * coats reuse the original centerline; no thin outline is introduced.
 * Normal offsets use trackPoint, including rotation and any deformation fields.
 * Cache by actual geometry, excluding opacity, so fades share the same surfaces.
 */
export function bandMaterialPaths(t:Track):BandMaterialPaths{
 if(t.kind!=='band'||t.curve)throw Error('Ribbon material requires an industrial band');
 const signature=JSON.stringify([t.cx,t.cy,t.rx,t.ry,t.width,t.roll||0,t.polar,t.start,t.end,t.fields]);
 const old=cache.get(t.id);if(old?.signature===signature)return old.paths;
 const outside:Point[]=[],inside:Point[]=[],half=t.width/2;
 for(let i=0;i<=128;i++){
  const a=-180+i*360/128;outside.push(trackPoint(t,a,half));inside.push(trackPoint(t,a,-half));
 }
 // Wide satin coats share the original center path. This avoids retessellating
 // three nearly identical annuli during a camera transition.
 const center=trackPath(t,-180,0)+trackPath(t,0,180).replace(/^M/,'L')+'Z';
 const start=glintStarts[t.layer]??79;
 const glint=outside.slice(start,start+11);
 const paths={envelope:line(outside)+'Z'+line(inside.reverse())+'Z',feather:center,surface:center,glint:line(glint)};
 if(cache.size>=32&&!cache.has(t.id))cache.delete(cache.keys().next().value!);
 cache.set(t.id,{signature,paths});return paths;
}
