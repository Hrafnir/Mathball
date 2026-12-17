import { $, audio, settings, save, ic, showDialog, closeDialog, howTo, showSettings, stat, dialog, fullscreen } from './ui.js'
import { Match, MAGAZINE } from './match.js'
import { arenas } from './arenas.js'
import { hint } from './practice.js'

const home=$('#home'), game=$('#game'), canvas=$('#screen')
const keys=new Set()
const input={x:0,y:0,turn:0,tilt:0,sprint:false,aim:false,fire:false}
const reticle=$('.reticle')
const gauge=$('#gauge')
gauge.innerHTML='<i></i>'.repeat(MAGAZINE)
let match,view,paused=false,loading=false,locked=false,drag=false,trigger=false,tap=false
let denied=false
let raf,elapsed=0,last=0,shownPhase='',messageUntil=-1,feed=[]
const active=()=>match && !loading && !paused && ['playing','queue'].includes(match.phase)

function clearInput(){
  keys.clear()
  trigger=tap=drag=input.sprint=input.aim=input.fire=false
  view?.resetAim()
  reticle.classList.remove('sighted')
}
function unlock() {
  clearInput()
  locked=false
  if(document.pointerLockElement)document.exitPointerLock()
}
function lock(){
  canvas.focus({preventScroll:true})
  try {
    if(!canvas.requestPointerLock)denied=true
    else canvas.requestPointerLock()?.catch(()=>{denied=true})
  } catch { denied=true }
}
document.addEventListener('pointerlockerror',()=>{denied=true})
document.addEventListener('pointerlockchange',()=>{
  const wasLocked=locked
  locked=document.pointerLockElement===canvas
  if(locked)denied=false
  if (!locked && wasLocked && active()) pause()
  if (locked && !loading && !active()) unlock()
})
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onmousedown=e=>{
  if(!active() || match.phase!=='playing')return
  if(e.button===2)input.aim=true
  if(!locked && !denied){lock(); return}
  if(e.button===0)trigger=tap=true
  drag=true
}
window.addEventListener('mouseup',e=>{
  if(e.button===0)trigger=false
  if(e.button===2)input.aim=false
  drag=trigger||input.aim
})
window.addEventListener('mousemove',e=>{
  if (!active() || (!locked && !drag && !(denied && e.target===canvas)))return
  const s=.00225*settings.sensitivity/100*view.lookScale
  match.aim(-e.movementX*s,-e.movementY*s)
})
window.addEventListener('keydown',e=>{
  if(!active() || e.metaKey || e.ctrlKey || e.altKey)return
  if(['Space','ArrowDown','ArrowLeft','ArrowRight','ArrowUp'].includes(e.code))e.preventDefault()
  if(e.repeat)return
  if(e.code==='KeyP'||e.code==='Escape') {e.preventDefault();pause();return}
  if(e.code==='KeyR') { match.reload(); syncPhase(); return }
  if(e.code==='KeyF'){ fullscreen();return }
  if(e.code==='Space')tap=true
  keys.add(e.code)
})
window.addEventListener('keyup',e=>keys.delete(e.code))
window.addEventListener('blur',()=>{if(active())pause()})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active()) pause()})
window.addEventListener('resize',()=>{if(view&&match)view.resize(settings.quality)})
function poll() {
  const down=k=>Number(keys.has(k))
  input.x=down('KeyD')-down('KeyA')
  input.y=down('KeyW')-down('KeyS')
  input.turn=(down('ArrowLeft')-down('ArrowRight'))*view.lookScale
  input.tilt=(down('ArrowUp')-down('ArrowDown'))*view.lookScale
  input.sprint=!!(down('ShiftLeft')||down('ShiftRight'))
  input.fire=trigger||keys.has('Space')||tap
}

function text(id,value) {
  const el=document.getElementById(id)
  if(el.textContent!==String(value))el.textContent=value
}
function timer(seconds){
  const t=Math.max(0,Math.ceil(seconds))
  return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')
}
function hud(){
  const {me,stats,score,time,zoneOwner,settings:s,phase}=match
  reticle.classList.toggle('sighted',view.aim>.91)
  text('blue',score.blue);text('orange',score.orange)
  text('clock',s.mode==='time'?timer(s.minutes*60-time):'Først til '+s.target)
  text('game-mode',s.mode==='time'?'Lagkamp':'Sonekamp')
  text('zone-label',s.mode==='time'?'':({blue:'Dere holder sonen',orange:'Oransje holder sonen',contested:'Kamp om sonen'}[zoneOwner]||'Ta sonen i midten'))
  text('bullets',me.ammo)
  text('hit-count',stats.hits+' treff')
  text('countdown',Math.ceil(me.respawn))
  if(gauge.dataset.n!==String(me.ammo)){
    gauge.dataset.n=me.ammo
    Array.from(gauge.children).forEach((el,i)=>el.classList.toggle('full',i<me.ammo))
    gauge.parentElement.classList.toggle('low',me.ammo<=3)
  }
  $('#hit-marker').hidden=messageUntil-time<.88
  text('status',phase!=='playing'?'':time<messageUntil?'Treff!':me.shield>0?'Beskyttet · '+Math.ceil(me.shield)+' s':
    me.ammo<=2?'Lad om med R':me.reload>0?'Lader om …':'')
  text('guide',!locked?(denied?'Mus eller piltaster  Sikt     •     P  Pause':'Klikk for musestyring · P for pause'):
    time<8?'WASD  Gå     •     Venstreklikk  Skyt     •     R  Lad om     •     Esc  Pause':'')
  $('#pause').hidden=locked
  const oldCount=feed.length
  feed=feed.filter(item=>time<item.end)
  if(feed.length!==oldCount)renderFeed()
}
function renderFeed(){
  $('#feed').innerHTML=feed.map(({by,p})=>'<div><b class="t-'+by.team+'">'+by.name+'</b>'+ic('Crosshair')+'<b class="t-'+p.team+'">'+p.name+'</b></div>').join('')
}
function eventEffects(){
  const me=match.me
  for(const e of match.events){
    const source=e.p||e.b
    const dx=source.x-me.x,dz=source.z-me.z
    const distance=Math.hypot(dx,dz)
    const pan=(dx*Math.cos(me.yaw)-dz*Math.sin(me.yaw))/(distance||1)
    if(e.type==='shot') audio.play('shot',e.p===me?.95:.4/(1+distance*.23),pan)
    if(e.type==='splash') {
      view.splatter(e)
      if(distance<25)audio.play('splat',.65/(1+distance*.23),pan)
    }
    if(e.type==='hit'){
      if(e.p===me)audio.play('out')
      if(e.by===me){audio.play('hit'); messageUntil=match.time+1.1}
      feed.push({...e,end:match.time+3.4})
      if(feed.length>3)feed.shift()
      renderFeed()
    }
  }
  match.events.length=0
}
function quiz(){
  const {done,need,reason,question,mistakes}=match.quiz
  const hit=reason==='hit'
  const intro=hit?'Svar riktig på fem oppgaver for å komme i kø.':'Svar riktig for å fylle magasinet med 10 skudd.'
  const progress=hit?'<div id="steps">'+Array.from({length:need},(_,i)=>'<i class="'+(i<done?'filled':'')+'"></i>').join('')+'</div>':''
  const title=hit?'Du ble truffet!':'Lad om'
  showDialog(title,'<p>'+intro+'</p>'+progress+
    '<div class="quiz-count">'+(hit?'Oppgave '+(done+1)+' av 5':match.me.ammo+' av 10 skudd igjen')+'</div>'+
    '<form id="answer-form"><div class="sum"><label for="answer">'+question.a+' '+question.op+' '+question.b+' =</label>'+
    '<input id="answer" type="text" autocomplete="off" inputmode="numeric" maxlength="3" placeholder="?" required aria-label="Ditt svar"></div>'+
    '<p id="feedback" role="status">'+(mistakes?'Prøv igjen. '+hint(question):'')+'</p>'+
    '<button type="submit" class="confirm">Svar '+ic('ArrowRight')+'</button></form>'+
    '<button class="sub-link" id="math-pause">'+ic('Pause')+' Pause</button>',pause,'quiz '+(hit?'eliminated':''))
  const field=$('#answer')
  field.oninput=()=>{field.value=field.value.replace(/[^0-9]/g,'')}
  field.focus()
  $('#math-pause').onclick=pause
  $('#answer-form').onsubmit=e=>{
    e.preventDefault()
    if(!field.value || paused || match.phase!=='math')return
    if(!match.answer(Number(field.value))){
      audio.play('wrong')
      text('feedback','Prøv igjen. '+hint(question))
      field.select()
      field.focus()
      field.animate([{transform:'translateX(-5px)'},{transform:'translateX(5px)'},{transform:'none'}],{duration:160})
      return
    }
    audio.play('correct')
    if(match.phase==='math') {quiz();return}
    if(!hit)audio.play('reload')
    closeDialog(); syncPhase(); lock(); run()
  }
}
function syncPhase(){
  if(shownPhase===match.phase)return
  shownPhase=match.phase
  const queue=shownPhase==='queue'
  $('#queue').hidden=!queue
  $('#hud').classList.toggle('watching',queue)
  if(shownPhase==='math'){
    unlock()
    cancelAnimationFrame(raf)
    quiz()
  } else if(shownPhase==='ended'){
    unlock()
    results()
  }
}
function pause(){
  if(paused || !match || match.phase==='ended')return
  paused=true
  cancelAnimationFrame(raf)
  unlock()
  pauseMenu()
}
$('#pause').onclick=pause
function resume(){
  paused=false
  view.resize(settings.quality)
  if(match.phase==='math'){quiz();return}
  closeDialog()
  lock();run()
}
function pauseMenu() {
  showDialog('Pause','<p>'+match.arena.name+' · '+(settings.mode==='time'?'Lagkamp':'Sonekamp')+' · '+match.score.blue+' – '+match.score.orange+'</p>'+
    '<button class="confirm" id="resume">'+ic('Play')+'Fortsett</button>'+
    '<button class="secondary" id="config">'+ic('Settings')+'Innstillinger</button>'+
    '<button class="secondary" id="help">'+ic('Keyboard')+'Slik spiller du</button>'+
    '<button class="sub-link" id="leave">Avslutt kamp</button>',resume)
  $('#resume').onclick=resume
  $('#config').onclick=()=>showSettings(pauseMenu)
  $('#help').onclick=()=>howTo(pauseMenu)
  $('#leave').onclick=()=>{
    showDialog('Avslutte kampen?','<p>Resultatet fra denne kampen blir ikke lagret.</p><button class="confirm" id="exit">Til hovedmenyen</button><button class="secondary" id="back">Tilbake</button>',pauseMenu)
    $('#exit').onclick=toMenu
    $('#back').onclick=pauseMenu
  }
}
function results(){
  const {stats,score}=match
  const win=score.blue>score.orange
  const xp=stats.correct*5+(win?20:0)
  settings.xp+=xp;settings.played++
  settings.won+=Number(win);settings.hits+=stats.hits;settings.answered+=stats.correct
  save()
  const labels={'×':'Ganging','+':'Addisjon','−':'Subtraksjon'}
  const summary=Object.entries(stats.byOp).map(([op,o])=>'<p class="result-type"><b>'+labels[op]+'</b>'+o.correct+' riktige · '+o.wrong+' feil</p>').join('')
  showDialog(win?'Seier!':score.blue===score.orange?'Uavgjort':'Oransje vant',
    '<div class="final-score"><span class="t-blue">'+score.blue+'</span> – <span class="t-orange">'+score.orange+'</span></div>'+
    '<div class="stats">'+stat(stats.hits,'Treff')+stat(stats.shots,'Skudd')+stat(stats.correct,'Riktige svar')+stat(stats.wrong,'Feil svar')+'</div>'+
    summary+'<div class="earned">'+ic('Star')+' +'+xp+' XP</div>'+
    '<button id="again" class="confirm">'+ic('RotateCcw')+'Spill igjen</button><button id="menu" class="secondary">Hovedmeny</button>',toMenu,'results')
  $('#again').onclick=start; $('#menu').onclick=toMenu
}
function toMenu(){
  unlock(); cancelAnimationFrame(raf); closeDialog()
  match=null;paused=false;game.hidden=true;home.hidden=false
}
function frame(now){
  if(!active())return
  const dt=Math.min(.1,(now-last)/1000)
  last=now
  poll()
  elapsed+=dt
  const tick=1/60
  while(elapsed>=tick && active()){
    match.step(tick,input)
    tap=false
    elapsed-=tick
  }
  eventEffects()
  if(match.phase!=='math')view.draw(match,dt,input)
  syncPhase()
  hud()
  if(active())raf=requestAnimationFrame(frame)
}
function run(){
  cancelAnimationFrame(raf)
  elapsed=0
  last=performance.now()
  raf=requestAnimationFrame(frame)
}
async function start(){
  if(loading)return
  loading=true
  denied=false
  closeDialog()
  paused=false
  clearInput()
  audio.unlock()
  game.hidden=false;home.hidden=true
  game.classList.add('loading')
  lock()
  try{
    const {View}=await import('./render.js')
    view??=new View(canvas)
    match=new Match(arenas[settings.map],settings)
    feed=[];renderFeed()
    shownPhase='';messageUntil=-1
    syncPhase()
    hud()
    view.setMatch(match,settings.quality)
    view.draw(match,0,input)
    loading=false
    run()
  } catch(err){
    console.error(err)
    loading=false
    toMenu()
    showDialog('Kunne ikke starte','<p>Sjekk at nettleseren støtter WebGL 2 og at maskinvareakselerasjon er på. Last deretter siden på nytt.</p>',closeDialog)
  } finally{game.classList.remove('loading')}
}
$('#start').onclick=start
