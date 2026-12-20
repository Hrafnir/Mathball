import { webkit, chromium, devices } from 'playwright'
import { strict as assert } from 'node:assert'
import { createMathball } from '../server/main.mjs'

const local=process.argv[2]?null:createMathball()
if(local)await new Promise(resolve=>local.server.listen(0,'127.0.0.1',resolve))
const url=process.argv[2]??'http://127.0.0.1:'+local.server.address().port+'/mathball/'
const engine=process.env.ENGINE==='chromium'?chromium:webkit
const browser=await engine.launch(engine===chromium?{args:['--enable-unsafe-swiftshader']}:{})
const errors=[]
const context=await browser.newContext({...devices['iPad (gen 7) landscape'], deviceScaleFactor:engine===chromium ? 1 : 2})
const a=await context.newPage()
const b=await browser.newPage(devices['iPad Mini'])
for(const page of [a,b]){
  page.setDefaultTimeout(20000)
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,200))})
}
const shot=async (page,name)=>{
  if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/touch-'+name+'.jpg',quality:88,scale:'css'})
}
const button=k=>'[data-action="'+k+'"]'
const tap=k=>a.tap(button(k))
async function visible(page,k){
  const box=await page.locator(k).boundingBox()
  assert(box&&box.y>=0&&box.x>=0&&box.y+box.height<=page.viewportSize().height+1&&box.x+box.width<=page.viewportSize().width+1,k+' off screen')
}
async function submit(page,value){
  for(const key of String(value))await page.tap('.number-pad [data-key="'+key+'"]')
  assert.equal(await page.inputValue('#answer'),String(value))
  await page.tap('#answer-form .confirm')
}
try{
  await a.goto(url)
  await a.tap('#setup')
  await a.tap('[data-tab=math]')
  await a.tap('#math-all')
  await shot(a,'math')
  await a.tap('#math-clear')
  assert(await a.isDisabled('#commit'))
  await a.tap('[data-field=fractions]')
  await a.tap('#commit')
  await a.reload()
  assert.equal(await a.textContent('#math'),'Brøk')
  await a.tap('#multiplayer')
  await a.uncheck('#fill-bots')
  await a.tap('#create-room')
  const code=await a.textContent('#room-code')
  await b.goto(url+'#rom='+code)
  await b.tap('#join-room')
  await a.tap('#start-room')
  await Promise.all([a,b].map(async p=>{
    await p.waitForSelector('#game:not(.loading) #touch:not([hidden])')
    await p.waitForSelector('#start-count[hidden]',{state:'attached'})
    for(const k of ['aim','stick','crouch','fire','left','right','sprint','reload'])await visible(p,button(k))
  }))
  await shot(a,'play')
  await shot(b,'portrait')
  console.log('Both touch clients started with fraction-only settings')
  await tap('aim')
  await a.waitForSelector('.reticle.sighted')
  await tap('left')
  await tap('crouch')
  await a.waitForSelector('[data-action=crouch][aria-pressed=true]')
  await a.waitForSelector('[data-action=left][aria-pressed=true]')
  await a.waitForTimeout(350)
  await shot(a,'lean')
  await tap('right')
  await tap('right')
  await tap('aim')
  await tap('crouch')
  await tap('sprint')
  await a.waitForSelector('[data-action=sprint][aria-pressed=true]')
  await a.waitForSelector('.reticle:not(.sighted)')
  if(engine===chromium){
    const cdp=await context.newCDPSession(a)
    const pos=async name=>{
      const r=await a.locator(button(name)).boundingBox()
      return {x:r.x+r.width/2,y:r.y+r.height/2}
    }
    const stick=await pos('stick'),fire=await pos('fire')
    const points=[{...stick,id:1},{...fire,id:2}]
    const event=type=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points})
    await event('touchStart')
    points[0].y-=38
    points[1].x+=26
    await event('touchMove')
    await a.waitForFunction(()=>document.querySelector('#stick i').style.transform && document.querySelector('#bullets').textContent==='0')
    points.length=0
    await event('touchEnd')
    await a.waitForTimeout(550)
    assert(await a.isHidden('#dialog'))
    assert.equal(await a.locator('#stick i').evaluate(el=>el.style.transform),'')
    console.log('Simultaneous joystick, look and shooting, empty magazine and release OK')
  }else{
    await tap('fire')
    await a.waitForFunction(()=>document.querySelector('#bullets').textContent==='9')
  }
  await tap('reload')
  await a.waitForSelector('.number-pad')
  await visible(a,'#answer-form .confirm')
  const prompt=await a.textContent('.sum label')
  const [,n,d,total]=prompt.match(/^(\d+)\/(\d+) av (\d+) =$/)
  await submit(a,999)
  await a.waitForSelector('#feedback:not(:empty)')
  await shot(a,'quiz')
  await submit(a,Number(total)/Number(d)*Number(n))
  await a.waitForSelector('dialog[open]',{state:'hidden'})
  await a.waitForFunction(()=>document.querySelector('#bullets').textContent==='10')
  console.log('Touch keypad hint and successful reload OK')
  await a.tap('#pause')
  await a.tap('#leave')
  await a.tap('#exit')
  await b.tap('#again')
  await b.tap('#leave-room')
  await a.tap('#setup')
  await a.tap('[data-tab=math]')
  await a.tap('#math-clear')
  await a.tap('[data-field=algebra]')
  await a.tap('#commit')
  await a.tap('#start')
  await a.waitForSelector('#game:not(.loading) #touch:not([hidden])')
  await tap('reload')
  await a.waitForSelector('.number-pad')
  assert.match(await a.textContent('.sum label'),/x =$/)
  const clock=await a.textContent('#clock')
  await a.waitForFunction(t=>document.querySelector('#clock').textContent!==t,clock)
  await shot(a,'algebra')
  assert.deepEqual(errors,[])
  console.log('Solo reload with algebra keeps clock running')
}catch(e){
  for(const [page,n] of [[a,'a'],[b,'b']]){
    console.log(n,(await page.locator('body').innerText()).slice(-350))
    await shot(page,'error-'+n)
  }
  throw e
}finally{
  await browser.close()
  local?.close()
}
