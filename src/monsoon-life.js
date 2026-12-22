import * as T from 'three';
import { student, buggy, contactShadow } from './player-models.js';
import { marineLayout } from './marine-drive-layout.js';
import { acadWorld } from './academic-doors.js';
import { RB } from './roundabout.js';

const loop = points => new T.CatmullRomCurve3(points.map(([x,z]) => new T.Vector3(x,0,z)), true);
const arc = (x,z,r,a,b,n) => Array.from({length:n},(_,i) => {
  const angle = a+(b-a)*i/n;
  return [x+r*Math.cos(angle), z+r*Math.sin(angle)];
});

// Keep every return leg on a real path. Arc-length sampling avoids speed
// changes at closely spaced knots on the bends.
function driveCircuit() {
  const { outer, inner } = marineLayout();
  return loop([...outer.slice(0,12), ...arc(70,-117,12.8,-.88,5.15,14),
    ...inner.slice().reverse(), ...arc(RB.x,RB.z,RB.r,.83,6.36,24)]);
}
function lawnCircuit() {
  return loop([[-2,-5],[-2,-30],[-1.65,-32],[1.65,-32],[2,-30],[2,-5],
    [3.8,-2.1],[25,-2.1],[29,-1.6],[29,1.6],[25,2.1],[4,2.1],
    [2,5],[2,29],[1.6,32],[-1.6,32],[-2,29],[-2,5],
    [-4,2.1],[-29,2.1],[-33,1.6],[-33,-1.6],[-29,-2.1],[-4,-2.1]]
    .map(([u,v])=>acadWorld(-244.4+u,-81.5+v)));
}

export function campusLife(scene) {
  const group = new T.Group();
  group.name = 'Evening walk';
  scene.add(group);
  const circle = loop(arc(RB.x,RB.z,27.35,-1.59,2*Math.PI-1.59,48));
  const road = driveCircuit(), lawn = lawnCircuit();
  const cast = [];
  function add(track, start, pace, side, shirt, hair, scale, vehicle = false) {
    const walker = student({skin: shirt%3+1, hair, shirt, bag:hair%3, trousers:shirt%4});
    const root = new T.Group(), shadow = contactShadow();
    root.add(walker.root, shadow);
    walker.root.scale.setScalar(scale);
    shadow.scale.set(vehicle ? 1.72 : .81, vehicle ? 3.1 : .66, 1);
    shadow.position.y = .012;
    const cart = vehicle ? buggy() : null;
    if (cart) {
      root.add(cart.root);
      walker.root.position.set(.31,0,.12);
    }
    group.add(root);
    cast.push({track, dist:start, pace, side, walker, root, cart, scale, length:track.getLength()});
    return root;
  }
  const passing = add(road,road.getLength()-97,6.1,0,5,3,1,true);
  add(circle,1,1.19,0,3,2,.96);
  add(circle,.35,1.19,-.64,0,1,1.04);
  add(road,39,1.31,1.98,2,0,1);
  add(road,39.7,1.31,1.34,5,2,.94);
  add(road,138,1.56,-1.93,1,1,1.02);
  add(lawn,12,1.25,.34,2,2,.95);
  add(lawn,11.63,1.25,-.34,0,0,1.03);
  add(lawn,136,1.5,0,5,3,1);
  const point = new T.Vector3(), tangent = new T.Vector3();
  function update(dt, eye, enabled) {
    group.visible = enabled;
    if (!enabled) return null;
    for (const a of cast) {
      const { track, root, cart, walker } = a;
      const t = (a.dist % a.length)/a.length;
      track.getPointAt(t,point);
      root.visible = point.distanceToSquared(eye) < (cart ? 145 : 82)**2;
      if (!root.visible) { a.dist += dt*a.pace; continue; }
      track.getTangentAt(t,tangent);
      point.x += a.side*tangent.z; point.z -= a.side*tangent.x;
      // Step aside as a walker approaches the player, keeping pairs apart.
      if (!cart && eye.y < 3) {
        const dx = eye.x-point.x, dz = eye.z-point.z;
        const offset = dx*tangent.z-dz*tangent.x;
        const avoid = (1-T.MathUtils.smoothstep(Math.hypot(dx,dz),.5,2.8))*Math.max(0,.91-Math.abs(offset));
        const shift = (offset > 0 ? -1 : 1)*avoid;
        point.x += tangent.z*shift; point.z -= tangent.x*shift;
      }
      point.y = track === circle ? .093 : track === lawn ? .078 : .074;
      root.position.copy(point);
      root.rotation.y = Math.atan2(-tangent.x,-tangent.z);
      const ahead = (eye.x-point.x)*tangent.x + (eye.z-point.z)*tangent.z;
      const across = (eye.x-point.x)*tangent.z - (eye.z-point.z)*tangent.x;
      const yieldToPlayer = cart && eye.y<3 && Math.abs(across)<1.28 && ahead>0;
      const speed = yieldToPlayer ? a.pace*T.MathUtils.smoothstep(ahead,2.3,7) : a.pace;
      a.dist += dt*speed;
      walker.pose(a.dist*4.4/a.scale,1,0,!!cart,0);
      if (cart) cart.animate({roll:-a.dist/.255,steer:0},speed<4);
    }
    return passing.visible ? passing.position : null;
  }
  return { update };
}
