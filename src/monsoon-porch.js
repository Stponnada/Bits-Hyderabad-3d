import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { acadWorld, ANGLE } from './academic-doors.js';
import { canvasTex, rng } from './textures.js';

// Library portico in the same local metres as the north arcade. Keep the
// centre aisle and the existing doorway clear. Batch the repeated fittings.
export function libraryPorch(scene, env) {
  const room = new T.Group();
  room.name = 'Library portico';
  const [x,z] = acadWorld(-244.3,-130);
  room.position.set(x,.09,z); room.rotation.y = -ANGLE;
  scene.add(room);
  const parts = [], lights = [];
  const wood = '#985a38', steel = '#343636', brass = '#a67746';
  const box = (color,u,h,v,w,y,d) => parts.push([color,u,h,v,w,y,d]);
  for (const side of [-1,1]) {
    const at = (offset) => side*(3.5-offset);
    box(steel,at(.028),.103,4.2,.056,.206,8.3);
    box(brass,at(.042),.21,4.2,.03,.013,8.3);
    // Slatted teak benches with two cast uprights and metal feet.
    for (const v of [3.1,5.2]) {
      for (const offset of [.23,.58]) {
        box(steel,at(offset),.22,v,.068,.44,.065);
        box(steel,at(offset),.024,v,.11,.048,.12);
      }
      box(steel,at(.405),.4,v,.54,.07,.065);
      box(steel,at(.15),.65,v,.055,.59,.06);
    }
    for (let i=0;i<6;i++) {
      box(i%3===1 ? '#aa6c40' : wood,at(.203+i*.081),.46,4.15,.071,.054,2.68);
      if (i<4) box(wood,at(.183),.598+i*.097,4.15,.046,.084,2.68);
    }
    for (const v of [1.55,4.25,6.95]) {
      box(steel,at(.08),2.92,v,.16,.7,.26);
      lights.push(['#fff1c9',at(.14),2.92,v,.18,.53,.20]);
      for (const h of [2.63,2.74,3.1,3.21]) box(brass,at(.14),h,v,.23,.033,.26);
      const [lx,lz] = acadWorld(-244.3+at(.32),v-130);
      env.porchLights.push({x:lx,z:lz,r:6,h:2.4,e:1.15,col:[1,.65,.31]});
    }
    // Window transoms and kick plates.
    for (const h of [.15,2.5,3.5]) box(steel,side*2.32,h,.13,2.29,.085,.065);
    box(steel,side*2.34,1.8,.128,.05,3.48,.07);
    for (const v of [1.5,4.5,7.5]) {
      box(steel,side*1.41,5.43,v,.04,3.78,.04);
      box(steel,side*1.41,3.5,v,.138,.11,2.9);
      lights.push(['#fff1d9',side*1.41,3.437,v,.091,.033,2.84]);
    }
  }
  // A few paperbacks on the seat, a metal flask, and a ribbed drying mat.
  for (let i=0;i<3;i++) {
    const h=.492+i*.046, u=3.08+i*.018;
    box(['#1c5657','#bc573b','#313948'][i],u,h+.019,4.92,.246,.045,.17);
    box('#e3d5b8',u-.008,h+.019,4.92,.25,.033,.159);
  }
  box('#263e43',3.12,.623,4.63,.084,.274,.084);
  box('#a78058',3.12,.778,4.63,.075,.038,.075);
  box('#1e262b',0,.012,.96,2.65,.024,1.22);
  for(let i=0;i<26;i++) box('#363634',0,.027,.39+i*.045,2.56,.009,.024);
  // Framed screen print on the rear wall.
  const poster = canvasTex(512,768,(g,w,h) => {
    g.fillStyle='#112e3a'; g.fillRect(0,0,w,h);
    g.fillStyle='#e4a467'; g.beginPath(); g.arc(275,332,163,0,Math.PI*2); g.fill();
    for (let i=0;i<21;i++) {
      g.strokeStyle=i%3 ? '#91bbc0' : '#ffe6af'; g.lineWidth=3; g.beginPath();
      g.moveTo(0,300+i*12); g.bezierCurveTo(220,210+i*9,290,515+i*4,w,342+i*11); g.stroke();
    }
    g.fillStyle='#ffedcd'; g.font='bold 21px sans-serif'; g.fillText('CAMPUS    /    PHOTOGRAPHY',32,54);
    g.font='59px Georgia'; g.fillText('Monsoon Studies',31,665,450);
    g.font='20px sans-serif'; g.fillText('FIELD NOTES     •     HYDERABAD',34,716);
  },{repeat:false});
  const art = new T.Mesh(new T.PlaneGeometry(.86,1.29),new T.MeshStandardMaterial({map:poster}));
  art.rotation.y = Math.PI/2; art.position.set(-3.425,1.74,4.17); room.add(art);
  box(steel,-3.47,1.74,4.17,.08,1.36,.94);
  const lamp = new T.MeshStandardMaterial({emissive:'#ffcb87',emissiveIntensity:1.3,vertexColors:true});
  env.nightEmissive.push({mat:lamp,on:3.1});
  const unit = new RoundedBoxGeometry(1,1,1,1,.062);
  function batch(list,mat) {
    const mesh = new T.InstancedMesh(unit,mat,list.length), o = new T.Object3D();
    list.forEach(([color,x,y,z,w,h,d],i)=>{
      o.position.set(x,y,z); o.scale.set(w,h,d); o.updateMatrix();
      mesh.setMatrixAt(i,o.matrix); mesh.setColorAt(i,new T.Color(color));
    });
    mesh.receiveShadow = true; room.add(mesh);
  }
  // A shallow, enclosed reading room visible through the entrance glazing.
  // Shelves are real geometry so they occlude each other as the viewer passes.
  const inside = [];
  const inset = (...p) => inside.push(p);
  inset('#dacbb1',0,-.056,-3.85,7.2,.11,7.8);
  inset('#e3d8bb',0,3.58,-3.85,7.2,.11,7.8);
  inset('#bcaa91',0,1.76,-7.62,7.2,3.55,.12);
  const random = rng(792);
  const spines = ['#293e49','#65343a','#315d54','#a66d43','#6d6249','#9e8e68','#384773'];
  for (const side of [-1,1]) {
    inset('#cab699',side*3.54,1.76,-3.85,.10,3.55,7.8);
    for (const v of [-2.6,-5.85]) {
      const u = side*2.41;
      lights.push(['#ffeed4',side*1.44,3.5,v,.36,.032,1.9]);
      inset('#4e3025',u,1.08,v-.16,1.7,2.16,.09);
      for (const i of [-1,0,1]) inset(wood,u+i*.835,1.08,v,.038,2.16,.38);
      for (let i=0;i<=6;i++) {
        inset(wood,u,.11+i*.34,v,1.7,.038,.38);
        if (i===6) continue;
        for (let j=0;j<26;j++) {
          if (random()<.07) continue;
          const h = .19+random()*.102;
          inset(spines[Math.floor(random()*spines.length)],u+(j-12.5)*.061,.13+i*.34+h/2,v+.026,.056,h,.235+random()*.045);
        }
      }
    }
    inset('#a78e69',side*1.22,.78,-4.4,1.62,.09,.76);
    for (const leg of [-.68,.68]) inset(steel,side*1.22+leg,.38,-4.4,.07,.76,.58);
    inset('#262f37',side*1.22,1.13,-4.32,.58,.34,.047);
    inset('#343434',side*1.22,.91,-4.32,.051,.21,.051);
    inset('#efe2c5',side*.98,.837,-4.19,.23,.019,.25);
  }
  const read = new T.MeshBasicMaterial({color:'#c6aa85'});
  batch(inside,read);
  batch(parts,new T.MeshStandardMaterial({roughness:.48,metalness:.16}));
  batch(lights,lamp);
}

// Pairs of shielded bollards outside the slab paths. Their baked pools and
// diffusers use the same locations. Only the luminous strip reflects in slate.
export function gardenLights(scene, env) {
  const mounts = [];
  for (const sign of [-1,1]) for (const side of [-1,1]) {
    for (const d of [8,20,32]) {
      mounts.push(acadWorld(-244.4+sign*d,-81.5+side*3.42));
      mounts.push(acadWorld(-244.4+side*3.42,-81.5+sign*d));
    }
  }
  const bronze = new T.MeshStandardMaterial({color:'#41362b',roughness:.48,metalness:.55});
  const diffuser = new T.MeshStandardMaterial({color:'#ecdfbc',emissive:'#ffc16b'});
  const lamp = new T.Group();
  lamp.name = 'Lawn path lights';
  function cylinders(rows,material) {
    const m = new T.InstancedMesh(new T.CylinderGeometry(1,1,1,12),material,mounts.length*rows.length);
    let index = 0;
    const o = new T.Object3D();
    for(const [x,z] of mounts) for(const [r,y,h] of rows) {
      o.position.set(x,y,z); o.scale.set(r,h,r); o.updateMatrix(); m.setMatrixAt(index++,o.matrix);
    }
    lamp.add(m);
  }
  cylinders([[.092,.32,.58],[.125,.078,.09],[.124,.78,.044],[.11,.655,.012],[.11,.709,.012]],bronze);
  cylinders([[.088,.682,.156]],diffuser);
  for(const [x,z] of mounts) env.porchLights.push({x,z,h:1.32,r:6,e:.63,col:[1,.61,.23]});
  const tex = canvasTex(96,96,g=>{
    const f = g.createRadialGradient(48,48,0,48,48,48);
    for(const [r,a] of [[0,1],[.09,.54],[.25,.18],[.5,.053],[1,0]]) f.addColorStop(r,'rgba(255,176,83,'+a+')');
    g.fillStyle=f; g.fillRect(0,0,96,96);
  });
  const geo = new T.BufferGeometry().setFromPoints(mounts.map(([x,z])=>new T.Vector3(x,.69,z)));
  const halo = new T.PointsMaterial({size:3,map:tex,transparent:true,blending:T.AdditiveBlending,depthWrite:false});
  lamp.add(new T.Points(geo,halo));
  scene.add(lamp);
  return intensity=>{
    diffuser.emissiveIntensity = intensity*2.35;
    halo.opacity = Math.min(.98,intensity*.34);
  };
}
