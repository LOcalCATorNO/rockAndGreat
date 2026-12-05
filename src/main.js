import './style.css';
import {createGame} from './game.js';
import {createScene} from './scene.js';
import {createAudio} from './audio.js';

const $=(id)=>document.getElementById(id);
const game=createGame(),s=game.state, sound=createAudio();
const views=[['ПОСТ','РЕТРАНСЛЯТОР Р–04'],['КАМ 01','ГАЛЕРЕЯ'],['КАМ 02','ЩИТОВАЯ'],['КАМ 03','НАСОСНАЯ']];
const cameras=[...document.querySelectorAll('[data-view]')];
const [world,hud,controls,feedback,splash,result]=['world','hud','controls','feedback','splash','result'].map($);
const [start,retry,home,pause,mute,report,shutter]=['start','retry','home','pause','mute','report','shutter'].map($);
const [$feed,$zone,$power,$level,$clock,$quota,$notice,$danger,$title,$detail,$resultLabel]=['feedname','feedzone','power','level','clock','quota','notice','danger','resulttitle','resultdetail','resultlabel'].map($);
const [frame,wipe]=['game','wipe'].map($);
const lostCopy={
  breach:['Пост<br>вскрыт','Три удара означают, что он уже у двери. Вернись на пост и держи заслонку, пока шаги не стихнут.'],
  time:['Связь<br>потеряна','Окно связи закрылось. До конца смены нужно подтвердить четыре сбоя.'],
  power:['Питание<br>отключено','Камеры и особенно заслонка тратят заряд. Открывай её, как только шаги стихают.'],
};
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let scene=null, previousPhase='', previousView=-1, previousEvent=-1, timeBefore=performance.now(), doorMax=0;
function copy(node,value){if(node.textContent!==value)node.textContent=value;}
function cut(){if(reduced.matches)return; wipe.classList.remove('cut');void wipe.offsetWidth;wipe.classList.add('cut');}
function press(name,value){return scene&&game.action(name,value);}
function launch(){if(!scene)return;sound.open();game.start();start.blur();retry.blur();}
function renderUI(){
  if(s.phase!==previousPhase){
    const ended=s.phase==='won'||s.phase==='lost', paused=s.phase==='paused';
    const active=s.phase==='playing';
    hud.hidden=!active;controls.hidden=!active;feedback.hidden=!active;
    splash.hidden=s.phase!=='ready';result.hidden=!(ended||paused);
    if(paused){
      $title.textContent='Пауза';copy($detail,'Смена остановлена.');copy(retry,'Продолжить');copy($resultLabel,'Р–04 / ПАУЗА');
    }else if(ended){
      const [headline,details]=s.phase==='won'?['Смена<br>закрыта','Четыре сбоя подтверждены. На утренней записи пост пустовал.']:lostCopy[s.loss];
      $title.innerHTML=headline;copy($detail,details);copy(retry,'Новая смена');copy($resultLabel,s.phase==='won'?'Р–04 / ОТЧЁТ ПРИНЯТ':'Р–04 / ОБРЫВ СВЯЗИ');
    }
    previousPhase=s.phase;
  }
  if(previousView!==s.view){
    copy($feed,views[s.view][0]);copy($zone,views[s.view][1]);frame.classList.toggle('feed-mode',s.view!==0);
    for(const c of cameras)c.setAttribute('aria-pressed',String(Number(c.dataset.view)===s.view));
    report.disabled=s.view===0;shutter.disabled=s.view!==0;
    previousView=s.view;if(s.phase==='playing')cut();
  }
  if(s.eventId!==previousEvent){
    sound.cue(s.event,s);previousEvent=s.eventId;
    if(s.event==='door')doorMax=s.doorTime;
  }
  sound.mode(s);
  if(s.phase!=='playing')return;
  const seconds=Math.max(0,Math.ceil(s.duration-s.time));
  copy($clock,'0'+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'));
  copy($power,String(Math.ceil(s.power)));$level.style.width=Math.max(0,s.power)+'%';
  $power.closest('.metrics>div').classList.toggle('low',s.power<=24);
  copy($quota,s.cleared+'/'+s.goal);
  const approach=s.threat===4;
  $danger.hidden=!approach;
  if(approach)$danger.style.setProperty('--danger',String(Math.min(1,s.doorTime/(doorMax||s.doorTime||1))));
  copy($notice,s.notice||(!approach?s.warning:''));
  shutter.setAttribute('aria-pressed',String(s.shutter));
}
for(const c of cameras)c.addEventListener('click',()=>press('view',Number(c.dataset.view)));
report.addEventListener('click',()=>press('report'));shutter.addEventListener('click',()=>press('shutter'));pause.addEventListener('click',()=>press('pause'));
mute.addEventListener('click',()=>{
  const isMuted=sound.toggle();copy(mute,isMuted?'×':'◖))');
  mute.setAttribute('aria-label',isMuted?'Включить звук':'Выключить звук');
  mute.setAttribute('aria-pressed',String(isMuted));
});
start.addEventListener('click',launch);retry.addEventListener('click',launch);home.addEventListener('click',()=>game.reset());
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
  const code=e.code;
  if(code==='Enter'&&(s.phase==='ready'||s.phase==='lost'||s.phase==='won'||s.phase==='paused')){
    if(e.target instanceof HTMLButtonElement||e.target instanceof HTMLAnchorElement)return;
    e.preventDefault();launch();return;
  }
  if(code==='Escape'){press('pause');return;}
  if(s.phase!=='playing')return;
  if(/^Digit[0-3]$/.test(code)||/^Numpad[0-3]$/.test(code)){e.preventDefault();press('view',Number(code.at(-1)));}
  if(code==='KeyF'){e.preventDefault();press('report');}
  if(code==='Space'){e.preventDefault();press('shutter');}
  if(code==='KeyM'){e.preventDefault();mute.click();}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&s.phase==='playing')game.action('pause');});
world.addEventListener('webglcontextlost',e=>{e.preventDefault();if(s.phase==='playing')game.action('pause');});
addEventListener('resize',()=>scene?.resize());
async function boot(){
  try{
    scene=await createScene(world);
    start.disabled=false;copy(start,'Начать смену');
    function next(now){
      const dt=Math.min(.25,Math.max(0,(now-timeBefore)/1000));
      timeBefore=now;game.step(dt);renderUI();
      scene.update(s,dt);scene.render();
      requestAnimationFrame(next);
    }
    requestAnimationFrame(next);
  }catch(error){
    console.error(error);copy(start,'Не загрузилось');
    copy(document.querySelector('#splash .quiet'),'3D-сцена не запустилась. Проверь аппаратное ускорение в Chrome, Edge или Firefox и перезагрузи страницу.');
  }
}
boot();
