import { arenas } from './arenas.js'
import { movePlayer } from './match.js'
import { PROTOCOL, RECONNECT_MS, decodeFighter, decodeBall, decodeEvent } from './protocol.js'

const clamp=(v,min,max)=>Math.max(min, Math.min(max,v))
const sessionName='mathball-seat'
export function savedSeat(){
  try{return JSON.parse(sessionStorage.getItem(sessionName))}catch{return null}
}
function remember(seat) {
  try{
    if(seat)sessionStorage.setItem(sessionName,JSON.stringify(seat))
    else sessionStorage.removeItem(sessionName)
  }catch{}
}

export class Connection {
  constructor(handlers) {
    this.handlers=handlers
    this.seat=null
    this.round=null
    this.attempt=0
    this.closed=false
  }
  connect(request) {
    if(this.closed)return
    if(request.type==='resume'){
      this.seat={code:request.code,key:request.key}
      this.deadline??=Date.now()+RECONNECT_MS
    }
    const url=new URL('/mathball/ws',location.href)
    url.protocol=location.protocol==='https:'?'wss:':'ws:'
    const ws=this.socket=new WebSocket(url)
    let welcomed=false
    const disconnected=code=>{
      if(this.closed || ws!==this.socket)return
      clearTimeout(this.watchdog)
      this.socket=null
      if(code===4001)return this.fail('Spilleren er koblet til i en annen fane.')
      if(code===4003)return this.fail('Venterommet ble lukket etter 20 minutter uten aktivitet.')
      this.deadline??=Date.now()+RECONNECT_MS
      const delay=Math.min(++this.attempt*500,3000)
      if(!this.seat || Date.now()+delay>=this.deadline)return this.fail('Mistet forbindelsen til spillserveren. Prøv igjen.')
      if(this.attempt===1)this.handlers.reconnecting()
      this.retry=setTimeout(()=>this.connect({type:'resume',...this.seat}),delay)
    }
    // A stalled socket may stay open long after the last snapshot.
    const watch=ms=>{
      clearTimeout(this.watchdog)
      this.watchdog=setTimeout(()=>{
        disconnected()
        ws.close()
      },ms)
    }
    watch(this.seat?3500:7000)
    ws.onopen=()=>{
      if(ws===this.socket)this.send({...request,version:PROTOCOL})
    }
    ws.onmessage=event=>{
      if(this.closed || ws!==this.socket)return
      const packet=JSON.parse(event.data)
      switch(packet.type){
        case 'welcome':
          welcomed=true
          this.attempt=0
          this.deadline=null
          this.seat={code:packet.code,key:packet.key}
          remember(this.seat)
          break
        case 'room':
          watch(30000)
          this.room=packet.room
          this.handlers.room(this.room)
          break
        case 'keepalive':
          watch(30000)
          break
        case 'begin':
          watch(5000)
          this.room=packet.room
          this.round=new OnlineMatch(packet,data=>this.send(data))
          break
        case 'state':
          if(this.round && packet.round===this.round.number){
            watch(5000)
            const first=!this.round.me
            this.round.apply(packet)
            if(first)this.handlers.begin(this.round)
            else this.handlers.update(this.round)
          }
          break
        case 'answer':
          this.handlers.answer(packet)
          break
        case 'error':
          if(this.room && welcomed)this.handlers.error(packet.message)
          else this.fail(packet.message)
      }
    }
    ws.onclose=event=>disconnected(event.code)
  }
  send(data){
    if(this.socket?.readyState!==WebSocket.OPEN)return false
    this.socket.send(JSON.stringify(data))
    return true
  }
  fail(message){
    this.close()
    this.handlers.failure(message)
  }
  close(){
    this.closed=true
    clearTimeout(this.retry)
    clearTimeout(this.watchdog)
    remember(null)
    this.send({type:'leave'})
    this.socket?.close()
  }
}

// The server owns positions, collisions, ammunition, scores and questions.
// Between snapshots we predict just our motion, then reconcile on the next ack.
export class OnlineMatch {
  constructor({room,round},send) {
    this.number=round
    this.room=room
    this.settings=room.settings
    this.arena=arenas[room.settings.map]
    this.send=data=>send({...data,round,epoch:this.epoch})
    this.players=new Map()
    this.names=new Map(room.roster.map(p=>[p.id,{name:p.name,human:true}]))
    this.events=[]
    this.pending=[]
    this.timeSinceSend=1
    this.shot=false
    this.correction={x:0,z:0}
  }
  apply(packet) {
    const reset=packet.epoch!==this.epoch
    if(reset){
      this.pending=[]
      this.shot=false
      this.correction={x:0,z:0}
      this.seq=packet.ack
      this.timeSinceSend=1
    }
    for(const field of ['phase','quiz','stats','epoch','time','score','zoneOwner','countdown','abandoned'])
      this[field]=packet[field]
    for(const [id,name,human] of packet.names??[])this.names.set(id,{name,human})
    this.pending=this.pending.filter(m=>m.seq>packet.ack)
    this.fighters=packet.fighters.map(data=>{
      const next=decodeFighter(data)
      const id=next.id
      let player=this.players.get(id)
      const local=id===this.room.self
      const jump=!player || player.alive!==next.alive || (local && reset)
      if(!player){
        player={id,team:id<4?'blue':'orange'}
        this.players.set(id,player)
      }
      Object.assign(player,this.names.get(id))
      if(jump)Object.assign(player,next)
      else {
        const {x,z,pitch,yaw,lean}=player
        Object.assign(player,next,{x,z,pitch,yaw,lean})
        if(local){
          // Replay input since the last server confirmation using the same wall tests.
          for(const step of this.pending) {
            next.yaw=step.yaw
            movePlayer(next,step,step.dt,this.arena)
          }
          player.crouch=next.crouch
          this.correction={x:next.x-x,z:next.z-z}
          if(Math.hypot(this.correction.x,this.correction.z)>1.4){
            player.x=next.x;player.z=next.z
            this.correction={x:0,z:0}
          }
        }
      }
      player.target=next
      return player
    })
    this.me=this.players.get(this.room.self)
    this.balls=packet.balls.map(b=>decodeBall(b,this.players))
    for(const e of packet.events)this.events.push(decodeEvent(e,this.players))
  }
  aim(dx,dy){
    if(this.phase!=='playing')return
    this.me.yaw=(this.me.yaw+dx)%(2*Math.PI)
    this.me.pitch=clamp(this.me.pitch+dy,-1.43,1.43)
  }
  reload(crouch){
    if(!this.countdown && this.phase==='playing')this.send({type:'reload',crouch})
  }
  answer(value) {
    if(this.phase==='math')return this.send({type:'answer',value,id:this.quiz.id})
    return false
  }
  stop(){
    if(this.phase==='playing' && !this.countdown){
      this.send({type:'input',seq:++this.seq,x:0,y:0,crouch:this.me.crouch,yaw:this.me.yaw,pitch:this.me.pitch})
      this.shot=false
    }
  }
  step(dt,input) {
    const p=this.me
    const blend=1-Math.exp(-dt*26)
    for(const other of this.fighters)if(other!==p) {
      const t=other.target
      for(const k of ['x','z','pitch','lean'])other[k]+=(t[k]-other[k])*blend
      const angle=t.yaw-other.yaw
      other.yaw+=Math.atan2(Math.sin(angle),Math.cos(angle))*blend
    }
    for(const b of this.balls){
      b.age+=dt
      for(const axis of ['x','y','z'])b[axis]+=b.dir[axis]*64*dt
    }
    if(this.phase!=='playing')return
    this.aim(input.turn*dt*2.1,input.tilt*dt*1.4)
    if(this.countdown)return
    p.x+=this.correction.x*blend
    p.z+=this.correction.z*blend
    this.correction.x*=1-blend
    this.correction.z*=1-blend
    movePlayer(p,input,dt,this.arena)
    this.pending.push({seq:this.seq+1,x:input.x,y:input.y,yaw:p.yaw,sprint:input.sprint,aim:input.aim,crouch:input.crouch,lean:input.lean,dt})
    if(this.pending.length>30)this.pending.shift()
    this.timeSinceSend+=dt
    this.shot||=input.fire
    if(this.timeSinceSend>=1/30){
      this.send({type:'input',seq:++this.seq,x:input.x,y:input.y,sprint:input.sprint,aim:input.aim,crouch:input.crouch,lean:input.lean,
        fire:this.shot,yaw:p.yaw,pitch:p.pitch})
      this.timeSinceSend=0
      this.shot=false
    }
  }
}
