export const EYE=1.55
export const eyeHeight=p=>p.crouch ? .93 : EYE
const offset=.46

// The simulated eye is also the muzzle and the centre of a leaning head.
export function eyePosition(p) {
  const side=(p.lean||0)*offset
  if(!side)return {x:p.x,y:eyeHeight(p),z:p.z}
  return {x:p.x+Math.cos(p.yaw)*side, y:eyeHeight(p), z:p.z-Math.sin(p.yaw)*side}
}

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

// Keep the camera, head and muzzle on the near side of any solid cover.
export function leanToward(p,target,dt,arena) {
  const current=p.lean||0
  const amount=current+Math.max(-dt*6,Math.min(dt*6,target-current))
  if(!amount)return 0
  const dx=Math.cos(p.yaw)*offset*amount, dz=-Math.sin(p.yaw)*offset*amount
  const start={x:p.x,y:eyeHeight(p),z:p.z}
  let limit=1
  for(const b of arena.blocks){
    const contact=intersect(start,dx,0,dz,b.x,b.h/2,b.z,b.w/2+.16,b.h/2+.1,b.d/2+.16,limit)
    if(contact)limit=contact.t
  }
  if(dx)limit=Math.min(limit,(arena.width/2-.16-Math.sign(dx)*p.x)/Math.abs(dx))
  if(dz)limit=Math.min(limit,(arena.depth/2-.16-Math.sign(dz)*p.z)/Math.abs(dz))
  return amount*Math.max(0,limit)
}

// Feet stay planted. Only the upper body and head move out of cover.
export function hitFighter(ball,dx,dy,dz,p,max){
  const height=p.crouch?1.14:1.88
  if(!p.lean)return intersect(ball,dx,dy,dz,p.x,height/2,p.z,.41,height/2,.41,max)
  const eye=eyePosition(p)
  const lower=height*.46, shoulder=height*.72
  const legs=intersect(ball,dx,dy,dz,p.x,lower/2,p.z,.37,lower/2,.37,max)
  const torso=intersect(ball,dx,dy,dz,(eye.x+p.x)/2,(lower+shoulder)/2,(eye.z+p.z)/2,
    .39,(shoulder-lower)/2,.39,legs?.t??max)
  const head=intersect(ball,dx,dy,dz,eye.x,(shoulder+height)/2,eye.z,.29,(height-shoulder)/2,.29,torso?.t??legs?.t??max)
  return head??torso??legs
}
