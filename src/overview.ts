import { keyOf, ref, type ObjectRef, type Scope } from './schema';
import { APP, ROOT, type Queries } from './store';
import type { Placement, Track, Point } from './layout';
import type { View } from './navigation';
import {sceneFrame,hitsRect,type Rect} from './scene-frame';
import {labelLayout} from './label-layout';

type Add = (r: ObjectRef, position: Point | Track, radius: number, role: string,
  parent?: string | null, track?: Track | null, parameter?: number,
  normalOffset?: number, label?: boolean, opacity?: number) => Placement;

/** All overview tiers use the exact rendered industrial-band centerline.
 * Parenthood controls proximity/order, never creates a second orbit in L0. */
export function layoutOverviewOnBands(
  view: View, q: Queries, scope: Scope, bands: Record<string, Track>,
  nodes: Record<string, Placement>, viewport: string, point: (t: Track, a: number, n?: number) => Point, add: Add,
  protectedRects:Rect[]=[],defaultAssistant:Rect|null=null
) {
  // Candidate searches revisit the same quarter-degree centers many times.
  // This cache lives for one layout only, before preview deformation can change
  // a track, and does not retain geometry across scenes or viewport changes.
  const samples=new Map<Track,Map<number,Map<number,Point>>>();
  const sample=(t:Track,a:number,normal=0)=>{
    let offsets=samples.get(t);if(!offsets){offsets=new Map();samples.set(t,offsets)}
    let points=offsets.get(normal);if(!points){points=new Map();offsets.set(normal,points)}
    const key=((a%360)+360)%360;let p=points.get(key);
    if(!p){p=point(t,a,normal);points.set(key,p)}return p;
  };
  const frame=sceneFrame(viewport,true),protectedBoxes=protectedRects.map(frame.toWorld),hudGap=12/frame.scale;
  const nameGuard=defaultAssistant?frame.toWorld(defaultAssistant):null,nameGap=4/frame.scale;
  const desired: Record<string, number[]> = {
    support: [-138, 35], foundation: [-95, 145],
    development: [-150, -55, 70], operation: [-135, -30, 80]
  };
  const roots = q.resolveDisplaySet(ROOT, { fixtures: false }).members.filter(r => r.id !== APP.id);
  const pinned = view.activeBranchKey?.startsWith('layer:') ? view.activeBranchKey.slice(6) : '';
  const assigned = new Map<string, number>();
  const labelSafe = (p: Point, radius: number) =>
    !Object.values(bands).some(t => {if(t.kind!=='band')return false;const anchor=sample(t,180);
      return p.x+radius>anchor.x-64&&p.x-radius<anchor.x+64&&Math.abs(p.y-anchor.y)<radius+26});
  const candidates = Array.from({ length: 1440 }, (_, i) => (i % 2 ? -1 : 1) * Math.ceil(i / 2) * .25);
  function place(r: ObjectRef, target: number, radius: number, role: string, parent: string,
    offset = 0, label = true, opacity = .94, mountedTrack?: Track) {
    const t = mountedTrack || bands['band:' + q.object(r)!.layer];
    // Micropoints have exactly zero normal displacement, including fixtures.
    const normal = radius <= 12 ? 0 : offset;
    // Only protect readable root names at the initial overlay location. Bodies,
    // branches and bubbles may still be covered, and user dragging never repacks.
    const rootNameBoxes=label&&parent===keyOf(ROOT)&&nameGuard?labelLayout(q,r,radius).boxes:[];
    const others = Object.values(nodes).filter(p => p.opacity > .4 && p.key !== keyOf(r));
    let best = target, found = false;
    for (const shift of candidates) {
      const a = target + shift, p = sample(t, a, normal);
      if (p.x < radius + 12 || p.x > 1588 - radius || p.y < 165 + radius || p.y > 824 - radius) continue;
      if(protectedBoxes.some(box=>hitsRect(p,radius+hudGap,box)))continue;
      if(nameGuard&&rootNameBoxes.some(b=>p.x+b.right>nameGuard.left-nameGap&&p.x+b.left<nameGuard.right+nameGap&&p.y+b.bottom>nameGuard.top-nameGap&&p.y+b.top<nameGuard.bottom+nameGap))continue;
      if (!labelSafe(p, radius)) continue;
      // Reserve the central application's readable host+child envelope in the
      // formal layout, rather than dragging an inner neighbour halfway round
      // its band on hover. This is arc allocation, never a hover deformation.
      const app=nodes[keyOf(APP)];
      if(parent===keyOf(ROOT)&&app&&Math.hypot(p.x-app.x,p.y-app.y)<app.r+2*44+12+12+radius)continue;
      if (others.some(o => Math.hypot(p.x - o.x, p.y - o.y) < radius + o.r + (label ? 9 : 4))) continue;
      best = a; found = true; break;
    }
    if (!found) throw new Error('Overview arc capacity exhausted: ' + keyOf(r));
    assigned.set(keyOf(r), best);
    return add(r, t, radius, role, parent, t, best, normal, label, opacity);
  }
  for (const layer of q.store.layers) {
    roots.filter(r => q.object(r)!.layer === layer.id).forEach((r, i) =>
      place(r, desired[layer.id][i], view.density ? 32 : 54,
        view.density ? 'anchor' : 'direct', keyOf(ROOT), 0, true, 1));
  }
  for (const parent of roots) {
    if (pinned && q.object(parent)!.layer !== pinned) continue;
    const children = q.classificationChildren(parent), origin = assigned.get(keyOf(parent))!;
    children.forEach((r, i) => {
      const target = origin + (i % 2 ? 1 : -1) * (12 + Math.floor(i / 2) * 12);
      place(r, target, view.density ? 34 : 7 + i % 3,
        view.density ? 'direct' : 'micro', keyOf(parent), i % 2 ? 6 : -6, !!view.density);
    });
  }
  if (view.density === 2) {
    for (const parent of roots) {
      if (pinned && q.object(parent)!.layer !== pinned) continue;
      for (const child of q.classificationChildren(parent)) {
        const members = q.resolveDisplaySet(child, { fixtures: false }).members;
        const childKey=keyOf(child),center=assigned.get(childKey)!;
        const mountedTrack=bands[nodes[childKey].trackId!];
        members.forEach((r, i) => {
          if (nodes[keyOf(r)]) return; // A shared business remains one world object.
          // A terminal resource uses this mount's actual band, regardless
          // of its default object role or its separate primary mount.
          place(r, center + (i - (members.length - 1) / 2) * 3.5,
            8, 'micro', childKey, 0, false, .82, mountedTrack);
        });
      }
    }
  }
  if (scope.fixtures) {
    for (const f of q.store.testOverlay) {
      const host = nodes[keyOf(f.host_ref)], base = host?.parameter ?? -90;
      place(ref('test_fixture', f.id), base + f.sort * 4.3,
        view.density ? 7 : 5, 'micro', keyOf(f.host_ref), 0, false, .58);
    }
  }
}
