import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const PI=Math.PI, half=PI/2
const paint=['#ff007e','#00e0ff','#ffe50a','#a3fc13']
const tint=(color,f)=>new T.Color(color).multiplyScalar(f)
const white=0xfff6df, steel=0x485466, ink=0x1e273c, yellow=0xffb522
function seeded(s) {
  return ()=>{ s=Math.imul(s,1664525)+1013904223|0; return (s>>>0)/4294967296 }
}

function canvasTex(size,draw) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  draw(canvas.getContext('2d'),size)
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}

function stain(c,x,y,s,fill,rnd) {
  c.save()
  c.translate(x,y); c.scale(s,s); c.rotate(rnd()*PI*2)
  c.fillStyle=fill
  c.beginPath()
  for (let i=0;i<55;i++) {
    const angle=i*2*PI/55
    const radius=.35+rnd()*.15+(i%4===0 ? rnd()*.4:0)
    c.lineTo(Math.cos(angle)*radius,Math.sin(angle)*radius)
  }
  c.closePath()
  c.fill()
  for (let i=0;i<35;i++) {
    const a=rnd()*PI*2, r=.28+rnd()*.63, b=.015+rnd()**2*.075
    c.beginPath()
    c.ellipse(Math.cos(a)*r,Math.sin(a)*r,b,b*.7,a,0,2*PI)
    c.fill()
  }
  c.restore()
}

export function splatTexture() {
  return canvasTex(256,(c,s)=>stain(c,s/2,s/2,s/2,'#fff',seeded(442)))
}

function ground(scene,arena,rnd) {
  const port=arena.id==='port', forest=arena.id==='pine'
  const w=arena.width,d=arena.depth
  const tex=canvasTex(2048,(c,s)=>{
    c.scale(s/w,s/d);c.translate(w/2,d/2)
    c.fillStyle=port?'#b5b2aa':forest?'#95a659':'#eec187'
    c.fillRect(-w/2,-d/2,w,d)
    for(let i=0;i<1400;i++) {
      const x=(rnd()-.5)*w,z=(rnd()-.5)*d
      c.fillStyle=rnd()>.5?'#ffffee0c':'#50363809'
      c.beginPath()
      c.ellipse(x,z,rnd()*1.9,rnd()*1.2,rnd(),0,2*PI); c.fill()
    }
    if (port) {
      c.strokeStyle='#4d4b5540'
      c.lineWidth=.024
      for (let x=-w/2;x<w/2;x+=6) for(let y=-d/2;y<d/2;y+=6) c.strokeRect(x,y,6,6)
      c.fillStyle='#ffcf40'
      for (const x of [-11,11]) {
        for(let z=-22;z<22;z+=2) c.fillRect(x,z,.13,1.3)
      }
      for (const sign of [-1,1]) {
        c.fillStyle='#fffeebd9'
        c.fillRect(-17,sign*14.2,34,.085)
        c.fillRect(-17,sign*14.5,34,.085)
        c.fillStyle='#ffc12c'
        for (let i=0;i<48;i++) {
          c.save(); c.translate(-16.7+i*.7,sign*19.3); c.rotate(.55); c.fillRect(0,0,.26,.68); c.restore()
        }
      }
      for(let i=0;i<6;i++) {
        c.strokeStyle='#26243426'; c.lineWidth=.21
        const x=rnd()*32-16,z=rnd()*40-20
        for(const r of [7,8.3]){ c.beginPath();c.arc(x,z,r,.45,2.1);c.stroke() }
      }
    } else if(forest) {
      for(let i=0;i<450;i++) {
        const z=(rnd()-.5)*d
        c.fillStyle='#c2a06a37'
        c.beginPath()
        c.ellipse(Math.sin(z*.3)*2+(rnd()-.5)*4,z,1+rnd()*1.5,rnd()*2,rnd(),0,PI*2)
        c.fill()
      }
    } else {
      for (let i=-3;i<=3;i++) for (let j=-12;j<=12;j++) {
        c.fillStyle=rnd()>.35?'#ffdfb699':'#d5915b77'
        c.fillRect(i*2-1,j*2-1,1.95,1.94)
      }
    }
    for (let i=0;i<78000;i++) {
      const size=.012+rnd()**4*.084
      c.fillStyle=rnd()>.5?'#fffee839':'#3c263526'
      c.fillRect((rnd()-.5)*w,(rnd()-.5)*d,size,size*.52)
    }
    for(let i=0;i<44;i++) stain(c,(rnd()-.5)*w,(rnd()-.5)*d,.16+rnd()*.84,paint[i%4],rnd)
    // Baked contact shadows under every piece of cover.
    for(const b of arena.blocks) {
      c.fillStyle='#1a142c0e'
      for(let i=0;i<17;i++) {
        const m=.01+.8*(i/17)**2
        c.beginPath()
        c.roundRect(b.x-b.w/2-m,b.z-b.d/2-m,b.w+2*m,b.d+2*m,m+.1)
        c.fill()
      }
    }
  })
  const plane=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshLambertMaterial({map:tex}))
  plane.rotation.x=-half; plane.receiveShadow=true; scene.add(plane)
}

function sky(scene,forest,desert) {
  const dome=new T.Mesh(new T.SphereGeometry(164,36,20), new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{
      zenith:{value:new T.Color(desert?0x0986b7:forest?0x347dda:0x197de3)},
      horizon:{value:new T.Color(desert?0xffdfb4:0xd9f4ff)}
    },
    vertexShader:`
      varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec3 dir;uniform vec3 zenith,horizon;
      void main(){
        vec3 p=normalize(dir);
        float a=max(0.,dot(normalize(vec3(-.56,.91,-.42)),p));
        vec3 col=mix(horizon,zenith,smoothstep(-.13,.72,p.y));
        col+=vec3(1.,.85,.53)*(.66*pow(a,12.)+1.5*pow(a,130.)+4.*smoothstep(.997,.998,a));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }))
  dome.renderOrder=-1
  scene.add(dome)
}

// Reuse primitive shapes and batch scenery by material for low draw counts.
function scenery(scene,arena,rnd) {
  const batches=new Map(), cube=new T.BoxGeometry().toNonIndexed()
  const shapes=new Map(), contact=new T.MeshLambertMaterial({vertexColors:true})
  const decal=new T.MeshLambertMaterial({map:splatTexture(),vertexColors:true,alphaTest:.35})
  const cloudMat=new T.MeshBasicMaterial({vertexColors:true,fog:false})
  const plane=new T.PlaneGeometry().toNonIndexed()
  const hill=new T.DodecahedronGeometry(1)
  const mat4=new T.Matrix4(), rot=new T.Quaternion(), v=new T.Vector3(), sc=new T.Vector3(), e=new T.Euler()
  function build(shape,x,y,z,w,h,d,col,rx=0,ry=0,rz=0,mat=contact) {
    const g=shape.clone(), color=new T.Color(col)
    mat4.compose(v.set(x,y,z),rot.setFromEuler(e.set(rx,ry,rz,'YXZ')),sc.set(w,h,d))
    g.applyMatrix4(mat4)
    const verts=g.attributes.position,colors=new Float32Array(verts.count*3)
    for(let i=0;i<verts.count;i++) {
      const shade=mat===contact ? .76+.24*Math.min(1,Math.max(0,verts.getY(i)*.65)) : 1
      colors[i*3]=color.r*shade;colors[i*3+1]=color.g*shade;colors[i*3+2]=color.b*shade
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    if (!batches.has(mat)) batches.set(mat,[])
    batches.get(mat).push(g)
  }
  const box=(...p)=>build(cube,...p)
  function cylinder(x,y,z,r,h,col,ratio=1,n=10,rx=0,rz=0) {
    const key=n+':'+ratio
    if(!shapes.has(key)) shapes.set(key,new T.CylinderGeometry(ratio,1,1,n,1).toNonIndexed())
    build(shapes.get(key),x,y,z,r,h,r,col,rx,0,rz)
  }
  function beam(a,b,r,color) {
    const vec=new T.Vector3(...b).sub(new T.Vector3(...a))
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),vec.clone().normalize())
    const angle=new T.Euler().setFromQuaternion(q,'YXZ')
    box((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,vec.length(),r,color,angle.x,angle.y,angle.z)
  }
  const port=arena.id==='port',forest=arena.id==='pine',desert=arena.id==='sun'
  const D=arena.depth/2,W=arena.width/2
  const signs=new T.MeshLambertMaterial({vertexColors:true,alphaTest:.42,map:canvasTex(512,(c,s)=>{
    c.fillStyle='#fff';c.textAlign='center'
    c.font='italic 900 252px sans-serif'; c.fillText('MB',243,320)
    c.fillRect(58,344,s-116,14)
    c.font='bold 45px sans-serif'; c.fillText('P A I N T B A L L',256,414)
  })})
  function paintWall(x,z,w,d,h,offset=.01) {
    for (let k=0;k<4;k++) {
      const side=k%2,sign=k<2?1:-1, span=side?d:w
      const n=Math.ceil(rnd()*span*.57)
      for(let j=0;j<n;j++){
        const pos=(rnd()-.5)*(span-1)
        const size=.2+rnd()*Math.min(1.28,h*.72)
        build(plane,x+(side?sign*(w/2+offset):pos),size/2+rnd()*(h-size),z+(side?pos:sign*(d/2+offset)),
          size,size,1,paint[Math.floor(rnd()*4)],0,k*half,rnd()*6,decal)
      }
    }
  }
  function cargo(x,z,w,d,h,variant,sign,base=0) {
    const across=w>d, len=Math.max(w,d), thick=Math.min(w,d)
    const color=[0xe74527,0x0875be,0x079b92,0xf2ac24][(variant+(sign<0?1:0))%4]
    const edge=tint(color,.78)
    function piece(a,b,c,l,v,t,col) {
      if(across) box(x+a,base+b,z+c,l,v,t,col)
      else box(x+c,base+b,z+a,t,v,l,col)
    }
    piece(0,h/2,0,len-.08,h-.08,thick-.12,tint(color,.83))
    for (let i=.22;i<len-.16;i+=.38) piece(i-len/2,h/2,0,.2,h-.21,thick,color)
    for(const side of [-1,1]) {
      for(const b of [.08,h-.08]) piece(0,b,0,len,.16,thick+.05,edge)
      for (const k of [-1,1]){
        piece(side*(len/2-.08),h/2,k*(thick/2-.07),.17,h,.17,edge)
        piece(side*(len/2-.04),h/2,k*thick*.22,.085,h-.38,thick*.426,color)
        for (const a of [.12,.34]){
          piece(side*(len/2+.036),h/2,k*thick*a,.068,h-.25,.052,steel)
          piece(side*(len/2+.071),1.03,k*thick*a,.054,.063,.34,white)
        }
        piece(side*(len/2+.04),2.52,k*(thick*.22),.04,.24,.35,k===1?white:yellow)
      }
      const along=-len*.22*side
      build(plane,x+(across?along:side*(thick/2+.011)),base+h*.54,z+(across?side*(thick/2+.011):along),
        2.35,2.35,1,white,0,across?(side===1?0:PI):side*half,0,signs)
      piece(-along,h*.75,side*(thick/2+.006),.92,.085,.025,white)
      piece(-along,h*.65,side*(thick/2+.007),.92,.28,.025,white)
      for(let i=-4;i<=4;i++)piece(-along+i*.093,h*.65,side*(thick/2+.03),.03+rnd()*.035,.22,.023,ink)
    }
    if(!base)paintWall(x,z,w,d,h,.018)
  }
  function pine(x,z,h) {
    cylinder(x,h*.29,z,h*.065,h*.58,0x65402d,.72,8)
    for(let i=0;i<4;i++) cylinder(x,h*(.5+.133*i),z,h*(.259-i*.039),h*.33,
      [0x104740,0x176551,0x28835c,0x53a557][i],.03,8)
  }
  function palm(x,z,h) {
    cylinder(x,h/2,z,.29,h,0x996043,.65,9)
    for(let i=0;i<10;i++) {
      const a=i*PI*.2,s=Math.sin(a),c=Math.cos(a),t=rnd()*1.4+.12
      const col=[0x398839,0x609e27,0x97bf2f][i%3]
      for (let j=0;j<4;j++) {
        const dist=j+.6
        build(hill,x+dist*s,h+t+(.5*j-.19*j*j)-.36,z+dist*c,[.36,.64,.54,.32][j],.17,.95,
          col,[ -.54,-.13,.39,.85][j],a)
      }
      cylinder(x+.3*s,h-.12,z+.3*c,.18,.45,0x955422,.78,7)
    }
  }
  function timber(x,z,w,d,h,side) {
    const across=w>d, len=Math.max(w,d),thick=Math.min(w,d)
    function wood(a,y,c,l,v,t,col) {
      if(across)box(x+a,y,z+c,l,v,t,col)
      else box(x+c,y,z+a,t,v,l,col)
    }
    for(let j=0;j<9;j++)wood(0,(j+.5)*h/9,0,len,h/9-.012,thick-.08,
      j===6?(side>0?0x159dda:0xff622e):tint(0xc7915d,.65+rnd()*.42))
    for (const k of [-1,1]) wood(k*(len/2-.18),h/2,0,.28,h+.1,thick,0x6c422c)
    wood(0,h,0,len+.12,.13,thick+.1,0x503733)
    paintWall(x,z,w-.06,d-.06,h,.005)
  }
  function wall(x,z,w,d,h) {
    const rows=Math.ceil(h/.67), nw=Math.ceil(w/1.82),nd=Math.ceil(d/1.82)
    for(let i=0;i<rows;i++) for(let j=0;j<nw;j++)for(let k=0;k<nd;k++)
      box(x-w/2+w*(j+.5)/nw,(i+.5)*h/rows,z-d/2+d*(k+.5)/nd,w/nw-.018,h/rows-.01,d/nd-.018,tint(0xe59a5f,.87+rnd()*.28))
    box(x,h-.2,z,w+.045,.16,d+.045,0x138f93)
    box(x,h-.06,z,w+.1,.13,d+.1,0xffd78d)
    paintWall(x,z,w,d,h-.31)
  }
  function pillar(x,z,w,d,h) {
    box(x,h/2,z,w-.26,h,d-.26,0xe19a60)
    for (const t of [.22,h-.25]) {
      box(x,t,z,w,.45,d,0xe99c5e)
      box(x,t,z,w+.05,.16,d+.05,0x007b90)
    }
    for(const y of [.59,h-.57,h-.85]) box(x,y,z,w-.09,.09,d-.09,0xffc95c)
    paintWall(x,z,w-.25,d-.25,h-1)
  }
  for (const {type,x,z,w,d,h,side,variant} of arena.blocks) {
    if(type==='cargo')cargo(x,z,w,d,h,variant,side)
    if(type==='pine')pine(x,z,h)
    if(type==='timber')timber(x,z,w,d,h,side)
    if(type==='logs') {
      for(let i=0;i<3;i++) {
        const y=h*(i===2?.7:.26),k=z+(i-1)*.61*(i===2?0:1)+.3*(i===2?0:1)
        cylinder(x,y,k,.314,w,0x7e4929,1,12,0,half)
        cylinder(x,y,k,.256,w+.02,0xeec792,1,12,0,half)
      }
    }
    if(type==='stone') build(hill,x,h*.39,z,w*.608,h*.62,d*.6,0x86837e,.18,rnd()*PI,.08)
    if(type==='wall')wall(x,z,w,d,h)
    if(type==='pillar')pillar(x,z,w,d,h)
    if(type==='case') {
      box(x,h/2,z,w-.08,h-.04,d-.08,0xb5784e)
      for(let i=0;i<7;i++)box(x,(i+.5)*h/7,z,w-.05,h/7-.01,d-.05,tint(0xdca66a,.76+rnd()*.27))
      for (const k of [-1,1]) {
        box(x,h/2+k*(h/2-.1),z,w,.19,d,0x855132)
        for (const r of [-1,1]) box(x+k*(w/2-.09),h/2,z+r*(d/2-.09),.19,h,.19,0x945f3e)
        box(x,h/2,z+k*(d/2-.015),.17,h*1.24,.06,0x935f38,0,0,-.785)
        box(x+k*(w/2-.015),h/2,z,.06,h*1.24,.17,0x935f38,.785)
        box(x,h/2,z+k*d*.3,w+.01,h+.015,.071,steel)
      }
      paintWall(x,z,w-.046,d-.046,h,.007)
    }
    if(type==='tires') {
      const n=Math.ceil(h/.36)
      for(let i=0;i<n;i++) {
        cylinder(x,(i+.5)*h/n,z,w*.495,h/n-.016,i===n-2?yellow:ink,1,18)
        cylinder(x,(i+.5)*h/n,z,w*.506,h/n*.62,i===n-2?0xffcf33:0x323848,1,18)
      }
      cylinder(x,h,z,w*.32,.025,0x151624,1,18)
    }
    if(type==='barrier') {
      box(x,h/2,z,w,h,d*.58,0xdad5c4)
      box(x,.23,z,w,.46,d,0x9d9a9a)
      box(x,h-.17,z,w,.29,d*.64,ink)
      for(let a=-w/2+.16;a<w/2-.1;a+=.44) box(x+a,h-.17,z,.21,.28,d*.66,yellow,0,0,-.52)
      paintWall(x,z,w,d*.58,h-.3)
    }
  }
  // Boundary walls and team-colored top rails.
  for(const side of [-1,1]) {
    const rail=side>0?0x087fff:0xf85427
    for(let k=0;k<2;k++) {
      const length=k?D:W
      function edge(a,y,b,w,h,d,c) {
        if(k)box(side*(W+b),y,a,d,h,w,c)
        else box(a,y,side*(D+b),w,h,d,c)
      }
      edge(0,.56,.11,length*2+.25,1.12,.22,forest?0x624538:desert?0xc48251:0x838e9d)
      edge(0,1.11,.1,length*2,.12,.25,k?ink:rail)
      for(let a=-length;a<=length;a+=4)edge(a,1.98,.15,.1,3.98,.12,steel)
      edge(0,3.95,.15,length*2,.07,.08,steel)
      edge(0,2.65,.15,length*2,.035,.035,steel)
      for(let a=-length+1;a<=length;a+=2) {
        if(desert || !k) {
          const angle=(k?half:0)+(side>0?PI:0)
          const flag=new T.ConeGeometry(.31,.54,3).toNonIndexed()
          build(flag,k?side*(W+.14):a,3.67,k?a:side*(D+.14),1,1,.1,k?yellow:rail,0,angle,PI)
        }
      }
    }
    for (const t of [-1,1]) {
      const x=t*(W+1.6),z=side*(D+1)
      cylinder(x,6.1,z,.145,12.2,steel,.70,8)
      box(x,12.25,z,2.65,1.4,.19,ink)
      for(let i=-2;i<=2;i++)for(const j of [-.31,.31])box(x+i*.51,12.25+j,z,.4,.44,.25,white)
    }
  }
  // Large silhouettes outside the playable area break up the horizon.
  box(0,-.71,0,174,1,174,forest?0x7f9044:desert?0xe9b46a:0x0e92b1)
  for(let i=0;i<30;i++){
    const a=i*PI/15,x=66*Math.sin(a),z=66*Math.cos(a)
    const h=forest?17+rnd()*22:desert?9+rnd()*20:3+rnd()*9
    if(desert) {
      cylinder(x,h/2-2,z,7+rnd()*9,h,0xc6754c,.62,7)
      cylinder(x,h-2,z,7,h*.08,0xe8955e,.78,7)
    } else {
      cylinder(x,h/2-1.5,z,18,h,forest?0x647297:0x5a7a8b,.02,7)
      if(forest) cylinder(x,h*.85-1.26,z,5.65,h*.31,0xe7edfa,.04,7)
    }
  }
  if (port) {
    for(const sign of [-1,1]){
      for(let i=0;i<7;i++) {
        const x=(i-3)*7
        for(let j=0;j<=Math.floor(2*rnd());j++)
          cargo(x,sign*(D+6),6.96,3,2.65,(i+j+2)%3,sign,j*2.66)
      }
      for(const t of [-1,1])palm(t*13,sign*(D+1.8),8+rnd()*3)
      for(const t of [-1,0,1])palm(sign*(W+2.1),t*15+2,7+rnd()*4)
      const x=sign*18,z=-sign*(D+9)
      // Bright yellow dock crane with truss cross-braces, cables, cab and hook.
      for (const s of [-1,1]){
        for (const t of [-1,1]) beam([x+5*s,0,z+1.7*t],[x+2*s,13,z+1.7*t],.75,yellow)
        box(x,13,z+s*1.7,9,1.3,.8,yellow)
        beam([x,13,z+s*1.7],[x+3*sign,22,z],.42,yellow)
      }
      box(x,14,z,8,.7,5,steel)
      box(x-sign*4,14,z,3.1,2.9,2.4,yellow)
      box(x-sign*4,14.37,z,3.2,1.27,2.47,0x274664)
      for (const h of [15,16.5]) box(x-sign*5,h,z,35,.42,1.6,yellow)
      for(let j=-22;j<12;j+=2) beam([x+j*sign,15,z],[x+(j+2)*sign,16.5,z],.22,yellow)
      for(const k of [-20,-12,12]) beam([x+3*sign,22,z],[x+k*sign,16.5,z],.102,steel)
      for (const t of [-1,1]) box(x-sign*16+t*.6,12.5,z,.055,5,.055,ink)
      box(x-sign*16,10,z,1.74,.64,1,yellow)
      for(let i=0;i<8;i++) {
        let dx=sign*(32+rnd()*14), dz=(i-4)*7, h=4+rnd()*9
        box(dx,h/2,dz,9,h,6.8,0x788594)
        box(dx,h-.7,dz,9.1,1,6.9,0x455571)
        box(dx,h,dz,9.4,.35,7.1,white)
      }
    }
  } else if (forest) {
    for(let i=0;i<125;i++){
      const a=i*PI*.097, r=1.08+rnd()*.9
      const s=Math.sin(a),c=Math.cos(a), t=Math.max(Math.abs(s),Math.abs(c))
      pine(r*s*W/t,r*c*D/t,6+rnd()*10)
    }
    for(const k of [-1,1]) {
      const x=k*11,z=-k*(D+3.7)
      for (const i of [-1,1])for(const j of [-1,1]){
        box(x+i*1.8,4.9,z+j*1.8,.24,9.8,.24,0x623d2a)
        beam([x+i*1.8,0,z+j*1.8],[x-i*1.8,6,z+j*1.8],.19,0x835132)
      }
      box(x,6,z,5.5,.45,5.5,0x573628)
      box(x,6.9,z,4.7,1.6,4.7,0xae713f)
      cylinder(x,10,z,4.7,1.8,0x9a3f28,.07,4)
    }
    for (let i=0;i<380;i++) {
      const x=(rnd()-.5)*2*W,z=(rnd()-.5)*2*D
      if(Math.abs(x)<3) continue
      for(let j=0;j<3;j++) cylinder(x+j*.13,.08,z,.082,.23+rnd()*.23,0x608336,0,4,0,(j-1)*.35)
    }
  } else {
    for (const sign of [-1,1]){
      const x=sign*6,z=sign*(D+15)
      for (let i=0;i<12;i++) box(x,i*1.02,z,26-i*1.62,1.06,26-i*1.62,i===10?0x187886:0xdc874b)
      for(const p of [-1,1]) {
        palm(p*12,sign*(D+2.6),7.7+p*.96)
        palm(sign*(W+2.6),p*8,9+p*1.4)
        for(let j=0;j<4;j++) pillar(sign*(W+5),p*(j*5+2.5),2.85,2.85,9)
        box(sign*(W+5),9,0,3.5,1.18,38,0xb86238)
        box(sign*(W+5),9.78,0,3.7,.38,39,0x238891)
      }
      box(0,3.94,sign*5,7.13,.55,2,0xc77543)
      box(0,4.28,sign*5,7.39,.16,2.18,0x0c8892)
      box(0,4.46,sign*5,7.57,.2,2.26,0xf4a564)
      cylinder(0,4.26,sign*5,1,2.42,0xffb816,1,12,half)
      cylinder(0,4.26,sign*5,.66,2.5,0x067b8a,1,12,half)
      cylinder(0,4.26,sign*5,.37,2.62,0xffdc52,1,12,half)
    }
  }
  for(let i=0;i<28;i++) {
    const a=i*PI/14,h=12+rnd()*42
    for (let j=0;j<6;j++) build(hill,95*Math.sin(a)+rnd()*15,h+rnd()*6,95*Math.cos(a)+rnd()*8,
      5+rnd()*14,2+rnd()*6,5+rnd()*12,0xffffff,.05,0,0,cloudMat)
  }
  for (const [mat,group] of batches) {
    const combined=mergeGeometries(group)
    const mesh=new T.Mesh(combined,mat)
    mesh.castShadow=mat===contact
    mesh.receiveShadow=mat!==cloudMat
    scene.add(mesh)
  }
}

export function createWorld(arena) {
  const scene=new T.Scene()
  const forest=arena.id==='pine',desert=arena.id==='sun'
  const rnd=seeded(3722)
  scene.background=new T.Color(0xbee6ff)
  scene.fog=new T.FogExp2(desert?0xffdbbc:0xc4e4ff,forest?.0185:.0155)
  const ambient=new T.HemisphereLight(0xfffcf3,0xd2d9ff,1.82)
  const sun=new T.DirectionalLight(0xfff3da,2.22)
  sun.position.set(-24,39,-18)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-34,right:34,top:34,bottom:-34,near:1,far:95})
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.normalBias=.035
  sun.shadow.bias=-.00015
  sun.shadow.radius=2
  sun.shadow.autoUpdate=false
  sun.shadow.needsUpdate=true
  scene.add(ambient,sun)
  sky(scene,forest,desert)
  ground(scene,arena,rnd)
  scenery(scene,arena,rnd)
  return scene
}
