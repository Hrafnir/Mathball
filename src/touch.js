import './touch.css'

// Each finger owns one action until released. Dragging the fire button also
// steers the camera, so two thumbs can move, aim and shoot at the same time.
export function createTouchControls(game, {ready,look,fire,toggle,reload}) {
  const pad=game.querySelector('#touch')
  const stick=pad.querySelector('#stick')
  const knob=stick.querySelector('i')
  const actions=new Map()
  const button=name=>pad.querySelector('[data-action="'+name+'"]')
  const state={
    enabled:navigator.maxTouchPoints>0 || matchMedia('(pointer:coarse)').matches,
    x:0,y:0,lean:0,sprint:false,
    reset(){
      actions.clear()
      stopMoving()
      state.lean=0
      state.sprint=false
      button('fire').classList.remove('down')
    },
    update(input,active,empty){
      pad.hidden=!state.enabled||!active
      if(!state.enabled)return
      for(const [name,pressed] of [['aim',input.aim],['crouch',input.crouch],['left',input.lean<0],
        ['right',input.lean>0],['sprint',state.sprint]]){
        const el=button(name)
        if(el.getAttribute('aria-pressed')!==String(pressed))el.setAttribute('aria-pressed',String(pressed))
      }
      button('reload').classList.toggle('empty',empty)
    }
  }
  game.classList.toggle('touch',state.enabled)
  const stopMoving=()=>{
    state.x=state.y=0
    knob.style.transform=''
  }
  function moveStick(e,action) {
    const dx=e.clientX-action.cx,dy=e.clientY-action.cy
    const dist=Math.hypot(dx,dy)
    const radius=Math.min(action.r,dist)
    const scale=Math.max(0,radius/action.r-.1)/(.9*(dist||1))
    state.x=dx*scale
    state.y=-dy*scale
    const k=radius/(dist||1)
    knob.style.transform='translate('+dx*k+'px,'+dy*k+'px)'
  }
  game.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'||!ready())return
    if(!state.enabled){
      state.enabled=true
      game.classList.add('touch')
    }
    const el=e.target.closest('[data-action],#screen')
    if(!el)return
    e.preventDefault()
    const name=el.dataset.action||'look'
    if(Array.from(actions.values()).some(a=>a.name===name))return
    const action={name,x:e.clientX,y:e.clientY}
    el.setPointerCapture(e.pointerId)
    actions.set(e.pointerId,action)
    switch(name){
      case 'stick': {
        const box=stick.getBoundingClientRect()
        Object.assign(action,{cx:box.left+box.width/2,cy:box.top+box.height/2,r:box.width*.33})
        moveStick(e,action)
        break
      }
      case 'fire':
        fire(true)
        el.classList.add('down')
        break
      case 'aim': case 'crouch': toggle(name); break
      case 'reload':
        // Open the quiz after this touch ends so the same finger cannot press a digit.
        break
      case 'sprint':
        state.sprint=!state.sprint
        if(state.sprint)toggle('sprint')
        break
      case 'left': case 'right': {
        const side=name==='left'?-1:1
        state.lean=state.lean===side?0:side
        state.sprint=false
        break
      }
    }
  })
  game.addEventListener('pointermove',e=>{
    const action=actions.get(e.pointerId)
    if(!action||!ready())return
    e.preventDefault()
    if(action.name==='stick')moveStick(e,action)
    if(action.name==='look'||action.name==='fire'){
      look(e.clientX-action.x,e.clientY-action.y)
      action.x=e.clientX
      action.y=e.clientY
    }
  })
  function release(e){
    const action=actions.get(e.pointerId)
    if(!action)return
    actions.delete(e.pointerId)
    if(action.name==='stick')stopMoving()
    if(action.name==='reload'&&e.type==='pointerup'&&ready())reload()
    if(action.name==='fire'){
      fire(false)
      button('fire').classList.remove('down')
    }
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])game.addEventListener(event,release)
  game.addEventListener('contextmenu',e=>e.preventDefault())
  return state
}

// A dedicated pad keeps Safari's software keyboard from covering the quiz.
// An attached keyboard can still be used while the numeric field has focus.
export function addNumberPad(field){
  const form=field.form
  const keys=document.createElement('div')
  keys.className='number-pad'
  keys.innerHTML=[1,2,3,4,5,6,7,8,9,'Slett',0,'⌫'].map(k=>
    '<button type="button" data-key="'+k+'"'+(k==='⌫'?' aria-label="Slett siste siffer"':'')+'>'+k+'</button>').join('')
  field.readOnly=true
  field.inputMode='none'
  field.setAttribute('aria-label','Ditt svar. Bruk tallknappene.')
  const press=key=>{
    if(field.dataset.pending)return
    if(key==='Slett')field.value=''
    else if(key==='⌫')field.value=field.value.slice(0,-1)
    else if(field.value.length<3)field.value+=key
    field.focus({preventScroll:true})
  }
  keys.onclick=e=>{
    const key=e.target.dataset.key
    if(key)press(key)
  }
  field.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();form.requestSubmit();return}
    if(e.key==='Backspace'||/^[0-9]$/.test(e.key)){
      e.preventDefault()
      press(e.key==='Backspace'?'⌫':e.key)
    }
  }
  form.querySelector('.confirm').before(keys)
}
