import * as T from 'three';
import { rng } from './textures.js';
import { marineLayout, sampleLine, offsetPoint } from './marine-drive-layout.js';
import { acadWorld } from './academic-doors.js';
import { weather } from './monsoon-surfaces.js';

// Leaves washed against the kerb. A bent midrib catches the low sun even
// when the leaf blade itself lies almost flat against the wet asphalt.
export function buildVerge(group) {
  const r = rng(8725);
  const leaf = new T.BufferGeometry();
  leaf.setAttribute('position',new T.Float32BufferAttribute([
    0,0,-.53, -.18,.033,-.12, 0,.071,-.1, .18,.033,-.12,
    -.135,.015,.21, 0,.055,.21, .135,.028,.21, 0,.014,.48,
  ],3));
  leaf.setIndex([0,1,2,0,2,3,1,4,2,4,5,2,2,5,3,5,6,3,4,7,5,5,7,6]);
  leaf.computeVertexNormals();
  const leaves = [], drops = [];
  const { outer, inner, treeEnd, palms } = marineLayout();
  for (const path of [outer,inner]) for (const side of [-1,1]) {
    for (let d = 10; d < treeEnd-10; d += 1+r()*6) {
      const count = 3 + Math.floor(r()*13);
      for (let j=0; j<count; j++) {
        const a = sampleLine(path,d+r()*1.7);
        const [x,z] = offsetPoint(a,side*(2.65-r()**3*1.55));
        leaves.push([x,.074+r()*.003,z]);
      }
    }
  }
  const colors = ['#ab561e','#d5a442','#6c5428','#ad7a26','#804526','#9b9949'];
  const batch = new T.InstancedMesh(leaf,new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.37}),leaves.length);
  const o = new T.Object3D();
  leaves.forEach(([x,y,z],i)=>{
    o.position.set(x,y,z); o.scale.setScalar(.082+r()*.134);
    o.rotation.y = r()*Math.PI*2; o.updateMatrix(); batch.setMatrixAt(i,o.matrix);
    batch.setColorAt(i,new T.Color(colors[Math.floor(r()*colors.length)]));
  });
  batch.receiveShadow = true;
  group.add(batch);

  // A few isolated beads falling in the same place under each drip line.
  for (const [x,z] of palms) for (let j=0; j<16; j++) {
    const a = r()*Math.PI*2, d = 1.2+r()*1.8;
    drops.push([x+d*Math.sin(a), 4.6+r()*2.5, z+d*Math.cos(a)]);
  }
  for (let j=0; j<18; j++) {
    const [x,z] = acadWorld(-246.6+r()*4.6,-118.89);
    drops.push([x,3.23,z]);
  }
  const geo = new T.BufferGeometry(), positions = [], phases = [];
  for (const [x,y,z] of drops) {
    const phase = r(), rate = .11+r()*.23;
    for (const end of [0,1]) { positions.push(x,y,z); phases.push(phase,rate,end); }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('drip',new T.Float32BufferAttribute(phases,3));
  const beads = new T.LineSegments(geo,new T.ShaderMaterial({
    uniforms:{uWeather:weather},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec3 drip; uniform vec4 uWeather; varying float fade;
      void main() {
        float age = fract(drip.x+uWeather.y*drip.y)/drip.y;
        vec3 p = position;
        p.y -= 4.905*age*age;
        p.x += age*age*.14;
        fade = smoothstep(.08,.21,p.y)*smoothstep(.0,.33,age)
          * (1.-smoothstep(8.,24.,distance(cameraPosition,p))) * (1.-drip.z*.93);
        p.y += drip.z*.095*age;
        gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying float fade; uniform vec4 uWeather;
      void main(){gl_FragColor=vec4(.65,.78,.89,fade*(.4-.19*uWeather.w));}`,
  }));
  beads.frustumCulled = false;
  group.add(beads);
}
