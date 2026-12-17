import * as T from 'three'
import { createWorld, splatTexture } from './world.js'
import { createPlayerModel } from './playerModel.js'
import { createMarker } from './marker.js'
import { EYE } from './match.js'

const colors={blue:0x05cfff,orange:0xff5421}
const hipFov=70, sightFov=60
const hipTangent=Math.tan(T.MathUtils.degToRad(hipFov/2))
const up=new T.Vector3(0,0,1)
const normal=new T.Vector3()
function release(scene) {
  scene.traverse(o=>{
    o.geometry?.dispose()
    o.material?.map?.dispose()
    o.material?.dispose()
    o.shadow?.dispose()
  })
}

function pool(geometry,material,count,parent,initialise) {
  return Array.from({length:count},()=>{
    const m=new T.Mesh(geometry,material)
    m.visible=false
    initialise?.(m)
    parent.add(m)
    return m
  })
}
function facingSymbol(color) {
  const group=new T.Group()
  for(const s of [-1,1]) {
    const arm=new T.Mesh(new T.BoxGeometry(.19,.056,.03),new T.MeshBasicMaterial({color}))
    arm.position.x=.073*s; arm.rotation.z=s*.63
    group.add(arm)
  }
  return group
}
function zoneDisplay(zone) {
  const group=new T.Group()
  group.position.set(zone.x,0,zone.z)
  const m=new T.MeshBasicMaterial({color:0xffef14,transparent:true,opacity:.93,side:T.DoubleSide})
  const disk=new T.Mesh(new T.RingGeometry(zone.r-.17,zone.r,96),m)
  disk.rotation.x=-Math.PI/2; disk.position.y=.014
  const wall=new T.Mesh(new T.CylinderGeometry(zone.r,zone.r,.65,96,1,true),m.clone())
  wall.material.opacity=.17; wall.material.depthWrite=false; wall.position.y=.325
  const icon=new T.Mesh(new T.OctahedronGeometry(.45),new T.MeshBasicMaterial({color:0xffef14}))
  icon.position.y=3.4
  group.add(disk,wall,icon)
  return {group,update(time,owner){
    const color=colors[owner]??(owner==='contested'?0xff087f:0xffef14)
    m.color.setHex(color);wall.material.color.copy(m.color);icon.material.color.copy(m.color)
    icon.rotation.y=time*1.66
    icon.position.y=3.4+.12*Math.sin(time*2)
  }}
}

export class View {
  constructor(canvas) {
    const r=this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
    r.autoClear=false
    r.shadowMap.enabled=true
    r.shadowMap.type=T.PCFShadowMap
    this.camera=new T.PerspectiveCamera(hipFov,1,.045,180)
    this.marker=createMarker()
    this.actors=new T.Group()
    this.models=Array.from({length:7},(_,i)=>{
      const team=i<3?'blue':'orange'
      const model=createPlayerModel(team,i+2)
      model.group.traverse(o=>{o.castShadow=false})
      model.tag=facingSymbol(colors[team])
      model.shadow=new T.Mesh(new T.CircleGeometry(.49,14),new T.MeshBasicMaterial({
        color:0x0b1021,transparent:true,opacity:.36,depthWrite:false
      }))
      model.shadow.rotation.x=-Math.PI/2
      this.actors.add(model.group,model.tag,model.shadow)
      return model
    })
    const sphere=new T.SphereGeometry(.082,7,5)
    this.spheres={}
    this.dots={}
    this.marks={}
    this.indices={blue:0,orange:0}
    this.spots={blue:0,orange:0}
    const texture=splatTexture()
    for(const [team,color] of Object.entries(colors)){
      const plastic=new T.MeshBasicMaterial({color})
      this.spheres[team]=pool(sphere,plastic,24,this.actors)
      this.dots[team]=pool(new T.IcosahedronGeometry(1,0),plastic,104,this.actors,m=>{m.velocity=new T.Vector3()})
      const mat=new T.MeshBasicMaterial({color,map:texture,alphaTest:.18,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
      this.marks[team]=pool(new T.PlaneGeometry(1,1),mat,72,this.actors)
    }
    this.scene=null
  }
  setMatch(match,quality) {
    this.actors.removeFromParent()
    if (this.scene && this.arena!==match.arena) {
      release(this.scene)
      this.scene=null
    }
    if(!this.scene) {
      this.arena=match.arena
      this.scene=createWorld(this.arena)
      this.zone=zoneDisplay(this.arena.zone)
      this.scene.add(this.zone.group)
    }
    this.zone.group.visible=match.settings.mode==='zone'
    for(const pool of [this.dots,this.spheres,this.marks]) for(const list of Object.values(pool))
      for(const m of list)m.visible=false
    this.scene.add(this.actors)
    this.resetAim()
    this.resize(quality)
  }
  resetAim(){
    this.raise=0
    this.aim=0
    this.lookScale=1
  }
  resize(quality) {
    const cap=quality==='low' ? .8:quality==='high'?1.8:1.25
    const pixels=quality==='high'?3600000:quality==='low'?850000:1850000
    const ratio=Math.min(devicePixelRatio,cap,Math.sqrt(pixels/(innerWidth*innerHeight)))
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(innerWidth,innerHeight,false)
    this.camera.aspect=innerWidth/innerHeight
    this.camera.updateProjectionMatrix()
  }
  splatter({b,surface}) {
    const {team}=b.owner
    if (surface) {
      const list=this.marks[team]
      const m=list[this.indices[team]++%list.length]
      normal.set(surface.nx,surface.ny,surface.nz)
      m.position.set(b.x,b.y,b.z).addScaledVector(normal,surface.ny?.008:.035)
      m.quaternion.setFromUnitVectors(up,normal)
      m.rotateZ(Math.random()*6)
      m.scale.setScalar(.48+Math.random()*.43)
      m.visible=true
    }
    for(let i=0;i<(surface?8:19);i++){
      const list=this.dots[team]
      const m=list[this.spots[team]++%list.length]
      m.position.set(b.x,b.y,b.z)
      m.velocity.set(Math.random()*6-3,Math.random()*5,Math.random()*6-3)
      if (surface) m.velocity.addScaledVector(normal,1.55)
      m.size=.018+Math.random()*.052
      m.life=.22+Math.random()*.3
      m.visible=true
    }
  }
  draw(match,dt,input) {
    const {me,time,balls,fighters}=match
    const camera=this.camera
    // One transition controls the model, field of view, reticle and mouse.
    const aiming=me.alive && input.aim && me.reload<=0
    this.raise=T.MathUtils.clamp(this.raise+dt*(aiming?1/.19:-1/.15),0,1)
    const aim=this.aim=T.MathUtils.smoothstep(this.raise,0,1)
    const hip=1-aim
    const fov=T.MathUtils.lerp(hipFov,sightFov,aim)
    this.lookScale=Math.tan(T.MathUtils.degToRad(fov/2))/hipTangent
    camera.fov=fov+(input.sprint && !input.aim?me.speed*4*hip:0)
    camera.updateProjectionMatrix()
    camera.position.set(me.x,EYE+hip*.026*me.speed*Math.sin(time*13),me.z)
    camera.rotation.set(me.pitch+hip*.008*me.recoil,me.yaw,0,'YXZ')
    if (!me.alive) {
      camera.position.set(me.x,Math.min(8,EYE+3+(4-me.respawn)*.55),me.z)
      camera.lookAt(0,0,0)
    }
    for (let i=1;i<fighters.length;i++) {
      const p=fighters[i], model=this.models[i-1]
      model.group.visible=model.shadow.visible=p.alive
      model.tag.visible=p.alive && (p.team==='blue' || p.shield>0)
      if (!p.alive) continue
      model.group.position.set(p.x,0,p.z)
      model.group.rotation.y=p.yaw
      model.tag.position.set(p.x,2.17+.04*Math.sin(time*4),p.z)
      model.tag.quaternion.copy(camera.quaternion)
      model.shadow.position.set(p.x,.017,p.z)
      model.update(dt,{time,speed:p.speed,shooting:p.recoil,pitch:p.pitch})
    }
    for (const team of ['blue','orange']) {
      for (const m of this.dots[team]) if (m.visible) {
        m.life-=dt
        m.visible=m.life>0 && m.position.y>0
        m.velocity.y-=13*dt
        m.position.addScaledVector(m.velocity,dt)
        m.scale.setScalar(m.size*Math.min(1,m.life*6))
      }
      let idx=0
      const list=this.spheres[team]
      for (const b of balls) if (b.owner.team===team && idx<list.length) {
        const m=list[idx++]
        m.visible=true
        m.position.set(b.x,b.y,b.z)
        if (b.owner===me && !b.aimed) {
          const amount=Math.max(0,1-b.age*6)
          m.position.x+=.21*Math.cos(me.yaw)*amount
          m.position.y-=.19*amount
          m.position.z-=.21*Math.sin(me.yaw)*amount
        }
        m.quaternion.setFromUnitVectors(up,normal.set(b.dir.x,b.dir.y,b.dir.z))
        m.scale.set(.84,.84,2.6)
        // Don't fill the lens with the player's own paintball on launch.
        if (b.aimed) m.scale.multiplyScalar(T.MathUtils.smoothstep(b.age,.03,.14))
      }
      while(idx<list.length)list[idx++].visible=false
    }
    if (this.zone.group.visible) this.zone.update(time,match.zoneOwner)
    const r=this.renderer
    r.clear()
    r.render(this.scene,camera)
    if (me.alive) {
      this.marker.update(dt,{time,speed:me.speed,sprint:input.sprint,aim,recoil:me.recoil,reload:me.reload/.45,aspect:camera.aspect})
      r.clearDepth()
      r.render(this.marker.scene,this.marker.camera)
    }
  }
}
