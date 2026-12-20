import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { createMathball } from '../server/main.mjs'

// With no URL, run a throwaway server using the production build.
const local=process.argv[2]?null:createMathball()
if(local)await new Promise(resolve=>local.server.listen(0,'127.0.0.1',resolve))
const url=process.argv[2]??'http://127.0.0.1:'+local.server.address().port+'/mathball/'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const errors=[]
const client=async()=>{
  const page=await browser.newPage({viewport:{width:1080,height:700}})
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,180))})
  return page
}
const shot=async(p,name)=>{
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/'+name+'.jpg',quality:90})
}
const [a,b]=await Promise.all([client(),client()])
const question=async p=>{
  await p.waitForSelector('dialog[open] #answer')
  const [x,op,y]=(await p.textContent('.sum label')).split(' ')
  return op==='+'?Number(x)+Number(y):op==='×'?x*y:x-y
}
const answer=async(p,value)=>{
  await p.fill('#answer',String(value))
  await p.keyboard.press('Enter')
}
try{
  await a.goto(url)
  await a.waitForSelector('#arena-name:not(:empty)')
  await shot(a,'home')
  await a.click('#multiplayer')
  await a.fill('#room-name','Vega')
  await a.uncheck('#fill-bots')
  await shot(a,'create')
  await a.click('#create-room')
  const code=await a.textContent('#room-code')
  assert.match(code,/^\d{6}$/)
  assert(await a.isDisabled('#start-room'))
  await b.goto(url+'#rom='+code)
  assert.equal(await b.inputValue('#join-code'),code)
  await b.fill('#room-name','Nova')
  await b.click('#join-room')
  await a.waitForSelector('#start-room:enabled')
  assert(await b.isHidden('#start-room'))
  await b.click('#switch-team')
  await a.waitForSelector('#start-room:disabled')
  await b.click('#switch-team')
  await a.waitForSelector('#start-room:enabled')
  await shot(a,'room')
  await a.click('#start-room')
  await Promise.all([a,b].map(async p=>{
    await p.waitForSelector('#game:not(.loading) #clock:not(:empty)')
    await p.waitForSelector('#start-count[hidden]',{state:'attached'})
  }))
  assert.equal(await b.textContent('.team-box strong'),'Oransje lag')
  await shot(b,'orange')
  console.log('Two players connected, switched teams and started on the correct sides')
  await a.keyboard.press('r')
  const x=await question(a)
  await answer(a,999)
  await a.waitForSelector('#feedback:not(:empty)')
  await a.reload()
  assert.equal(await question(a),x)
  await answer(a,x)
  await a.waitForSelector('dialog[open]',{state:'hidden'})
  await a.waitForTimeout(650)
  assert.equal(await a.textContent('#bullets'),'10')
  console.log('Wrong answer, reconnect, same task and reload verified')
  // Aim at the blue spawn from the opposite end of Containerhavna.
  await a.keyboard.press('r')
  await question(a)
  await b.mouse.click(460,310)
  await b.waitForTimeout(200)
  await b.keyboard.press('f')
  await b.waitForSelector('.reticle.sighted')
  await b.keyboard.press('f')
  await b.waitForSelector('.reticle:not(.sighted)')
  await b.keyboard.press('c')
  await b.waitForFunction(()=>document.querySelector('#stance').textContent.includes('På huk'))
  await b.keyboard.press('c')
  for(const [key,direction] of [['q','venstre'],['e','høyre']]){
    await b.keyboard.down(key)
    await b.waitForFunction(d=>document.querySelector('#stance').textContent.includes(d),direction)
    await b.keyboard.up(key)
    await b.waitForFunction(()=>!document.querySelector('#stance').textContent)
  }
  await b.mouse.down({button:'right'})
  await b.mouse.up({button:'right'})
  await b.waitForSelector('.reticle.sighted')
  await b.mouse.move(519,310)
  await b.waitForTimeout(120)
  await b.keyboard.press('Space')
  await a.waitForFunction(()=>document.querySelector('#modal-title')?.textContent==='Du ble truffet!')
  assert.equal(await a.textContent('#orange'),'1')
  await b.waitForFunction(()=>document.querySelector('#orange').textContent==='1')
  await shot(a,'out')
  for(let i=1;i<=5;i++){
    await a.waitForFunction(n=>document.querySelector('.quiz-count')?.textContent==='Oppgave '+n+' av 5',i)
    await answer(a,await question(a))
    await a.waitForTimeout(165)
  }
  await a.waitForSelector('#queue')
  await shot(a,'queue')
  await a.waitForSelector('#queue[hidden]',{state:'attached'})
  console.log('Cross-client hit and scores, five answers and respawn verified')
  await b.keyboard.press('p')
  await b.click('#leave');await b.click('#exit')
  await a.click('#again')
  await a.click('#leave-room')
  await b.click('#start')
  await b.waitForSelector('#game:not(.loading) #clock:not(:empty)')
  assert.equal(await b.textContent('.team-box strong'),'Blått lag')
  assert.deepEqual(errors,[])
  console.log('Lobby cleanup and switch to solo OK')
} catch(e) {
  for(const [p,n] of [[a,'host'],[b,'guest']]){
    console.error(n,(await p.locator('body').innerText()).slice(-520))
    await shot(p,n)
  }
  throw e
} finally{await browser.close();local?.close()}
