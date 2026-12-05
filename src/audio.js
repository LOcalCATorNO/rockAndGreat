export function createAudio(){
  let ctx, bus, beds, noise, muted=false;
  const wet=(v)=>Math.max(.0001,v);
  function open(){
    if(!ctx){
      const C=window.AudioContext||window.webkitAudioContext;
      if(!C)return;
      ctx=new C();bus=ctx.createGain();bus.gain.value=muted?0:.62;
      const comp=ctx.createDynamicsCompressor();comp.threshold.value=-20;comp.ratio.value=5;
      bus.connect(comp).connect(ctx.destination);
      noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      const gen=ctx.createBufferSource(), low=ctx.createBiquadFilter(), amp=ctx.createGain();
      gen.buffer=noise;gen.loop=true;low.type='lowpass';low.frequency.value=210;amp.gain.value=.0001;
      gen.connect(low).connect(amp).connect(bus);gen.start();
      const hum=ctx.createOscillator(), humAmp=ctx.createGain();
      hum.frequency.value=49.75;humAmp.gain.value=.0001;hum.connect(humAmp).connect(bus);hum.start();
      beds={amp,humAmp};
    }
    ctx.resume().catch(()=>{});
  }
  function tone(f,l,volume=.07,when=0,type='sine',end=f){
    if(!ctx)return;
    const t=ctx.currentTime+when,o=ctx.createOscillator(),g=ctx.createGain();
    o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+l);
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(volume,t+Math.min(.018,l/4));
    g.gain.exponentialRampToValueAtTime(.0001,t+l);
    o.connect(g).connect(bus);o.start(t);o.stop(t+l+.02);
  }
  function scrape(l,f,v,when=0,type='bandpass',pan=0){
    if(!ctx)return;
    const t=ctx.currentTime+when,n=ctx.createBufferSource(),bp=ctx.createBiquadFilter(),a=ctx.createGain();
    n.buffer=noise;bp.type=type;bp.frequency.value=f;bp.Q.value=type==='bandpass'?1.5:.7;
    a.gain.setValueAtTime(.0001,t);a.gain.linearRampToValueAtTime(v,t+Math.min(.017,l*.3));a.gain.exponentialRampToValueAtTime(.0001,t+l);
    n.connect(bp).connect(a);
    if(ctx.createStereoPanner){const p=ctx.createStereoPanner();p.pan.value=pan;a.connect(p).connect(bus);}else a.connect(bus);
    n.start(t,Math.random()*Math.max(0,1.98-l),l);
  }
  function impact(when=0,volume=.12){
    tone(102,.26,volume,when,'sine',36);scrape(.28,390,volume*.9,when,'lowpass');
    tone(225,.19,volume*.21,when,'triangle',140);
  }
  function cue(event,state){
    if(!ctx)return;
    switch(event){
      case 'start': tone(280,.23,.09,0,'triangle',210);break;
      case 'cam': scrape(.11,2900,.06);tone(109,.08,.04);break;
      case 'anomaly': scrape(.4,940,.078);tone(144,.48,.06,0,'sine',101);break;
      case 'step': impact(0,state.threat===3?.16:.085);scrape(.3,1200,.08,.09,'bandpass',state.threat===1?-.7:.55);break;
      case 'door': for(const off of [0,.28,.59])impact(off,.24);tone(72,1.2,.10,.55,'triangle',38);break;
      case 'shutter': scrape(.39,280,.19,0,'lowpass');scrape(.36,950,.08);impact(.26,.17);break;
      case 'repel': scrape(.72,220,.16,0,'lowpass');tone(78,.65,.065,0,'sine',40);break;
      case 'report': tone(452,.10,.08);tone(603,.26,.055,.10);break;
      case 'wrong': tone(143,.30,.065,0,'triangle',104);break;
      case 'low': tone(410,.33,.07);tone(410,.33,.07,.45);break;
      case 'win': tone(200,.45,.08);tone(298,.52,.06,.12);tone(398,.56,.05,.22);break;
      case 'lose': impact(0,state.loss==='breach'?.32:.12);scrape(.67,1300,.16,.03);tone(95,.9,.13,0,'triangle',39);break;
    }
  }
  let bedLabel='';
  function mode(state){
    if(!ctx||!beds)return;
    const live=state.phase==='playing';
    const label=[live,state.view,state.threat===4].join();
    if(label===bedLabel)return;
    bedLabel=label;
    beds.amp.gain.setTargetAtTime(wet(live?(state.view?.13:.075):0),ctx.currentTime,.12);
    beds.humAmp.gain.setTargetAtTime(wet(live?(state.threat===4?.09:.042):0),ctx.currentTime,.18);
  }
  function toggle(){muted=!muted;if(muted&&bus)bus.gain.setTargetAtTime(0,ctx.currentTime,.04);else if(bus)bus.gain.setTargetAtTime(.62,ctx.currentTime,.04);return muted;}
  return{open,cue,mode,toggle};
}
