import createElement from 'lucide/dist/esm/createElement.mjs'
import Play from 'lucide/dist/esm/icons/play.mjs'
import X from 'lucide/dist/esm/icons/x.mjs'
import SlidersHorizontal from 'lucide/dist/esm/icons/sliders-horizontal.mjs'
import Volume2 from 'lucide/dist/esm/icons/volume-2.mjs'
import VolumeX from 'lucide/dist/esm/icons/volume-x.mjs'
import Maximize from 'lucide/dist/esm/icons/maximize.mjs'
import Minimize from 'lucide/dist/esm/icons/minimize.mjs'
import Map from 'lucide/dist/esm/icons/map.mjs'
import Settings from 'lucide/dist/esm/icons/settings.mjs'
import CircleQuestionMark from 'lucide/dist/esm/icons/circle-question-mark.mjs'
import Timer from 'lucide/dist/esm/icons/timer.mjs'
import ChevronLeft from 'lucide/dist/esm/icons/chevron-left.mjs'
import ChevronRight from 'lucide/dist/esm/icons/chevron-right.mjs'
import ChevronsRight from 'lucide/dist/esm/icons/chevrons-right.mjs'
import Pencil from 'lucide/dist/esm/icons/pencil.mjs'
import Users from 'lucide/dist/esm/icons/users.mjs'
import Calculator from 'lucide/dist/esm/icons/calculator.mjs'
import Check from 'lucide/dist/esm/icons/check.mjs'
import Pause from 'lucide/dist/esm/icons/pause.mjs'
import Crosshair from 'lucide/dist/esm/icons/crosshair.mjs'
import Target from 'lucide/dist/esm/icons/target.mjs'
import Flag from 'lucide/dist/esm/icons/flag.mjs'
import ArrowRight from 'lucide/dist/esm/icons/arrow-right.mjs'
import Trophy from 'lucide/dist/esm/icons/trophy.mjs'
import RotateCcw from 'lucide/dist/esm/icons/rotate-ccw.mjs'
import Keyboard from 'lucide/dist/esm/icons/keyboard.mjs'
import Star from 'lucide/dist/esm/icons/star.mjs'
import { GameAudio } from './audio.js'
import { arenas } from './arenas.js'
import './style.css'

export const $=s=>document.querySelector(s)
export const dialog=$('#dialog')
export const audio=new GameAudio()
const icons={Play,X,SlidersHorizontal,Volume2,VolumeX,Maximize,Minimize,Map,Settings,
  CircleQuestionMark,Timer,ChevronLeft,ChevronRight,ChevronsRight,Pencil,Users,Calculator,
  Check,Pause,Crosshair,Target,Flag,ArrowRight,Trophy,RotateCcw,Keyboard,Star}
export const ic=name=>createElement(icons[name],{'aria-hidden':'true'}).outerHTML
document.querySelectorAll('[data-lucide]').forEach(el=>{
  const name=el.dataset.lucide.replace(/(^|-)([a-z])/g,(_,dash,c)=>c.toUpperCase()).replaceAll('-','')
  el.outerHTML=ic(name)
})
const tables=Array.from({length:10},(_,i)=>i+3)
const defaults={
  name:'Spiller 1',xp:0,played:0,won:0,answered:0,hits:0,
  map:0,mode:'time',minutes:5,target:45,difficulty:'easy',tables:[...tables],
  addition:true,subtraction:true,quality:'auto',sensitivity:100,sound:true
}
function load() {
  try {
    const data={...defaults,...JSON.parse(localStorage.getItem('mathball-v1'))}
    if (arenas[data.map] && Array.isArray(data.tables) && (data.tables.length || data.addition || data.subtraction)) return data
  } catch {}
  return {...defaults}
}
export const settings=load()
export function save() {
  try { localStorage.setItem('mathball-v1',JSON.stringify(settings)) } catch {}
  refresh()
}
function toggleIcon(selector,icon,title) {
  const b=$(selector)
  b.innerHTML=ic(icon)
  b.title=title
  b.setAttribute('aria-label',title)
}
function mathSummary() {
  const {tables,addition,subtraction}=settings
  if(tables.length && (addition||subtraction))return 'Blandet matte'
  if(tables.length===10) return '3–12-gangen'
  if(tables.length===1) return tables[0]+'-gangen'
  if(tables.length) return 'Gangetabellen'
  return addition?(subtraction?'Pluss og minus':'Addisjon'):'Subtraksjon'
}
export const level=()=>1+Math.floor(settings.xp/100)
function refresh() {
  const {map,name,xp,sound,mode,target,minutes}=settings
  $('#username').textContent=name
  $('#level').textContent='Nivå '+level()
  $('.xpbar i').style.width=xp%100+'%'
  $('#mode').textContent=mode==='time'?'Lagkamp · '+minutes+' min':'Sonekamp · '+target+' p'
  $('#math').textContent=mathSummary()
  $('#arena-name').textContent=arenas[map].name
  $('.map-bg').style.backgroundImage='url("./'+arenas[map].id+'.jpg")'
  $('#map-bars').innerHTML=arenas.map((_,i)=>'<i class="'+(map===i?'on':'')+'"></i>').join('')
  audio.enabled=sound
  toggleIcon('#sound',sound?'Volume2':'VolumeX',sound?'Slå av lyd':'Slå på lyd')
}
refresh()
document.addEventListener('click',e=>{
  if (e.target.closest('button') && !e.target.closest('#answer-form')) {
    audio.unlock()
    audio.play('click',.56)
  }
},true)
$('#sound').onclick=()=>{
  settings.sound=!settings.sound;save()
  if(settings.sound){audio.unlock();audio.play('click',.6)}
}
const nextMap=d=>{settings.map=(settings.map+d+arenas.length)%arenas.length;save()}
$('#next').onclick=()=>nextMap(1)
$('#prev').onclick=()=>nextMap(-1)
if (!document.fullscreenEnabled) $('#fullscreen').hidden=true
export async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { $('#fullscreen').hidden=true }
}
$('#fullscreen').onclick=fullscreen
document.onfullscreenchange=()=>toggleIcon('#fullscreen',document.fullscreenElement?'Minimize':'Maximize',document.fullscreenElement?'Avslutt fullskjerm':'Fullskjerm')

let back
export function closeDialog() {
  back=null
  dialog.close()
}
export function showDialog(title,body,onBack=closeDialog,kind='') {
  back=onBack
  dialog.className=kind
  dialog.innerHTML='<div class="dialog-head"><h2 id="modal-title">'+title+'</h2>'+
    (back?'<button id="close" aria-label="Lukk">'+ic('X')+'</button>':'')+'</div>'+body
  if (!dialog.open) dialog.showModal()
  if (back) $('#close').onclick=back
  dialog.scrollTop=0
}
dialog.oncancel=e=>{e.preventDefault();back?.()}
dialog.onclick=e=>{
  if(e.target!==dialog || !back) return
  const r=dialog.getBoundingClientRect()
  if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom) back()
}
const commit=(text='Ferdig')=>'<button id="commit" class="confirm">'+ic('Check')+text+'</button>'
function segment(key,val,choices) {
  return '<div class="options">'+choices.map(([v,label])=>'<button type="button" class="choice" data-field="'+key+'" data-value="'+v+'" aria-pressed="'+(v===val)+'">'+label+'</button>').join('')+'</div>'
}
function bindFields(apply) {
  dialog.querySelectorAll('[data-field]').forEach(b=>b.onclick=()=>{
    const {field,value}=b.dataset
    apply(field,Number.isNaN(Number(value))?value:Number(value))
  })
}
function showSetup(tab='match',draft=structuredClone(settings)) {
  const time=draft.mode==='time'
  const tabs=[['match','Crosshair','Kamp'],['map','Map','Bane'],['math','Calculator','Matte']]
  let content='<div class="tabs">'+tabs.map(([key,icon,label])=>'<button class="tab '+(tab===key?'selected':'')+'" data-tab="'+key+'">'+ic(icon)+label+'</button>').join('')+'</div>'
  if (tab==='match'){
    content+='<h3>Spillmodus</h3>'+
      segment('mode',draft.mode,[['time',ic('Timer')+'Lagkamp'],['zone',ic('Flag')+'Sonekamp']])+
      '<p>'+(time?'Laget med flest treff når tiden er ute, vinner.':'Hold sonen i midten uten motspillere der. Hvert hele sekund gir ett poeng.')+'</p>'+
      (time?'<h3>Kamplengde</h3>'+segment('minutes',draft.minutes,[1,3,5,10].map(n=>[n,n+' min'])):
      '<h3>Først til</h3>'+segment('target',draft.target,[15,30,45,60].map(n=>[n,n+' p'])))+
      '<h3>Vanskelighetsgrad for botene</h3>'+segment('difficulty',draft.difficulty,[['easy','Lett'],['normal','Normal'],['hard','Vanskelig']])
  } else if (tab==='map') {
    content+='<div class="map-options">'+arenas.map((a,i)=>'<button class="map-choice choice" data-field="map" data-value="'+i+'" aria-pressed="'+(i===draft.map)+'"><img src="./'+a.id+'.jpg" alt=""><span><strong>'+a.name+'</strong>'+a.hint+'</span>'+(i===draft.map?ic('Check'):'')+'</button>').join('')+'</div>'
  } else {
    content+='<h3>Velg gangetabeller <button id="all">'+(draft.tables.length===10?'Fjern alle':'Velg alle')+'</button></h3>'+
    '<div class="table-grid">'+tables.map(n=>'<button class="choice" data-field="table" data-value="'+n+'" aria-pressed="'+draft.tables.includes(n)+'">'+n+'×</button>').join('')+'</div>'+
    '<h3>Andre regnearter</h3><div class="options">'+
    [['addition','+ Addisjon'],['subtraction','− Subtraksjon']].map(([k,t])=>'<button class="choice" aria-pressed="'+draft[k]+'" data-field="'+k+'" data-value="1">'+t+'</button>').join('')+'</div>'+
    '<p>Pluss og minus gir svar fra 0 til 20. Du kan velge flere typer oppgaver samtidig.</p>'
  }
  const valid=draft.addition||draft.subtraction||draft.tables.length
  showDialog('Kampoppsett',content+(valid?'':'<p class="error">Velg minst én regneart eller gangetabell.</p>')+commit('Lagre oppsett'),closeDialog,'setup')
  $('#commit').disabled=!valid
  $('#commit').onclick=()=>{Object.assign(settings,draft);save();closeDialog()}
  dialog.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>showSetup(b.dataset.tab,draft))
  if(tab==='math')$('#all').onclick=()=>{draft.tables=draft.tables.length===10?[]:[...tables];showSetup(tab,draft)}
  bindFields((field,v)=>{
    if(field==='table')draft.tables=draft.tables.includes(v)?draft.tables.filter(t=>t!==v):[...draft.tables,v]
    else if(typeof draft[field]==='boolean')draft[field]=!draft[field]
    else draft[field]=v
    showSetup(tab,draft)
    dialog.querySelector('[data-field="'+field+'"][data-value="'+v+'"]')?.focus({preventScroll:true})
  })
}
$('#setup').onclick=()=>showSetup()
$('#arena-choice').onclick=()=>showSetup('map')

export function showSettings(onBack=closeDialog) {
  const draft={...settings}
  function edit(){
    showDialog('Innstillinger','<h3>Lydeffekter</h3>'+segment('sound',+draft.sound,[[1,'På'],[0,'Av']])+
      '<h3>Grafikk</h3>'+segment('quality',draft.quality,[['low','Lav'],['auto','Automatisk'],['high','Høy']])+
      '<p>Lavere oppløsning kan gi jevnere bevegelser.</p>'+
      '<h3><label for="sensitivity">Musefølsomhet</label><output>'+draft.sensitivity+' %</output></h3>'+
      '<input id="sensitivity" type="range" min="25" max="225" step="5" value="'+draft.sensitivity+'">'+commit('Lagre'),onBack)
    $('#sensitivity').oninput=e=>{
      draft.sensitivity=Number(e.target.value)
      $('output').textContent=draft.sensitivity+' %'
    }
    bindFields((key,value)=>{draft[key]=key==='sound'?!!value:value;edit()})
    $('#commit').onclick=()=>{Object.assign(settings,draft);save();audio.unlock();onBack()}
  }
  edit()
}
$('#settings').onclick=()=>showSettings()
$('#profile').onclick=()=>{
  showDialog('Spillerprofil','<form id="profile-form"><h3><label for="nickname">Kallenavn</label></h3>'+
    '<input id="nickname" type="text" maxlength="16" autocomplete="off" required>'+
    '<h3>Nivå '+level()+'<output>'+(settings.xp%100)+' / 100 XP</output></h3>'+
    '<div class="level-bar"><span style="width:'+settings.xp%100+'%"></span></div>'+
    '<div class="stats">'+stat(settings.played,'Kamper')+stat(settings.won,'Seire')+stat(settings.hits,'Treff')+stat(settings.answered,'Riktige svar')+'</div>'+
    '<p>Fullfør en kamp for å tjene 5 XP per riktig svar og 20 XP ved seier. Framgangen lagres i denne nettleseren.</p>'+commit('Lagre')+'</form>')
  $('#nickname').value=settings.name
  $('#profile-form').onsubmit=e=>{e.preventDefault();settings.name=$('#nickname').value.trim()||'Spiller 1';save();closeDialog()}
}
export const stat=(n,label)=>'<div><strong>'+n+'</strong><span>'+label+'</span></div>'
export function howTo(onBack=closeDialog) {
  const keys=[['W A S D','Beveg deg'],['Mus','Se deg rundt'],['Venstreklikk','Skyt'],['Høyreklikk','Hold for å sikte'],['Shift','Løp'],['R','Lad om'],['Enter','Svar'],['Esc','Kampmeny / pause']]
  showDialog('Slik spiller du','<p>Velg flerspiller og del romkoden, eller spill alene med boter. Treff motspillerne på det andre laget. Ett treff er nok!</p>'+
    '<div class="rules"><div>'+ic('RotateCcw')+'<span><b>10 skudd i magasinet</b>Løs én oppgave for å lade om. Ved tomt magasin vises oppgaven automatisk.</span></div>'+
    '<div>'+ic('Target')+'<span><b>Når du blir truffet</b>Svar riktig på fem oppgaver. Så venter du fire sekunder i kø før du er tilbake.</span></div></div>'+
    '<p>I flerspiller fortsetter kampen mens du regner. Finn dekning før du lader om. I enspiller stopper klokka.</p>'+
    '<h3>Kontroller</h3><div class="controls">'+keys.map(([key,label])=>'<span><kbd>'+key+'</kbd>'+label+'</span>').join('')+
    '</div><p>Du kan også sikte med piltastene og skyte med mellomrom.</p>'+commit('Skjønner'),onBack)
  $('#commit').onclick=onBack
}
$('#how').onclick=()=>howTo()
