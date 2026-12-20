import test from 'node:test'
import assert from 'node:assert/strict'
import { Connection } from '../src/online.js'
import { RECONNECT_MS } from '../src/protocol.js'

const seat={code:'123456',key:'test-seat'}
function setup(t){
  const oldSocket=globalThis.WebSocket, oldLocation=globalThis.location
  t.mock.timers.enable({apis:['setTimeout','Date']})
  const sockets=[],events=[]
  globalThis.location=new URL('https://example.test/mathball/')
  globalThis.WebSocket=class {
    static OPEN=1
    readyState=1
    constructor(url){
      assert.equal(url.href,'wss://example.test/mathball/ws')
      sockets.push(this)
    }
    message(data){this.onmessage({data:JSON.stringify(data)})}
    send(data){this.last=JSON.parse(data)}
    close(){this.readyState=3;this.onclose({code:1006})}
  }
  const connection=new Connection({
    failure(){events.push('failed')},
    reconnecting(){events.push('reconnecting')},
    room(){events.push('room')}
  })
  t.after(()=>{
    connection.close()
    globalThis.WebSocket=oldSocket
    if(oldLocation===undefined)delete globalThis.location
    else globalThis.location=oldLocation
  })
  connection.connect({type:'resume',...seat})
  return {sockets,events,advance:ms=>t.mock.timers.tick(ms)}
}

test('A reload retries during a long network outage and recovers the same seat',t=>{
  const {sockets,events,advance}=setup(t)
  for(let i=1;i<=11;i++){
    sockets.at(-1).close()
    advance(Math.min(i*500,3000))
  }
  assert.equal(sockets.length,12)
  assert.deepEqual(events,['reconnecting'])
  const restored=sockets.at(-1)
  restored.onopen()
  assert.equal(restored.last.key,seat.key)
  restored.message({type:'welcome',...seat})
  restored.message({type:'room',room:{}})
  for(let i=0;i<4;i++){
    advance(12000)
    restored.message({type:'keepalive'})
  }
  assert.deepEqual(events,['reconnecting','room'])
})

test('A stalled round reconnects without waiting for TCP close and ignores late packets',t=>{
  const {sockets,events,advance}=setup(t)
  const original=sockets[0]
  original.message({type:'welcome',...seat})
  original.message({type:'begin',round:1,room:{settings:{map:0},roster:[]}})
  advance(5000)
  advance(500)
  original.message({type:'room',room:{}})
  assert.equal(sockets.length,2)
  assert.deepEqual(events,['reconnecting'])
  for(let i=0;i<RECONNECT_MS/500+8;i++)advance(500)
  assert.deepEqual(events,['reconnecting','failed'])
})
