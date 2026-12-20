import { createAI } from './bots.js'
import { createPractice } from './practice.js'

export const MAGAZINE = 10
export const RESPAWN = 4
export const EYE = 1.55
const clamp = (v,a,b)=>Math.max(a,Math.min(v,b))
const names = ['Blitz','Nova','Storm','Lyn','Atlas','Komet','Vega','Ekko']
const forward = (yaw,pitch)=>({
  x:-Math.sin(yaw)*Math.cos(pitch), y:Math.sin(pitch), z:-Math.cos(yaw)*Math.cos(pitch)
})

// Swept point vs. box. Each shot is tested up to the nearest intersection
// in this step so thin cover still works at low frame rates.
export function intersect(p,dx,dy,dz,x,y,z,w,h,d,max) {
  let near=0, far=max, axis=0
  const ox=x-p.x, oy=y-p.y, oz=z-p.z
  if (Math.abs(ox)>w+Math.abs(dx) || Math.abs(oz)>d+Math.abs(dz) || Math.abs(oy)>h+Math.abs(dy)) return null
  for (let i=0;i<3;i++) {
    const v=i===0?dx:i===1?dy:dz, o=i===0?ox:i===1?oy:oz, size=i===0?w:i===1?h:d
    if (Math.abs(v)<1e-8) { if (Math.abs(o)>size) return null; continue }
    const a=(o-Math.sign(v)*size)/v, b=(o+Math.sign(v)*size)/v
    if (a>near) { near=a; axis=i }
    far=Math.min(far,b)
    if (near>far) return null
  }
  return {t:near, nx:axis===0?-Math.sign(dx):0, ny:axis===1?-Math.sign(dy):0,nz:axis===2?-Math.sign(dz):0}
}

export function move(p,vx,vz,dt,arena) {
  const r=.4
  p.x=clamp(p.x+vx*dt,r-arena.width/2,arena.width/2-r)
  for (const b of arena.blocks) {
    if (Math.abs(p.z-b.z)<b.d/2+r-1e-6 && Math.abs(p.x-b.x)<b.w/2+r)
      p.x=b.x+Math.sign(p.x-b.x)*(b.w/2+r)
  }
  p.z=clamp(p.z+vz*dt,r-arena.depth/2,arena.depth/2-r)
  for (const b of arena.blocks) {
    if (Math.abs(p.x-b.x)<b.w/2+r-1e-6 && Math.abs(p.z-b.z)<b.d/2+r)
      p.z=b.z+Math.sign(p.z-b.z)*(b.d/2+r)
  }
  p.speed=Math.min(1,Math.hypot(vx,vz)/5)
}

// Server and client prediction use the same speed, diagonal limit and cover.
const axis = v => Number.isFinite(v) ? clamp(v,-1,1) : 0
export function movePlayer(p,input,dt,arena) {
  const x=axis(input.x), y=axis(input.y)
  const s=Math.sin(p.yaw), c=Math.cos(p.yaw)
  const speed=(input.aim===true?3:input.sprint===true?7.4:5.05)/Math.max(1,Math.hypot(x,y))
  move(p,(x*c-y*s)*speed,(-x*s-y*c)*speed,dt,arena)
}

export class MultiMatch {
  constructor(arena,settings,roster) {
    this.arena=arena
    this.settings=settings
    this.ai=settings.bots===false ? null : createAI(arena)
    this.ended=false
    this.ballId=0
    this.questionId=0
    this.time=0
    this.score={blue:0,orange:0}
    this.players=new Map()
    this.fighters=[]
    for (const [id,name] of names.entries()) {
      const human=roster.find(r=>r.id===id)
      if (!human && settings.bots===false) continue
      const team=id<4?'blue':'orange'
      const fighter={name:human?.name??name,id,team,bot:!human,...arena.spawns[team][id%4],pitch:0,alive:true,ammo:MAGAZINE,
        speed:0,delay:0,shield:3,recoil:0,respawn:0,reload:0,kills:0}
      this.fighters.push(fighter)
      if (human) this.players.set(id,{
        fighter,phase:'playing',quiz:null,nextQuestion:createPractice(settings),
        stats:{correct:0,wrong:0,shots:0,hits:0,outs:0,byOp:{}}
      })
    }
    this.balls=[]
    this.events=[]
    this.zoneOwner=null
    this.zoneSeconds=0
    this.solids=[...arena.blocks]
    for (const side of [-1,1]) {
      this.solids.push({x:side*(arena.width/2+.06),z:0,w:.12,d:arena.depth,h:1.15},
        {x:0,z:side*(arena.depth/2+.06),w:arena.width,d:.12,h:1.15})
    }
  }
  get phase() { return this.ended?'ended':'playing' }
  end() {
    this.ended=true
    for (const player of this.players.values()) {
      player.phase='ended'
      player.quiz=null
    }
  }
  leave(id) {
    const player=this.players.get(id)
    if (!player) return false
    this.players.delete(id)
    const p=player.fighter
    if (this.settings.bots===false) {
      this.fighters=this.fighters.filter(f=>f!==p)
      this.balls=this.balls.filter(b=>b.owner!==p)
      // A snapshot can only resolve events for fighters still in its roster.
      this.events=this.events.filter(e=>e.p!==p && e.by!==p && e.b?.owner!==p)
    } else {
      // Keep the position and ammo, but release any human-only math gate.
      p.bot=true
      p.name=names[id]
      p.pitch=0
      if (!p.alive && p.respawn<=0) p.respawn=RESPAWN
      if (p.alive && !p.ammo) p.reload=2.8
    }
    return true
  }
  beginMath(player,reason,done=0) {
    const question=player.nextQuestion()
    // Preserve direct access for grading, omit the solution from JSON.
    Object.defineProperty(question,'answer',{enumerable:false})
    player.phase='math'
    player.quiz={id:++this.questionId,reason,need:reason==='hit'?5:1,done,question,mistakes:0}
    player.fighter.speed=0
  }
  reload(id) {
    const player=this.players.get(id)
    if (player?.phase!=='playing' || !player.fighter.alive || player.fighter.reload>0) return false
    this.beginMath(player,'reload')
    // Only a live match can expose a reloading player to incoming fire.
    if (this.phase==='playing') player.fighter.shield=0
    return true
  }
  answer(id,value,questionId) {
    const player=this.players.get(id)
    if (player?.phase!=='math' || !Number.isInteger(value)) return false
    const {quiz:q,stats,fighter:p}=player
    if (questionId!==undefined && questionId!==q.id) return false
    const record=stats.byOp[q.question.op]??={correct:0,wrong:0}
    if (value!==q.question.answer) {
      q.mistakes++
      stats.wrong++
      record.wrong++
      return false
    }
    record.correct++
    stats.correct++
    q.done++
    if (q.done<q.need) {
      this.beginMath(player,q.reason,q.done)
    } else if (q.reason==='hit') {
      player.quiz=null
      player.phase='queue'
      p.respawn=RESPAWN
    } else {
      player.quiz=null
      player.phase='playing'
      p.ammo=MAGAZINE
      p.reload=.45
    }
    return true
  }
  spawn(p) {
    const points=this.arena.spawns[p.team]
    const safety=point=>Math.min(...this.fighters.filter(f=>f.alive).map(f=>
      Math.hypot(point.x-f.x,point.z-f.z)+(f.team===p.team?5:0)))
    const best=points.reduce((a,b)=>safety(b)>safety(a)?b:a,points[p.id%4])
    Object.assign(p,best,{alive:true,ammo:MAGAZINE,shield:3.5,respawn:0,reload:0,delay:0,pitch:0,recoil:0,speed:0})
    const player=this.players.get(p.id)
    if (player) player.phase='playing'
  }
  fire(p,aimed=false) {
    if(this.phase==='math' || this.phase==='ended' || !p.alive || p.ammo<1 || p.delay>0 || p.reload>0) return
    const user=this.players.get(p.id)
    if (user && user.phase!=='playing') return
    const spread=user ? 0 : ({easy:.135,normal:.078,hard:.045}[this.settings.difficulty] ?? .078)
    p.delay=user ? .21 : .31
    p.recoil=1
    p.shield=0
    p.ammo--
    if (user) user.stats.shots++
    else if (p.ammo===0) p.reload=2.8
    const dir=forward(p.yaw+(Math.random()-.5)*2*spread,p.pitch+(Math.random()-.5)*1.5*spread)
    this.balls.push({id:++this.ballId,owner:p,x:p.x,y:EYE,z:p.z,dir,age:0,aimed})
    this.events.push({type:'shot',p})
  }
  hit(p,by) {
    p.alive=false
    by.kills++
    this.events.push({type:'hit',p,by})
    const shooter=this.players.get(by.id)
    if (shooter) shooter.stats.hits++
    if (this.settings.mode==='time') this.score[by.team]++
    const player=this.players.get(p.id)
    if (player) {
      player.stats.outs++
      this.beginMath(player,'hit')
    } else p.respawn=7+Math.random()*2
  }
  advanceBall(b,dt) {
    const length=dt*64,dx=length*b.dir.x,dy=length*b.dir.y,dz=length*b.dir.z
    let t=1, surface=null, target=null
    if (dy<0 && b.y+dy<=0) { t=-b.y/dy; surface={nx:0,ny:1,nz:0} }
    for (const wall of this.solids) {
      const hit=intersect(b,dx,dy,dz,wall.x,wall.h/2,wall.z,wall.w/2,wall.h/2,wall.d/2,t)
      if (hit) { t=hit.t; surface=hit }
    }
    for (const p of this.fighters) {
      if (!p.alive || p.team===b.owner.team || p.shield>0) continue
      const hit=intersect(b,dx,dy,dz,p.x,.94,p.z,.41,.94,.41,t)
      if (hit) { t=hit.t; target=p }
    }
    b.x+=dx*t; b.y+=dy*t; b.z+=dz*t; b.age+=dt*t
    if (target || surface) {
      if (target) this.hit(target,b.owner)
      this.events.push({type:'splash',b,surface:target?null:surface})
      return false
    }
    return b.age<1.25 && b.y<16 && Math.abs(b.x)<this.arena.width/2 && Math.abs(b.z)<this.arena.depth/2
  }
  updateZone(dt) {
    const {zone}=this.arena
    let blue=false,orange=false
    for (const p of this.fighters) {
      if(!p.alive || Math.hypot(p.x-zone.x,p.z-zone.z)>zone.r) continue
      if(p.team==='blue') blue=true
      else orange=true
    }
    const owner=blue && orange?'contested':blue?'blue':orange?'orange':null
    if (owner!==this.zoneOwner) { this.zoneSeconds=0; this.zoneOwner=owner }
    if (owner && owner!=='contested') {
      this.zoneSeconds+=dt
      if (this.zoneSeconds>=1) {
        this.zoneSeconds--
        this.score[owner]++
        if (this.score[owner]>=this.settings.target) this.end()
      }
    }
  }
  controls(p,inputs) {
    const input=inputs?.get(p.id)
    if (Number.isFinite(input?.yaw)) p.yaw=input.yaw
    if (Number.isFinite(input?.pitch)) p.pitch=clamp(input.pitch,-1.43,1.43)
    return input
  }
  step(dt,inputs) {
    if (this.phase!=='playing' && this.phase!=='queue') return
    this.time+=dt
    const {mode,difficulty,minutes}=this.settings
    if(mode==='time' && this.time>=minutes*60-1e-7) { this.end(); return }
    for (const p of this.fighters) {
      const player=this.players.get(p.id)
      if(!p.alive) {
        if (player && player.phase!=='queue') continue
        p.respawn-=dt
        if (p.respawn<=1e-6) this.spawn(p)
        continue
      }
      p.delay-=dt
      p.shield=Math.max(0,p.shield-dt)
      p.recoil=Math.max(0,p.recoil-dt*6.2)
      if(p.reload>0) {
        p.reload=Math.max(0,p.reload-dt)
        if(!p.reload) p.ammo=MAGAZINE
      }
      if (player) {
        const input=player.phase==='playing' && this.controls(p,inputs,dt)
        if (!input) { p.speed=0; continue }
        movePlayer(p,input,dt,this.arena)
        if (input.fire===true) this.fire(p,input.aim===true)
      } else {
        const a=this.ai(p,this.fighters,dt,this.time,mode,difficulty)
        move(p,a.vx,a.vz,dt,this.arena)
        p.yaw=a.yaw
        if (a.shoot) this.fire(p)
      }
    }
    for (let i=this.balls.length-1;i>=0;i--) {
      if (!this.advanceBall(this.balls[i],dt)) this.balls.splice(i,1)
      if (this.phase==='math') return
    }
    if(mode==='zone') this.updateZone(dt)
    for (const [id,{fighter:p,phase}] of this.players) {
      if (phase==='playing' && !p.ammo && p.delay<-.16) this.reload(id)
    }
  }
}

// In solo play the local student's phase also pauses the simulation for math.
export class Match extends MultiMatch {
  constructor(arena,settings) {
    super(arena,{...settings,bots:true},[{id:0,name:'Du'}])
    this.me=this.fighters[0]
  }
  get phase() { return this.players.get(0).phase }
  get quiz() { return this.players.get(0).quiz }
  get stats() { return this.players.get(0).stats }
  reload() { return super.reload(0) }
  answer(value) { return super.answer(0,value) }
  aim(dx,dy) {
    if (this.phase!=='playing') return
    this.me.yaw+=dx
    this.me.pitch=clamp(this.me.pitch+dy,-1.43,1.43)
  }
  controls(p,input,dt) {
    this.aim(input.turn*dt*2.1,input.tilt*dt*1.4)
    return input
  }
}
