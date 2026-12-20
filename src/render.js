import * as T from 'three'
import { createWorld, splatTexture } from './world.js'
import { createPlayerModel } from './playerModel.js'
import { createMarker } from './marker.js'
import { EYE, eyePosition, intersect } from './match.js'

const colors={blue:0x05cfff,orange:0xff5421}
const nameHeight=21
const hipFov=70, sightFov=60
const hipTangent=Math.tan(T.MathUtils.degToRad(hipFov/2))
const up=new T.Vector3(0,0,1)
const normal=new T.Vector3()
const headPoint=new T.Vector3()
const muzzle=new T.Vector3()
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

// A slot can change hands or revert to a bot. Only rebuild its texture on a name change.
function setName(model,name,team) {
  const old=model.label
  if (old) {
    old.removeFromParent()
    old.material.map.dispose()
    old.material.dispose()
    model.label=undefined
  }
  if (!name) return
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d')
  const font='700 36px Barlow, sans-serif'
  ctx.font=font
  canvas.width=Math.min(440,Math.ceil(ctx.measureText(name).width)+48)
  canvas.height=56
  ctx.fillStyle='rgba(7,15,44,.88)'
  ctx.beginPath()
  ctx.roundRect(0,0,canvas.width,56,12)
  ctx.fill()
  ctx.fillStyle=team==='blue'?'#05cfff':'#ff5421'
  ctx.fillRect(9,12,7,32)
  ctx.fillStyle='white'
  ctx.font=font
  ctx.textBaseline='middle'
  ctx.fillText(name,28,29,canvas.width-44)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const label=model.label=new T.Sprite(new T.SpriteMaterial({
    map,sizeAttenuation:false,depthWrite:false,fog:false
  }))
  label.name=name
  label.userData.width=nameHeight*canvas.width/canvas.height
  label.userData.screen=new T.Vector3()
  label.center.set(.5,0)
  model.group.add(label)
}

// Place the lowest names first and move overlapping names up by one line.
function stackNames(labels,camera) {
  if (!labels.length) return
  camera.updateMatrixWorld()
  const pixel=2/(camera.projectionMatrix.elements[5]*innerHeight)
  for (const label of labels) {
    const {screen,width}=label.userData
    label.scale.set(width*pixel,nameHeight*pixel,1)
    screen.copy(label.position).applyQuaternion(label.parent.quaternion).add(label.parent.position).project(camera)
    screen.x*=innerWidth/2
    screen.y*=innerHeight/2
  }
  labels.sort((a,b)=>a.userData.screen.y-b.userData.screen.y)
  for (let i=0;i<labels.length;i++) {
    const {screen,width}=labels[i].userData, y=screen.y
    for (let j=0;j<i;j++) {
      const earlier=labels[j].userData
      if (earlier.screen.z>1 || earlier.screen.z< -1) continue
      if (Math.abs(screen.x-earlier.screen.x)<(width+earlier.width)/2+2)
        screen.y=Math.max(screen.y,earlier.screen.y+nameHeight+2)
    }
    labels[i].center.y=(y-screen.y)/nameHeight
  }
}

// A label can peek over a wall even when the player's helmet is fully hidden.
function headVisible(eye,head,blocks) {
  const dx=head.x-eye.x, dy=head.y-eye.y, dz=head.z-eye.z
  for (const b of blocks) {
    if (intersect(eye,dx,dy,dz,b.x,b.h/2,b.z,b.w/2,b.h/2,b.d/2,1)) return false
  }
  return true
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
    this.labels=[]
    this.models=Array.from({length:8},(_,id)=>{
      const team=id<4?'blue':'orange'
      const model=createPlayerModel(team,id+1)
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
    this.labels.length=0
    for (const model of this.models) {
      model.player=null
      model.group.visible=model.tag.visible=model.shadow.visible=false
      setName(model)
    }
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
    this.eyeLevel=null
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
    const lean=me.lean||0
    const sprint=input.sprint && !me.crouch && !lean
    // One transition controls the model, field of view, reticle and mouse.
    const aiming=me.alive && input.aim && me.reload<=0
    this.raise=T.MathUtils.clamp(this.raise+dt*(aiming?1/.19:-1/.15),0,1)
    const aim=this.aim=T.MathUtils.smoothstep(this.raise,0,1)
    const hip=1-aim
    const fov=T.MathUtils.lerp(hipFov,sightFov,aim)
    this.lookScale=Math.tan(T.MathUtils.degToRad(fov/2))/hipTangent
    camera.fov=fov+(sprint && !input.aim?me.speed*4*hip:0)
    camera.updateProjectionMatrix()
    if (me.alive) {
      const eye=eyePosition(me)
      // Follow the collision-limited lean exactly. Ease the vertical step, but align
      // a sighted shot with the simulated eye even during a change of stance.
      this.eyeLevel=this.eyeLevel===null || (aiming && input.fire)
        ? eye.y : T.MathUtils.damp(this.eyeLevel,eye.y,23,dt)
      camera.position.set(eye.x,this.eyeLevel+hip*.026*me.speed*Math.sin(time*13),eye.z)
      camera.rotation.set(me.pitch+hip*.008*me.recoil,me.yaw,-lean*Math.PI/20,'YXZ')
    } else {
      this.eyeLevel=null
      camera.position.set(me.x,Math.min(8,EYE+3+(4-me.respawn)*.55),me.z)
      camera.lookAt(0,0,0)
    }
    // Snapshots may contain a sparse roster in any order, including our own slot.
    for (const model of this.models) model.player=null
    for (const p of fighters) if (p.id!==me.id) this.models[p.id].player=p
    this.labels.length=0
    for (const model of this.models) {
      const p=model.player
      const name=p?.human===true && p.name ? p.name : undefined
      if (name!==model.label?.name) setName(model,name,p?.team)
      const step=model.group.visible?dt:0
      model.group.visible=model.shadow.visible=!!p?.alive
      model.tag.visible=!!p?.alive && (p.team===me.team || p.shield>0)
      if (!p?.alive) continue
      model.group.position.set(p.x,0,p.z)
      model.group.rotation.y=p.yaw
      model.shadow.position.set(p.x,.017,p.z)
      const head=model.update(step,{time,speed:p.speed,shooting:p.recoil,pitch:p.pitch,crouch:p.crouch,lean:p.lean})
      const label=model.label
      if (!label && !model.tag.visible) continue
      headPoint.copy(head).applyQuaternion(model.group.quaternion).add(model.group.position)
      const visible=headVisible(camera.position,headPoint,this.arena.blocks)
      if (!visible) model.tag.visible=false
      if (model.tag.visible) {
        model.tag.position.copy(headPoint)
        model.tag.position.y+=.49+.04*Math.sin(time*4)
        model.tag.quaternion.copy(camera.quaternion)
      }
      if (label) {
        label.visible=visible
        if (visible) this.labels.push(label)
        label.position.copy(head)
        label.position.y+=model.tag.visible ? .66 : .34
      }
    }
    stackNames(this.labels,camera)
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
        if (b.owner.id===me.id && !b.aimed) {
          const amount=Math.max(0,1-b.age*6)
          muzzle.set(.21,-.19,0).applyQuaternion(camera.quaternion)
          m.position.addScaledVector(muzzle,amount)
        }
        m.quaternion.setFromUnitVectors(up,normal.set(b.dir.x,b.dir.y,b.dir.z))
        m.scale.set(.84,.84,2.6)
        // Don't fill the lens with the player's own paintball on launch.
        if (b.owner.id===me.id && b.aimed) m.scale.multiplyScalar(T.MathUtils.smoothstep(b.age,.03,.14))
      }
      while(idx<list.length)list[idx++].visible=false
    }
    if (this.zone.group.visible) this.zone.update(time,match.zoneOwner)
    const r=this.renderer
    r.clear()
    r.render(this.scene,camera)
    if (me.alive) {
      this.marker.update(dt,{time,speed:me.speed,sprint,aim,recoil:me.recoil,reload:me.reload/.45,aspect:camera.aspect})
      r.clearDepth()
      r.render(this.marker.scene,this.marker.camera)
    }
  }
}
