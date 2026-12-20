import { randomBytes, randomInt } from 'node:crypto'
import { arenas } from '../src/arenas.js'
import { MultiMatch } from '../src/match.js'
import { PROTOCOL, RECONNECT_MS, STEP, TICKS_PER_UPDATE, encodeBall, encodeEvent, encodeFighter } from '../src/protocol.js'

const lobbyMs=20*60*1000
const slots=[0,4,1,5,2,6,3,7]
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x))
const pick=(v,allowed,def)=>allowed.includes(v)?v:def
const key=()=>randomBytes(24).toString('base64url')

function options(s) {
  if(!s || typeof s!=='object')return null
  const tables=Array.isArray(s.tables)?[...new Set(s.tables.filter(t=>Number.isInteger(t)&&t>=3&&t<=12))]:[]
  const addition=s.addition===true,subtraction=s.subtraction===true
  const division=s.division===true,fractions=s.fractions===true,algebra=s.algebra===true
  if(!addition&&!subtraction&&!tables.length&&!division&&!fractions&&!algebra)return null
  return {
    tables,addition,subtraction,division,fractions,algebra,
    map:Number.isInteger(s.map)&&arenas[s.map]?s.map:0,
    mode:s.mode==='zone'?'zone':'time',minutes:pick(s.minutes,[1,3,5,10],5),target:pick(s.target,[15,30,45,60],45),
    difficulty:pick(s.difficulty,['easy','normal','hard'],'easy'),bots:s.bots!==false
  }
}
function nickname(value){
  if(typeof value!=='string')return ''
  return value.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} _.'-]/gu,'').trim().replace(/ +/g,' ').slice(0,16).trim()
}
function uniqueName(value,seats){
  const names=new Set(seats.map(s=>s.name.toLowerCase()))
  let name=value,n=1
  while(names.has(name.toLowerCase()))name=value.slice(0,13)+' '+(++n)
  return name
}
function send(ws,data) {
  if(ws?.readyState!==1)return false
  if(ws.bufferedAmount>262144){ws.terminate();return false}
  ws.send(JSON.stringify(data))
  return true
}
function error(ws,message){send(ws,{type:'error',message})}
function clearControl(s) {
  s.control=null
  s.expires=0
  s.tap=false
}
function readInput(m) {
  if (![m.x,m.y,m.yaw,m.pitch].every(Number.isFinite))return null
  return {x:clamp(m.x,-1,1),y:clamp(m.y,-1,1),yaw:m.yaw%(2*Math.PI),pitch:clamp(m.pitch,-1.43,1.43),
    crouch:m.crouch===true,lean:Number.isFinite(m.lean)?clamp(m.lean,-1,1):0,
    sprint:m.sprint===true,aim:m.aim===true,fire:m.fire===true}
}
function quizFor(q) {
  if(!q)return null
  const {id,reason,done,need,mistakes,question:{a,b,c,kind,op}}=q
  return {id,reason,done,need,mistakes,question:{a,b,c,kind,op}}
}

export class Rooms {
  rooms=new Map()
  constructor({limit=12,countdown=3}={}) {
    this.limit=limit
    this.countdown=countdown
  }
  describe(room,s) {
    const roster=room.seats.map(p=>({id:p.id,name:p.name,connected:!!p.ws}))
    return {code:room.code,roster,host:room.host.id,self:s.id,settings:room.settings}
  }
  announce(room) {
    for(const s of room.seats)if(s.ws)send(s.ws,{type:'room',room:this.describe(room,s)})
  }
  enter(ws,m,now) {
    if (m.version!==PROTOCOL)return error(ws,'Last siden på nytt for å få siste spillversjon.')
    const name=nickname(m.name)
    let room=this.rooms.get(m.code), s
    if(m.type==='resume') {
      s=room?.seats.find(p=>p.key===m.key)
      if(!s || (!s.ws && now>=s.until))return error(ws,'Plassen er utløpt. Bli med i et nytt rom.')
      if (s.ws) {
        s.ws.seat=null
        s.ws.close(4001,'New connection')
      }
    } else {
      if(!name)return error(ws,'Velg et kallenavn med bokstaver eller tall.')
      if(m.type==='create'){
        if(this.rooms.size>=this.limit)return error(ws,'Spillserveren er full. Prøv igjen litt senere.')
        const settings=options(m.settings)
        if(!settings)return error(ws,'Velg minst én kategori under Kampoppsett.')
        let code
        do { code=String(randomInt(100000,1000000)) } while(this.rooms.has(code))
        room={code,settings,seats:[],round:0,game:null,created:now}
        this.rooms.set(code,room)
      }
      if(!room)return error(ws,'Fant ikke rommet. Sjekk romkoden.')
      if(room.game)return error(ws,'Kampen er i gang. Vent til neste runde.')
      if(room.seats.length>=8)return error(ws,'Rommet er fullt. Det er plass til åtte spillere.')
      const id=slots.find(id=>!room.seats.some(p=>p.id===id))
      s={id,key:key(),name:uniqueName(name,room.seats),room}
      room.seats.push(s)
      room.host??=s
    }
    s.ws=ws
    ws.seat=s
    clearControl(s)
    room.idleSince=now
    send(ws,{type:'welcome',key:s.key,code:room.code})
    if(room.game || s.pendingResult)this.begin(room,s)
    if(!room.game)this.announce(room)
  }
  start(room,s,now){
    if(s!==room.host)return error(s.ws,'Bare verten kan starte kampen.')
    const connected=room.seats.filter(p=>p.ws)
    if(connected.length<2)return error(s.ws,'Vent på minst én medspiller.')
    if(!room.settings.bots && !connected.some(p=>(p.id<4)!==(s.id<4)))return error(s.ws,'Det må være spillere på begge lag.')
    this.removeSeats(room,room.seats.filter(p=>!p.ws),now)
    room.game=new MultiMatch(arenas[room.settings.map],room.settings,room.seats.map(({id,name})=>({id,name})))
    room.round++
    room.clock=now
    room.startAt=now+this.countdown*1000
    room.ticks=0
    room.bank=0
    for(const seat of room.seats){
      clearControl(seat)
      seat.ack=0
      seat.epoch=0
      seat.lastPhase='playing'
      seat.pendingResult=null
      this.begin(room,seat)
    }
  }
  begin(room,s){
    if(!send(s.ws,{type:'begin',room:this.describe(room,s),round:room.round}))return
    if(s.pendingResult){
      if(send(s.ws,s.pendingResult))s.pendingResult=null
    }else this.sendState(room,s,this.snapshot(room,[]))
  }
  receive(ws,m,now=performance.now()) {
    if(!m || typeof m.type!=='string')return
    const s=ws.seat
    if(!s){
      if(!['join','create','resume'].includes(m.type))return
      if((ws.tries=(ws.tries||0)+1)>5){ws.close(4002);return}
      return this.enter(ws,m,now)
    }
    const {room}=s,g=room.game
    if(m.type==='leave'){this.removeSeats(room,[s],now);ws.close(1000);return}
    if(!g){
      if(m.type==='start')return this.start(room,s,now)
      if(m.type==='team'){
        const next=slots.find(id=>(id<4)!==(s.id<4)&&!room.seats.some(p=>p.id===id))
        if(next===undefined)return error(ws,'Det andre laget er fullt.')
        s.id=next
        room.idleSince=now
        this.announce(room)
      }
      return
    }
    if(m.round!==room.round || now<room.startAt)return
    const player=g.players.get(s.id)
    if(!player)return
    if(m.type==='answer') {
      if(player.phase!=='math'||player.quiz.id!==m.id)return
      if(!Number.isInteger(m.value)||m.value<0||m.value>999)return
      if(now-(s.answerAt??-Infinity)<95){send(ws,{type:'answer',id:m.id,retry:true});return}
      s.answerAt=now
      const correct=g.answer(s.id,m.value,m.id)
      send(ws,{type:'answer',id:m.id,correct})
      this.sendState(room,s,this.snapshot(room,[]))
    }
    if(player.phase!=='playing' || m.epoch!==s.epoch)return
    if(m.type==='reload'){
      if(g.reload(s.id,m.crouch))this.sendState(room,s,this.snapshot(room,[]))
    }
    if(m.type==='input' && Number.isSafeInteger(m.seq) && m.seq>s.ack){
      const control=readInput(m)
      if(!control)return
      s.control=control
      // Retain a quick press/release between ticks. A held trigger sends fresh presses.
      s.tap=control.fire || (s.tap && now<=s.expires)
      s.expires=now+350
      s.ack=m.seq
    }
  }
  disconnect(ws,now=performance.now()){
    const s=ws.seat
    if(!s || s.ws!==ws)return
    clearControl(s)
    s.ws=null
    ws.seat=null
    s.until=now+RECONNECT_MS
    if(!s.room.game)this.announce(s.room)
  }
  removeSeats(room,leaving,now){
    if(!leaving.length)return
    // Apply simultaneous expirations before choosing a new host or declaring a forfeit.
    for(const s of leaving){
      if(s.ws)s.ws.seat=null
      room.game?.leave(s.id)
    }
    room.seats=room.seats.filter(p=>!leaving.includes(p))
    if(!room.seats.length){this.rooms.delete(room.code);return}
    if(leaving.includes(room.host))room.host=room.seats.find(p=>p.ws)??room.seats[0]
    if(room.game){
      if(!room.settings.bots && !room.seats.some(p=>(p.id<4)!==(room.seats[0].id<4))){
        room.game.end()
        room.abandoned=true
      }
      this.broadcast(room,now)
    }else this.announce(room)
  }
  snapshot(room,events) {
    const g=room.game
    return {type:'state', round:room.round, countdown:Math.max(0,Math.ceil((room.startAt-room.clock)/1000)),
      time:Math.round(g.time*1000)/1000,score:g.score,zoneOwner:g.zoneOwner,
      fighters:g.fighters.map(encodeFighter),balls:g.balls.map(encodeBall),events}
  }
  sendState(room,s,state) {
    const g=room.game,p=g.players.get(s.id)
    if(!p)return
    const phase=g.phase==='ended'?'ended':p.phase
    if(phase!==s.lastPhase){
      s.epoch++
      s.lastPhase=phase
      clearControl(s)
    }
    const packet={...state,ack:s.ack,epoch:s.epoch,phase,stats:p.stats,
      quiz:phase==='math'?quizFor(p.quiz):null,abandoned:room.abandoned||undefined}
    // Save only undelivered final snapshots, privately on the reserved seat.
    if(!send(s.ws,packet) && phase==='ended')s.pendingResult=packet
  }
  broadcast(room,now){
    const g=room.game
    const state=this.snapshot(room,g.events.splice(0).map(encodeEvent))
    state.names=g.fighters.map(p=>[p.id,p.name,g.players.has(p.id)])
    for(const s of room.seats)this.sendState(room,s,state)
    if(g.phase==='ended'){
      room.game=null
      room.abandoned=false
      room.idleSince=now
      this.announce(room)
    }
  }
  tick(now=performance.now()) {
    for(const room of this.rooms.values()){
      this.removeSeats(room,room.seats.filter(s=>!s.ws&&now>=s.until),now)
      if(!room.seats.length)continue
      if(!room.game){
        if(now-room.idleSince>lobbyMs){
          for(const s of room.seats){if(s.ws){s.ws.seat=null;s.ws.close(4003,'Inactive room')}}
          this.rooms.delete(room.code)
        }
        continue
      }
      const delta=Math.min(.2,Math.max(0,(now-room.clock)/1000))
      room.clock=now
      room.bank+=delta
      let emit=false
      while(room.bank>=STEP){
        room.bank-=STEP
        if(++room.ticks%TICKS_PER_UPDATE===0)emit=true
        if(now-(room.bank+STEP)*1000+1e-6<room.startAt)continue
        const inputs=new Map()
        for(const s of room.seats){
          if(!s.control || now>s.expires)continue
          inputs.set(s.id,{...s.control,fire:s.tap})
          s.tap=false
        }
        room.game.step(STEP,inputs)
        if(room.game.phase==='ended'){emit=true;break}
      }
      if(emit)this.broadcast(room,now)
    }
  }
}
