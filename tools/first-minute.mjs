// node tools/first-minute.mjs url [seconds] : fresh browser profile, retina, walk from the gate like a visitor
import puppeteer from 'puppeteer-core';
import fs from 'fs';import os from 'os';
const dir=fs.mkdtempSync(os.tmpdir()+'/lag-');const N=+process.argv[3]||40;
const b=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',userDataDir:dir,args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--window-size=1680,1000']});
const p=await b.newPage();await p.setViewport({width:1680,height:950,deviceScaleFactor:2});p.on('pageerror',e=>console.log('[pageerror]',e.message));
let t=Date.now();await p.goto(process.argv[2]);await p.waitForFunction('window.__ready===true',{timeout:300000});console.log('ready',Date.now()-t);
await p.evaluate(`(()=>{document.getElementById('enter')?.click();window.L=[];let a=performance.now(),i=__renderer.info;const f=()=>{const n=performance.now();L.push([n-a,i.programs.length,i.memory.textures,i.memory.geometries,__info().ratio]);a=n;requestAnimationFrame(f)};requestAnimationFrame(f)})()`);
const wait=ms=>new Promise(r=>setTimeout(r,ms));await wait(1500);await p.keyboard.press('KeyF');
const seg=N*1000/8;await p.keyboard.down('KeyW');for(let i=0;i<8;i++){await wait(seg-900);const k=i%2?'ArrowLeft':'ArrowRight';await p.keyboard.down(k);await wait(450);await p.keyboard.up(k);await wait(450);}await p.keyboard.up('KeyW');
const L=await p.evaluate('L');let acc=0,s=[],k=0;const out=[];for(const[d,pr,tx,ge,ra]of L){acc+=d;s.push(d);if(acc>2000*(k+1)||0){s.sort((a,b)=>a-b);out.push(`${2*k}-${2*k+2}s fps ${(s.length/(s.reduce((a,b)=>a+b)/1000)).toFixed(0)} median ${s[s.length>>1].toFixed(0)} worst ${s.at(-1).toFixed(0)} | prog ${pr} tex ${tx} geo ${ge} ratio ${ra.toFixed(2)}`);s=[];k++;}}
console.log(out.join('\n'));console.log('settle',JSON.stringify(await p.evaluate('window.__settle')),await p.evaluate('(performance.memory.usedJSHeapSize/1e6).toFixed(0)'),'MB');console.log('frames over 100ms',L.filter(x=>x[0]>100).length,'over 50ms',L.filter(x=>x[0]>50).length,'pos',JSON.stringify(await p.evaluate('__where()')),JSON.stringify(await p.evaluate('__info()')).slice(0,120));
await b.close();fs.rmSync(dir,{recursive:true,force:true});
