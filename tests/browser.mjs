import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {createGame} from '../src/game.js';
const port=process.env.TEST_PORT||'4175';
const address=process.env.TEST_URL||('http://127.0.0.1:'+port+'/rockAndGreat/');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1060,height:660}});
const errors=[],loaded=new Set();
page.on('pageerror',e=>errors.push(String(e)));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());else if(r.url().includes('/models/'))loaded.add(r.url());});
const fixed=.12345;
await page.addInitScript(n=>{Math.random=()=>n;},fixed);
try{
  await page.goto(address,{waitUntil:'networkidle'});
  await page.getByRole('button',{name:'Начать смену'}).waitFor();
  await page.screenshot({path:'/tmp/night-ready.png'});
  await page.getByRole('button',{name:'Начать смену'}).click();
  await page.locator('#clock').waitFor();
  for(const cam of [1,2,3,0]){
    await page.keyboard.press('Digit'+cam);
    await page.waitForFunction(i=>document.querySelector('[data-view="'+i+'"]').getAttribute('aria-pressed')==='true',cam);
  }
  await page.keyboard.press('Space');
  await page.waitForFunction(()=>document.querySelector('#shutter').getAttribute('aria-pressed')==='true');
  await page.keyboard.press('Space');
  await page.waitForFunction(()=>document.querySelector('#shutter').getAttribute('aria-pressed')==='false');
  const sim=createGame({seed:Math.floor(fixed*4294967296)});sim.start();for(let i=0;i<64;i++)sim.step(.1);
  await page.waitForFunction(()=>document.querySelector('#clock').textContent<='01:30',null,{timeout:20000});
  await page.keyboard.press('Digit'+sim.state.anomaly.cam);
  await page.getByRole('button',{name:/Отметить сбой/}).click();
  await page.waitForFunction(()=>document.querySelector('#quota').textContent==='1/4');
  await page.keyboard.press('Escape');
  await page.getByRole('heading',{name:'Пауза'}).waitFor();
  await page.getByRole('button',{name:'Продолжить'}).click();
  await page.locator('#clock').waitFor();
  const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  await phone.goto(address);
  await phone.getByRole('button',{name:'Начать смену'}).click();
  await phone.getByRole('button',{name:/Щитовая/}).tap();
  await phone.waitForFunction(()=>document.querySelector('[data-view="2"]').getAttribute('aria-pressed')==='true');
  assert(await phone.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
  await phone.screenshot({path:'/tmp/night-mobile.png'});
  assert(loaded.size>=6,'Expected all modeled props and character');
  assert.deepEqual(errors,[]);
  console.log('Browser smoke test passed:',loaded.size,'assets, all 4 live views, shutter, anomaly report, pause/resume, phone touch');
}finally{await browser.close();}
