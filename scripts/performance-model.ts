import {performance} from 'node:perf_hooks';
import fs from 'node:fs';
import {data,queries as q,ref} from '../src/engine';
import {initialView,navigate,initialState} from '../src/navigation';
import {buildScene,trackPath} from '../src/layout';
import {interpolateScene} from '../src/motion';
import {previewPanBounds} from '../src/preview';
const label=process.argv[2]||'after';if(!/^[a-z0-9_-]+$/i.test(label))throw Error('Invalid label');
const scope={fixtures:false},view=initialView(),base=buildScene(view,q,scope);
const expanded=navigate(initialState(),{type:'ZOOM',direction:1},q).view;
const target=buildScene(expanded,q,scope);
const sample=(name:string,action:()=>unknown,count=12)=>{
  action();const times=[];
  for(let i=0;i<count;i++){const start=performance.now();action();times.push(performance.now()-start)}
  times.sort((a,b)=>a-b);return {name,medianMs:times[Math.floor(times.length/2)],p95Ms:times[Math.floor(times.length*.95)]};
};
const results=[
  sample('build-overview',()=>buildScene(view,q,scope)),
  sample('build-expanded',()=>buildScene(expanded,q,scope)),
  sample('minimum-pan-preview-bounds',()=>previewPanBounds(base,q,scope),6),
  sample('hover-application-preview',()=>buildScene(view,q,scope,'classification:V3-APPLICATION')),
  sample('interpolate-30-frames',()=>{for(let i=0;i<30;i++)interpolateScene(base,target,i/29)}),
  sample('track-paths-30-frames',()=>{for(let i=0;i<30;i++)for(const track of Object.values(base.tracks)){trackPath(track,-180,0);trackPath(track,-180,0);trackPath(track,0,180);trackPath(track,0,180)}}),
];
fs.mkdirSync('.local/performance-round1',{recursive:true});fs.writeFileSync('.local/performance-round1/model-'+label+'.json',JSON.stringify({label,registeredSubjects:Object.keys(data.subjects).length,sceneNodes:Object.keys(base.nodes).length,results},null,2)+'\n');
console.log(JSON.stringify({label,sceneNodes:Object.keys(base.nodes).length,results},null,2));
