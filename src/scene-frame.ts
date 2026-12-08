// The overview has one camera for all industrial bands. Its framing does not
// depend on the number, contents, or location of any potential preview.
export type Rect = {left:number; right:number; top:number; bottom:number};
export type Point2 = {x:number; y:number};
export function sceneFrame(viewport:string, overview:boolean, pan:Point2 = {x:0,y:0}) {
  const [width,height] = viewport.split('x').map(Number);
  const intrinsic = Math.min(width / 1600, height / 900);
  // A fixed 100-unit border covers the measured 75.4-unit shortfall at the
  // bank host. Include the viewport letterbox in the usable canvas.
  const frameWidth = overview ? 1600 + 2 * 100 : 1600;
  const scale = Math.min(width/frameWidth,height/900);
  const left = (width - 1600*scale)/2 + pan.x*scale;
  const top = (height - 900*scale)/2 + pan.y*scale;
  const toWorld = (r:Rect):Rect => ({
    left:(r.left-left)/scale, right:(r.right-left)/scale,
    top:(r.top-top)/scale, bottom:(r.bottom-top)/scale
  });
  const ratio=scale/intrinsic;
  return {scale,toWorld,bounds:toWorld({left:0,top:0,right:width,bottom:height}),
    transform:`translate(${800*(1-ratio)} ${450*(1-ratio)}) scale(${ratio})`};
}
export function hitsRect(p:Point2,r:number,box:Rect) {
  const dx=Math.max(box.left-p.x,0,p.x-box.right),dy=Math.max(box.top-p.y,0,p.y-box.bottom);
  return dx*dx+dy*dy<r*r;
}
