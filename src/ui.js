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
import './categories.css'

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
const categories=[
  ['tables','Ganging','7 × 8'],
  ['addition','Addisjon','8 + 7'],
  ['subtraction','Subtraksjon','16 − 9'],
  ['division','Divisjon','24 ÷ 6'],
  ['fractions','Brøk','½ av 12'],
  ['algebra','Algebra','x + 4 = 9']
]
const defaults={
  name:'Spiller 1',xp:0,played:0,won:0,answered:0,hits:0,
  map:0,mode:'time',minutes:5,target:45,difficulty:'easy',tables:[...tables],
  addition:true,subtraction:true,division:false,fractions:false,algebra:false,
  quality:'auto',sensitivity:100,sound:true
}
const isSelected=(data,key)=>key==='tables' ? !!data.tables?.length : data[key]===true
const hasMath=data=>categories.some(([key])=>isSelected(data,key))

function validateMath(data) {
  data.tables=tables.filter(n=>Array.isArray(data.tables) && data.tables.includes(n))
  for (const [key] of categories) {
    if (key!=='tables' && typeof data[key]!=='boolean') data[key]=defaults[key]
  }
  // Repair an empty selection without losing the rest of an existing profile.
  if (!hasMath(data)) {
    data.tables=[...tables]
    data.addition=data.subtraction=true
  }
}
function load() {
  try {
    const data={...defaults,...JSON.parse(localStorage.getItem('mathball-v1'))}
    validateMath(data)
    if (Number.isInteger(data.map) && arenas[data.map]) return data
  } catch {}
  return {...defaults,tables:[...tables]}
}
export const settings=load()
export function save() {
  validateMath(settings)
  try { localStorage.setItem('mathball-v1',JSON.stringify(settings)) } catch {}
  refresh()
}
function toggleIcon(selector,icon,title) {
  const b=$(selector)
  b.innerHTML=ic(icon)
  b.title=title
  b.setAttribute('aria-label',title)
}
export function mathSummary(data,compact=false) {
  const topics=categories.filter(([key])=>isSelected(data,key))
  if (compact && topics.length>1) {
    if (topics.length===2 && data.addition && data.subtraction) return 'Pluss og minus'
    return topics.length===categories.length ? 'Alle 6 kategorier' : 'Blandet matte'
  }
  return topics.map(([key,label])=>{
    if (key!=='tables') return label
    if (data.tables.length===10) return '3–12-gangen'
    if (data.tables.length===1) return data.tables[0]+'-gangen'
    return compact ? 'Gangetabellen' : 'Ganging ('+data.tables.join(', ')+')'
  }).join(' · ')
}
export const level=()=>1+Math.floor(settings.xp/100)
function refresh() {
  const {map,name,xp,sound,mode,target,minutes}=settings
  $('#username').textContent=name
  $('#level').textContent='Nivå '+level()
  $('.xpbar i').style.width=xp%100+'%'
  $('#mode').textContent=mode==='time'?'Lagkamp · '+minutes+' min':'Sonekamp · '+target+' p'
  $('#math').textContent=mathSummary(settings,true)
  $('#math').title=mathSummary(settings)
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
  // A touch started on the reload control can end on the new backdrop.
  if(e.target!==dialog || !back || dialog.classList.contains('quiz')) return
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

function mathPanel() {
  return `<div class="math-heading">
      <h3 id="category-label">Oppgavetyper</h3>
      <button id="math-all">Velg alle</button>
      <button id="math-clear">Fjern alle</button>
    </div>
    <div class="category-grid" role="group" aria-labelledby="category-label">
      ${categories.map(([key,label,example])=>`
        <button class="choice category" data-field="${key}" aria-label="${label}" aria-describedby="sample-${key}">
          <span>${label}</span>
          <strong id="sample-${key}">${example}</strong>
          <i aria-hidden="true">${ic('Check')}</i>
        </button>`).join('')}
    </div>
    <div class="math-heading">
      <h3 id="table-label">Gangetabeller</h3>
      <button id="all"></button>
    </div>
    <div class="table-grid" role="group" aria-labelledby="table-label">
      ${tables.map(n=>`<button class="choice" data-field="table" data-value="${n}" aria-label="${n}-gangen">${n}×</button>`).join('')}
    </div>`
}
function validateSetup(draft) {
  const valid=hasMath(draft)
  $('#commit').disabled=!valid
  $('#math-warning').textContent=valid ? '' : 'Velg minst én oppgavetype under Matte.'
}
function bindMath(draft) {
  let previousTables=draft.tables
  // Update in place so each tap keeps scroll position and keyboard focus.
  function update() {
    dialog.querySelectorAll('.category').forEach(b=>b.setAttribute('aria-pressed',isSelected(draft,b.dataset.field)))
    dialog.querySelectorAll('.table-grid button').forEach(b=>b.setAttribute('aria-pressed',draft.tables.includes(Number(b.dataset.value))))
    $('#sample-tables').textContent=(draft.tables.includes(7) ? 7 : draft.tables[0] ?? 7)+' × 8'
    $('#all').textContent=draft.tables.length===tables.length ? 'Fjern alle tabeller' : 'Velg alle tabeller'
    validateSetup(draft)
  }
  function selectAll(selected) {
    for (const [key] of categories) {
      if (key!=='tables') draft[key]=selected
    }
    draft.tables=selected ? [...tables] : []
    previousTables=draft.tables
    update()
  }
  $('#math-all').onclick=()=>selectAll(true)
  $('#math-clear').onclick=()=>selectAll(false)
  $('#all').onclick=()=>{
    draft.tables=draft.tables.length===tables.length ? [] : [...tables]
    update()
  }
  bindFields((field,n)=>{
    if (field==='table') {
      draft.tables=draft.tables.includes(n) ? draft.tables.filter(t=>t!==n) : [...draft.tables,n]
    } else if (field==='tables') {
      if (draft.tables.length) {
        previousTables=draft.tables
        draft.tables=[]
      } else draft.tables=previousTables.length ? previousTables : [...tables]
    } else draft[field]=!draft[field]
    update()
  })
  update()
}
function showSetup(tab='match',draft=structuredClone(settings)) {
  const time=draft.mode==='time'
  const tabs=[['match','Crosshair','Kamp'],['map','Map','Bane'],['math','Calculator','Matte']]
  let content='<div class="tabs" role="group" aria-label="Kampoppsett">'+tabs.map(([key,icon,label])=>'<button class="tab '+(tab===key?'selected':'')+'" aria-pressed="'+(tab===key)+'" data-tab="'+key+'">'+ic(icon)+label+'</button>').join('')+'</div>'
  if (tab==='match'){
    content+='<h3>Spillmodus</h3>'+
      segment('mode',draft.mode,[['time',ic('Timer')+'Lagkamp'],['zone',ic('Flag')+'Sonekamp']])+
      '<p>'+(time?'Laget med flest treff når tiden er ute, vinner.':'Hold sonen i midten uten motspillere der. Hvert hele sekund gir ett poeng.')+'</p>'+
      (time?'<h3>Kamplengde</h3>'+segment('minutes',draft.minutes,[1,3,5,10].map(n=>[n,n+' min'])):
      '<h3>Først til</h3>'+segment('target',draft.target,[15,30,45,60].map(n=>[n,n+' p'])))+
      '<h3>Vanskelighetsgrad for botene</h3>'+segment('difficulty',draft.difficulty,[['easy','Lett'],['normal','Normal'],['hard','Vanskelig']])
  } else if (tab==='map') {
    content+='<div class="map-options">'+arenas.map((a,i)=>'<button class="map-choice choice" data-field="map" data-value="'+i+'" aria-pressed="'+(i===draft.map)+'"><img src="./'+a.id+'.jpg" alt=""><span><strong>'+a.name+'</strong>'+a.hint+'</span>'+(i===draft.map?ic('Check'):'')+'</button>').join('')+'</div>'
  } else content+=mathPanel()
  showDialog('Kampoppsett',content+'<p class="error" id="math-warning" role="status"></p>'+commit('Lagre oppsett'),closeDialog,'setup')
  validateSetup(draft)
  $('#commit').onclick=()=>{Object.assign(settings,draft);save();closeDialog()}
  dialog.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
    showSetup(b.dataset.tab,draft)
    $('.tab.selected').focus({preventScroll:true})
  })
  if (tab==='math') return bindMath(draft)
  bindFields((field,v)=>{
    draft[field]=v
    showSetup(tab,draft)
    dialog.querySelector('[data-field="'+field+'"][data-value="'+v+'"]')?.focus()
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
  const keys=[
    ['W A S D','Gå'],['Mus / piltaster','Se deg rundt'],
    ['Klikk / mellomrom','Skyt'],['F / høyreklikk','Sikte av og på'],
    ['Hold Shift','Løp'],['C','Ned på huk / opp'],
    ['Hold Q','Len deg til venstre'],['Hold E','Len deg til høyre'],
    ['R','Lad om'],['Enter','Svar'],
    ['Esc / P','Pause / kampmeny'],['G','Fullskjerm']
  ]
  showDialog('Slik spiller du',`
    <p>Spill alene med boter eller del romkoden og spill sammen. Ett treff er nok!</p>
    <div class="rules">
      <div>${ic('RotateCcw')}<span><b>10 skudd i magasinet</b>
        Finn dekning, trykk R eller «Lad om» og løs én oppgave. Du må lade om selv, også når magasinet er tomt.
        Kampen fortsetter mens du lader om, både alene og med andre.</span></div>
      <div>${ic('Target')}<span><b>Når du blir truffet</b>
        Svar riktig på fem oppgaver. Etter fire sekunder i kø er du tilbake.</span></div>
    </div>
    <div class="tabs" role="group" aria-label="Kontroller">
      <button class="tab" aria-controls="key-help">${ic('Keyboard')} Tastatur og mus</button>
      <button class="tab" aria-controls="touch-help">iPad</button>
    </div>
    <div id="key-help" class="controls">${keys.map(([key,label])=>`<span><kbd>${key}</kbd>${label}</span>`).join('')}</div>
    <div id="touch-help">
      <p>Styr med spaken til venstre. Dra på høyre side for å se deg rundt. Du kan også dra på «Skyt» mens du skyter.</p>
      <p>Trykk på «Sikt», «Løp» eller «Huk» for å slå dem av eller på. «Lad om» fyller magasinet. Pauseknappen er øverst til høyre.</p>
      <p>Trykk på «Len V» eller «Len H» for å lene deg til venstre eller høyre. Trykk igjen for å rette deg opp.</p>
    </div>
    <p>I flerspiller fortsetter kampen selv om du åpner kampmenyen.</p>
    ${commit('Skjønner')}`,onBack,'howto')
  const buttons=dialog.querySelectorAll('[aria-controls]')
  function controls(selected) {
    buttons.forEach(b=>{
      b.classList.toggle('selected',b===selected)
      b.setAttribute('aria-pressed',b===selected)
      document.getElementById(b.getAttribute('aria-controls')).hidden=b!==selected
    })
  }
  buttons.forEach(b=>b.onclick=()=>controls(b))
  const touch=navigator.maxTouchPoints>0 || matchMedia('(pointer: coarse)').matches
  controls(buttons[touch ? 1 : 0])
  $('#commit').onclick=onBack
}
$('#how').onclick=()=>howTo()
