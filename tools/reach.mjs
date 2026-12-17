// node tools/reach.mjs: flood the campus on foot; lists entrances nobody can reach and hollows nobody can leave
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',protocolTimeout:400000,args:['--use-angle=metal','--enable-gpu','--window-size=900,600']});
const p=await b.newPage();p.on('pageerror',e=>console.log(e.message));await p.goto('http://localhost:5173/?shot=1&ui=0&q=low');await p.waitForFunction('window.__ready===true',{timeout:300000});
const r=await p.evaluate(()=>{const W=__walk,h=.75,X0=-480,Z0=-480,NX=1400,NZ=1350;const st=[-50,-395];
 const oldS=new Uint8Array(NX*NZ),newF=new Float32Array(NX*NZ).fill(NaN);const I=(i,j)=>j*NX+i;let i0=Math.round((st[0]-X0)/h),j0=Math.round((st[1]-Z0)/h);
 let q=[I(i0,j0)];oldS[q[0]]=1;while(q.length){const c=q.pop(),i=c%NX,j=(c/NX)|0;for(const[a,d]of[[1,0],[-1,0],[0,1],[0,-1]]){const x=i+a,z=j+d;if(x<0||z<0||x>=NX||z>=NZ||oldS[I(x,z)])continue;if(W.blocked(X0+x*h,Z0+z*h))continue;oldS[I(x,z)]=1;q.push(I(x,z));}}
 const can=new Uint8Array(NX*NZ),DI=[[1,0],[-1,0],[0,1],[0,-1]];q=[I(i0,j0)];newF[q[0]]=W.floorAt(st[0],st[1],W.ground(...st)+.2,W.ground(...st));
 while(q.length){const c=q.pop(),i=c%NX,j=(c/NX)|0,x=X0+i*h,z=Z0+j*h,f=newF[c];for(let w=0;w<4;w++){const[a,d]=DI[w],m=i+a,n=j+d;if(m<0||n<0||m>=NX||n>=NZ)continue;const X=X0+m*h,Z=Z0+n*h;if(!oldS[I(m,n)])continue;
   // walk there in small steps
   let px=x,pz=z,ff=f,ok=false;for(let k=0;k<8;k++){const r=W.slide(px,pz,(X-px)*.4,(Z-pz)*.4,ff+1.7,ff);px=r[0];pz=r[1];ff=W.floorAt(px,pz,ff,W.ground(px,pz));if(Math.hypot(px-X,pz-Z)<.3){ok=true;break}}
   if(!ok){px=x;pz=z;let g=f;for(let k=0;k<8;k++){const r=W.slide(px,pz,(X-px)*.4,(Z-pz)*.4,g+1.7,g,1.15);px=r[0];pz=r[1];g=W.floorAt(px,pz,g,W.ground(px,pz),1.15);if(Math.hypot(px-X,pz-Z)<.3){can[c]|=1<<w;break}}continue}can[c]|=1<<w;if(!isNaN(newF[I(m,n)]))continue;newF[I(m,n)]=ff;q.push(I(m,n));}}
 const back=new Uint8Array(NX*NZ);q=[I(i0,j0)];back[q[0]]=1;while(q.length){const c=q.pop(),i=c%NX,j=(c/NX)|0;for(let w=0;w<4;w++){const m=i-DI[w][0],n=j-DI[w][1];if(m<0||n<0||m>=NX||n>=NZ)continue;const e=I(m,n);if(back[e]||isNaN(newF[e])||!(can[e]&(1<<w)))continue;back[e]=1;q.push(e)}}
 const trap=[],tv=new Uint8Array(NX*NZ);for(let c=0;c<NX*NZ;c++)if(!isNaN(newF[c])&&!back[c]&&!tv[c]){let n=0,sx=0,sz=0;q=[c];tv[c]=1;while(q.length){const e=q.pop(),i=e%NX,j=(e/NX)|0;n++;sx+=i;sz+=j;for(const[a,d]of DI){const f=I(i+a,j+d);if(i+a<NX&&i+a>=0&&!isNaN(newF[f])&&!back[f]&&!tv[f]){tv[f]=1;q.push(f)}}}trap.push([n,Math.round(X0+sx/n*h),Math.round(Z0+sz/n*h)])}
 let o=0,n=0;const lost=[];const blob=new Map();for(let c=0;c<NX*NZ;c++)if(oldS[c]){o++;if(!isNaN(newF[c]))n++;else{const i=c%NX,j=(c/NX)|0,k=Math.floor(i/27)+','+Math.floor(j/27);blob.set(k,(blob.get(k)||0)+1)}}
 const top=[...blob].sort((a,b)=>b[1]-a[1]).slice(0,40).map(([k,v])=>{const[a,d]=k.split(',').map(Number);return[Math.round(X0+(a*27+13)*h),Math.round(Z0+(d*27+13)*h),Math.round(v/7.29)+'%']});
 const doors=window.__fronts.map(f=>{const[x,z]=f.e.out,i=Math.round((x-X0)/h),j=Math.round((z-Z0)/h);let ok=false;for(let a=-5;a<=5&&!ok;a++)for(let d=-5;d<=5;d++){const c=I(i+a,j+d);if(!isNaN(newF[c])&&Math.hypot(X0+(i+a)*h-f.e.wall[0],Z0+(j+d)*h-f.e.wall[1])<3.3){ok=true;break}}return[f.def.name,ok,x|0,z|0,!!oldS[I(i,j)]]});
 const img=new Array(NX*NZ);let s='';for(let j=0;j<NZ;j+=2){for(let i=0;i<NX;i+=2){const c=I(i,j);s+=oldS[c]?(isNaN(newF[c])?'x':newF[c]-W.ground(X0+i*h,Z0+j*h)>.3?'d':'.'):' '}s+='\n'}
 return{trap:trap.sort((a,b)=>b[0]-a[0]).slice(0,30),nt:trap.length,o,n,top,bad:doors.filter(d=>!d[1]),nd:doors.length,s};});
console.log('reachable before',r.o,'after',r.n,(100*r.n/r.o).toFixed(1)+'%');console.log('doors unreachable',r.bad.length,'of',r.nd,JSON.stringify(r.bad));console.log('TRAPS',r.nt,JSON.stringify(r.trap));console.log('most lost squares',JSON.stringify(r.top));await b.close();
