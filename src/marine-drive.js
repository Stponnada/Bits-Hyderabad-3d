import { spatialBatches } from './spatial-batches.js';
import { clearOfPaving, clipPaving } from './landscape-paving.js';
import * as THREE from 'three';
import { Geo, addFlatPoly, addRibbon, bbox, pip, distToPoly } from './geo.js';
import { grassTex, plainTex, rng } from './textures.js';
import { surfaceMaterial } from './surfaces.js';
import { blob, merge, plantMaterials } from './plants.js';
import { leafBall } from './flora/sprigs.js';
import { MARINE_LAWNS, marineLayout, sampleLine, offsetPoint } from './marine-drive-layout.js';
import { GARDEN } from './garden.js';

export function buildMarineDrive(scene) {
  const L=marineLayout(), group=new THREE.Group(); group.name='Marine Drive formal landscaping';
  const mesh=(g,m,clip=true)=>{const o=new THREE.Mesh((clip?clipPaving(g,L.paving):g).build(),m);o.receiveShadow=true;group.add(o);return o;};
  const turf=new THREE.MeshStandardMaterial({map:grassTex(),color:'#a9b183',roughness:1});
  const clay=surfaceMaterial('pavers','#b77552');
  const soil=new THREE.MeshStandardMaterial({map:plainTex('#5a4e30',303,.16),roughness:1});
  const laterite=new THREE.MeshStandardMaterial({map:plainTex('#b4683f',307,.14),roughness:1});
  const lawn=new Geo();
  // The Rock Garden models its own sunken lawn, so flat turf is only laid outside it.
  const inGarden=polygon=>GARDEN.poly&&pip(polygon.reduce((t,p)=>t+p[0],0)/polygon.length,polygon.reduce((t,p)=>t+p[1],0)/polygon.length,GARDEN.poly);
  for(const polygon of MARINE_LAWNS)if(!inGarden(polygon))addFlatPoly(lawn,polygon,[],.065,1/7);
  addFlatPoly(lawn,L.garden,[],.065,1/7);mesh(lawn,turf);
  const edging=new Geo();
  for(const polygon of MARINE_LAWNS)addRibbon(edging,polygon,.45,()=>.09,{closed:true,vScale:1/1.6});
  // Surveyed from the drone: a strip of bright laterite between a meandering front path and a straight
  // back path, planted alternately with full flower beds and with small plots two abreast.
  const back=17.2, wave=s=>9.1+1.9*Math.sin((s-L.start)*.17+1.1)+.6*Math.sin(s*.071);
  const bedPoint=(s,d)=>offsetPoint(sampleLine(L.outer,s),d);
  const beds=new Geo(), paths=new Geo(), shrubs=[], flowers=[], random=rng(6281);
  const patch=(s0,s1,d0,d1)=>{                      // d0/d1 run 0 at the front path to 1 at the back path
    const at=(s,t)=>bedPoint(s,wave(s)+.7+(back-.8-wave(s)-.7)*t), a=[], b=[], n=Math.max(1,Math.ceil((s1-s0)/2));
    for(let i=0;i<=n;i++){const s=s0+(s1-s0)*i/n;a.push(at(s,d0));b.push(at(s,d1));}
    const polygon=[...a,...b.toReversed()];addFlatPoly(beds,polygon,[],.115,.4);return polygon;
  };
  const plant=(polygon,step,tall,dense)=>{
    const bounds=bbox(polygon);
    for(let gx=bounds[0];gx<bounds[2];gx+=step)for(let gz=bounds[1];gz<bounds[3];gz+=step){
      const x=gx+(random()-.5)*.35,z=gz+(random()-.5)*.35;
      if(!pip(x,z,polygon)||distToPoly(x,z,polygon)<.3)continue;
      const p={x,z,s:tall*(.8+random()*.35),c:random()>.5?'#6f8446':'#4d6436'};shrubs.push(p);
      if(random()<(dense?.6:.16))flowers.push({plant:p,x:x+.12,z,s:.09+random()*.09,c:random()>.25?'#cbb45c':'#c98f76'});
    }
  };
  const strip=[];
  for(let s=L.start;s<=L.end;s+=1.5)strip.push(bedPoint(s,wave(s)));
  for(let s=L.end;s>=L.start;s-=1.5)strip.push(bedPoint(s,back));
  addFlatPoly(paths,strip,[],.1,.5);
  for(let s=L.start+2,k=0;s<L.end-4;k++) {
    const end=Math.min(L.end-2,s+(k%2?9.4:10.6));
    if(k%2) {
      const rows=Math.max(1,Math.round((end-s)/2.7)),d=(end-s)/rows;
      for(let i=0;i<rows;i++)for(const [a,b] of [[.02,.47],[.53,.98]])plant(patch(s+i*d+.22,s+(i+1)*d-.22,a,b),.95,.3,false);
    } else plant(patch(s+.3,end-.3,.02,.98),.95,.45,true);
    // low magenta topiary on the verge, beside the pavement
    const [x,z]=bedPoint(s+3,6.5);
    shrubs.push({x,z,s:.62,c:'#536a37',pot:true});
    for(let n=0;n<26;n++){const a=random()*Math.PI*2,r=Math.sqrt(random())*.6;flowers.push({plant:shrubs[shrubs.length-1],x:x+Math.cos(a)*r,z:z+Math.sin(a)*r,s:.1+random()*.08,c:n%3?'#a83a78':'#c8649a',y:1.05+random()*.35});}
    s=end+.9;
  }
  // clipped shrubs behind the back path, pale and dark by turns, against the trees
  for(let s=L.start+2;s<L.end-6;s+=1.5){const [x,z]=bedPoint(s,18.6+(random()-.5)*.5);shrubs.push({x,z,s:.6+random()*.3,c:random()<.4?'#a3a98c':'#7d8f47'});}
  const innerPath=[],outerPath=[];
  for(let s=L.start;s<=L.end;s+=1.3){innerPath.push(bedPoint(s,wave(s)));outerPath.push(bedPoint(s,back));}
  addRibbon(paths,innerPath,.9,()=>.13,{vScale:.5});
  addRibbon(paths,outerPath,1.25,()=>.13,{vScale:.5});
  mesh(beds,soil);mesh(paths,laterite);mesh(edging,clay);
  // The median is a low clipped hedge with small palms rising out of it.
  const median=new Geo();addRibbon(median,L.palms,1.9,()=>.13,{vScale:.2});mesh(median,turf,false);
  for(let i=1;i<L.palms.length;i++){const a=L.palms[i-1],b=L.palms[i],n=Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/1.25);for(let k=0;k<n;k++)shrubs.push({x:a[0]+(b[0]-a[0])*k/n,z:a[1]+(b[1]-a[1])*k/n,s:.62+random()*.16,c:random()<.5?'#5f7a3a':'#6f8a42',median:true});}
  const unit=merge([{geo:blob(1,1,.65,304,'#ffffff','#b4b4b4',.25),up:.8,uvWorld:true}]);
  const object=new THREE.Object3D(),color=new THREE.Color();
  const instances = (items, geo, mat, position) => {
    for (const ids of spatialBatches(items, 220)) {
      const m = new THREE.InstancedMesh(geo, mat, ids.length);
      ids.forEach((id, i) => {
        const p = items[id];
        position(p); object.rotation.y = id * 2.4; object.updateMatrix();
        m.setMatrixAt(i, object.matrix); m.setColorAt(i, color.set(p.c));
      });
      m.castShadow = m.receiveShadow = true;
      m.computeBoundingSphere(); m.boundingSphere.radius += 1;
      group.add(m);
    }
  };
  const clearShrubs=shrubs.filter(p=>p.median||clearOfPaving(L.paving,p.x,p.z,p.pot?1:Math.max(.85,p.s*1.4)));
  const retainedPlants=new Set(clearShrubs);
  const clearFlowers=flowers.filter(p=>retainedPlants.has(p.plant)&&clearOfPaving(L.paving,p.x,p.z,p.s+.15));
  instances(clearShrubs,unit,plantMaterials().solid,p=>{object.position.set(p.x,p.pot?.95:.3,p.z);object.scale.set(p.s,p.s*.75,p.s);});
  // leaves and flowers over each of them: a bed's blooms sit on the plant they were sown with
  const blooms=new Map();for(const f of clearFlowers)if(!blooms.has(f.plant))blooms.set(f.plant,f.c);
  for(const p of clearShrubs)leafBall(p.x,(p.pot?.95:.3)+p.s*.06,p.z,p.s*1.04,p.s*.62,p.c,{flower:blooms.get(p),flowers:p.pot?.5:.16,bright:1.75,size:p.median?.22:.27,clipped:!!p.median});
  instances(clearShrubs.filter(p=>p.pot).map(p=>({...p,c:'#ac7154'})),new THREE.CylinderGeometry(.62,.4,.65,10),new THREE.MeshStandardMaterial({roughness:1}),p=>{object.position.set(p.x,.4,p.z);object.scale.setScalar(1);});
  const stone=new THREE.Mesh(new THREE.DodecahedronGeometry(1,1),new THREE.MeshStandardMaterial({color:'#a6a398',roughness:1}));
  const [x,z]=[82.5,-203.5];stone.position.set(x,.3,z);stone.scale.set(2.5,.75,3.1);stone.rotation.y=.5;stone.castShadow=stone.receiveShadow=true;group.add(stone);
  if(!clearOfPaving(L.paving,x,z,2.5))group.remove(stone);
  scene.add(group);
  window.__marineDrive=()=>({relocatedTrees:L.relocated,palms:L.palms.length,lawnTreeViolations:L.violations+(L.companionViolations||0),shrubs:clearShrubs.length});
}
