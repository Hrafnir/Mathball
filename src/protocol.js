// Shared wire format. Positions are in metres, angles in radians.
export const PROTOCOL=2
export const RECONNECT_MS=35000
export const STEP=1/60
export const TICKS_PER_UPDATE=3

export function encodeFighter(p) {
  return [p.id,Math.round(p.x*1000),Math.round(p.z*1000),Math.round(p.yaw*10000),Math.round(p.pitch*10000),
    +p.alive,Math.round(p.speed*100),Math.round(p.shield*100),Math.round(p.recoil*100),
    Math.round(p.reload*100),Math.ceil(p.respawn*100),p.ammo,p.kills,+!!p.crouch,Math.round((p.lean||0)*1000)]
}

export function decodeFighter([id,x,z,yaw,pitch,alive,speed,shield,recoil,reload,respawn,ammo,kills,crouch,lean]) {
  return {id,x:x/1000,z:z/1000,yaw:yaw/10000,pitch:pitch/10000,alive:!!alive,
    speed:speed/100,shield:shield/100,recoil:recoil/100,reload:reload/100,respawn:respawn/100,ammo,kills,crouch:!!crouch,lean:lean/1000}
}

export function encodeBall(b) {
  return [b.id,b.owner.id,Math.round(b.x*100),Math.round(b.y*100),Math.round(b.z*100),
    Math.round(b.dir.x*1000),Math.round(b.dir.y*1000),Math.round(b.dir.z*1000),Math.round(b.age*1000),+!!b.aimed]
}

export function decodeBall([id,owner,x,y,z,dx,dy,dz,age,aimed],players) {
  return {id,owner:players.get(owner),x:x/100,y:y/100,z:z/100,
    dir:{x:dx/1000,y:dy/1000,z:dz/1000},age:age/1000,aimed:!!aimed}
}

export function encodeEvent(e) {
  if (e.type==='splash') return ['s',encodeBall(e.b),e.surface]
  if (e.type==='hit') return ['h',e.p.id,e.by.id]
  return ['f',e.p.id]
}

export function decodeEvent([type,a,b],players) {
  if(type==='s')return {type:'splash',b:decodeBall(a,players),surface:b}
  if(type==='h')return {type:'hit',p:players.get(a),by:players.get(b)}
  return {type:'shot',p:players.get(a)}
}
