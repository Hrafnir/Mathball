import test from 'node:test'
import assert from 'node:assert/strict'
import { arenas } from '../src/arenas.js'
import { Match, MultiMatch, movePlayer, eyePosition } from '../src/match.js'
import { encodeFighter, decodeFighter } from '../src/protocol.js'
import { createAI } from '../src/bots.js'

const arena={...arenas[0],blocks:[]}
const settings={mode:'time',minutes:1,tables:[7],bots:false}
const duel=()=>new MultiMatch(arena,settings,[{id:0,name:'A'},{id:4,name:'B'}])
const dt=1/60
function tick(m,n,input=new Map()){
  for(let i=0;i<n;i++)m.step(dt,input)
}

test('Crouching lowers the eye and shot, slows movement, and ducks under high shots',()=>{
  const m=duel(),[a,b]=m.fighters
  Object.assign(a,{x:0,z:3,shield:0})
  Object.assign(b,{x:0,z:-3,shield:0})
  tick(m,1,new Map([[0,{crouch:true}],[4,{fire:true}]]))
  tick(m,10)
  assert.ok(a.alive)
  assert.equal(eyePosition(a).y,.93)
  tick(m,1,new Map([[0,{crouch:true,fire:true,sprint:true,y:1}]]))
  assert.equal(m.balls.at(-1).y,.93)
  assert.ok(Math.abs(3-a.z-2.45*dt)<1e-6)
  tick(m,8)
  assert.equal(b.alive,false)
  const snapshot=decodeFighter(encodeFighter(a))
  assert.ok(snapshot.crouch)
})

test('Leaning moves the muzzle and exposed head, while solid cover limits it',()=>{
  for(const side of [-1,1]){
    const m=duel(),[a,b]=m.fighters
    Object.assign(a,{x:0,z:3,shield:0})
    Object.assign(b,{x:side*.46,z:-3,shield:0})
    const pose=new Map([[0,{lean:side}]])
    tick(m,12,pose)
    assert.equal(a.x,0)
    assert.equal(eyePosition(a).x,side*.46)
    assert.equal(decodeFighter(encodeFighter(a)).lean,side)
    m.fire(a)
    assert.equal(m.balls[0].x,side*.46)
    m.fire(b)
    tick(m,8,pose)
    assert.ok(!a.alive && !b.alive)
    const wall={x:side*.9,z:3,w:1,h:2,d:2}
    const fighter={x:0,z:3,yaw:0,lean:0}
    for(let i=0;i<12;i++)movePlayer(fighter,{lean:side},dt,{...arena,blocks:[wall]})
    assert.ok(Math.abs(eyePosition(fighter).x)<=.241)
    for(let i=0;i<12;i++)movePlayer(fighter,{},dt,arena)
    assert.equal(fighter.lean,0)
  }
})

test('A solo reload stays live and a bot can interrupt it with a hit',()=>{
  const m=new Match(arena,settings)
  const shooter=m.fighters[4]
  Object.assign(shooter,{x:m.me.x,z:m.me.z-3})
  m.ai=p=>({vx:0,vz:0,yaw:Math.PI,shoot:p===shooter})
  m.reload()
  const previous=m.quiz.id
  tick(m,12,{})
  assert.ok(m.time>0)
  assert.notEqual(m.quiz.id,previous)
  assert.equal(m.quiz.reason,'hit')
  assert.equal(m.quiz.need,5)
  assert.equal(m.score.orange,1)
  assert.equal(m.me.alive,false)
  const time=m.time
  tick(m,60,{})
  assert.equal(m.time,time)
})

test('Crouching before reload keeps you behind low cover, and a solo round can end during reload',()=>{
  const m=new Match(arena,settings)
  const bot=m.fighters[4]
  Object.assign(m.me,{x:0,z:4})
  Object.assign(bot,{x:0,z:-4})
  m.ai=p=>({vx:0,vz:0,yaw:Math.PI,shoot:p===bot})
  m.reload(true)
  tick(m,30,{})
  assert.equal(m.quiz.reason,'reload')
  assert.ok(m.me.alive && m.me.crouch)
  m.time=59.99
  tick(m,1,{})
  assert.equal(m.phase,'ended')
  assert.equal(m.quiz,null)
})

test('Bots aim down at crouching players only if the line of sight clears cover',()=>{
  const wall={x:0,z:3,w:4,d:1,h:1.2}
  const ai=createAI({...arena,blocks:[wall]},()=>.5)
  const [target,bot]=duel().fighters
  Object.assign(target,{x:0,z:4,shield:0,crouch:true})
  Object.assign(bot,{x:0,z:-4})
  const observe=()=>ai(bot,[target,bot],dt,.1,'time','normal')
  assert.equal(observe().targetId,undefined)
  target.crouch=false
  assert.equal(observe().targetId,target.id)
  target.crouch=true
  wall.h=.5
  assert.equal(observe().targetId,target.id)
  assert.ok(observe().pitch<0)
})
