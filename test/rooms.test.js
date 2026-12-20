import test from 'node:test'
import assert from 'node:assert/strict'
import { Rooms } from '../server/rooms.mjs'
import { PROTOCOL, RECONNECT_MS, decodeFighter } from '../src/protocol.js'

// Exercise the same JSON delivered to a browser, with an explicit clock.
function connect(server, message, now = 0) {
  const socket = {
    readyState: 1, bufferedAmount: 0, messages: [],
    send(data) { this.messages.push(JSON.parse(data)) },
    close(code) { this.readyState = 3; this.code = code },
    last(type) { return this.messages.findLast(m => m.type === type) },
  }
  server.receive(socket, { version: PROTOCOL, ...message }, now)
  return socket
}

function lobby(server, settings = {}) {
  const host = connect(server, {
    type: 'create', name: 'Ada', settings: { tables: [9], bots: false, ...settings },
  })
  const { code } = host.last('welcome')
  const guest = connect(server, { type: 'join', code, name: 'Iver' })
  return { host, guest, code }
}

function input(seq, fields = {}) {
  return { type: 'input', round: 1, epoch: 0, seq, x: 0, y: 0, yaw: 0, pitch: 0, ...fields }
}

test('Only the host can start, and a human-only match requires both teams', () => {
  const server = new Rooms()
  const bad = connect(server, { type: 'create', name: 'Ada', settings: { tables: [1, 13] } })
  assert.ok(bad.last('error'))
  assert.equal(server.rooms.size, 0)
  const { host, guest, code } = lobby(server, {
    map: 2, mode: 'zone', target: 15, tables: [1, 7, 7, 12, 13], addition: true,
  })
  assert.match(code, /^\d{6}$/)
  assert.equal(host.last('room').room.self, 0)
  assert.equal(guest.last('room').room.self, 4)
  assert.deepEqual(host.last('room').room.settings, guest.last('room').room.settings)
  server.receive(guest, { type: 'start' }, 0)
  assert.ok(guest.last('error'))
  server.receive(guest, { type: 'team' }, 0)
  assert.equal(guest.last('room').room.self, 1)
  server.receive(host, { type: 'start' }, 0)
  assert.ok(host.last('error'))
  assert.equal(host.last('begin'), undefined)
  server.receive(guest, { type: 'team' }, 0)
  server.receive(host, { type: 'start' }, 0)
  const { settings } = guest.last('begin').room
  assert.deepEqual(settings.tables, [7, 12])
  assert.equal(settings.addition, true)
  assert.equal(settings.map, 2)
  assert.equal(settings.target, 15)
  assert.equal(settings.mode, 'zone')
  assert.equal(host.last('state').fighters.length, 2)
  assert.ok(connect(server, { type: 'join', name: 'Late', code }).last('error'))
})

test('Eight places alternate between teams and the host can play cooperatively with bots', () => {
  const server = new Rooms()
  const { host, guest, code } = lobby(server, { bots: true })
  const join = () => connect(server, { type: 'join', name: 'Ada', code })
  const extra = Array.from({ length: 6 }, join)
  const { roster } = host.last('room').room
  assert.deepEqual(roster.map(p => p.id), [0, 4, 1, 5, 2, 6, 3, 7])
  assert.equal(new Set(roster.map(p => p.name)).size, 8)
  assert.ok(roster.every(p => !('key' in p)))
  assert.ok(join().last('error'))
  server.receive(guest, { type: 'team' }, 0)
  assert.ok(guest.last('error'))
  for (const ws of extra) server.receive(ws, { type: 'leave' }, 0)
  server.receive(guest, { type: 'team' }, 0)
  server.receive(host, { type: 'start' }, 0)
  assert.equal(host.last('state').fighters.length, 8)
  assert.ok(host.last('begin').room.roster.every(p => p.id < 4))
})

test('Both clients observe the same match while only the student receives the quiz and grading', () => {
  const server = new Rooms({ countdown: 0 })
  const { host, guest } = lobby(server)
  server.receive(host, { type: 'start' }, 0)
  server.receive(host, input(1, { fire: true, y: 1 }), 1)
  server.tick(60)
  assert.equal(host.last('state').stats.shots, 1)
  assert.equal(guest.last('state').stats.shots, 0)
  assert.deepEqual(host.last('state').fighters, guest.last('state').fighters)
  assert.deepEqual(host.last('state').events, guest.last('state').events)
  assert.ok(guest.last('state').events.some(e => e[0] === 'f' && e[1] === 0))
  server.receive(host, { type: 'reload', round: 1, epoch: 0 }, 61)
  server.tick(120)
  const { quiz } = host.last('state')
  assert.equal(guest.last('state').phase, 'playing')
  assert.equal(guest.last('state').quiz, null)
  assert.deepEqual(Object.keys(quiz.question).sort(), ['a', 'b', 'op'])
  assert.equal(quiz.question.a, 9)
  const value = quiz.question.a * quiz.question.b
  const answer = { type: 'answer', round: 1, id: quiz.id, value }
  server.receive(guest, answer, 121)
  for (const invalid of [{ round: 0 }, { id: quiz.id + 1 }, { value: '9' }, { value: -1 }, { value: 1.5 }]) {
    server.receive(host, { ...answer, ...invalid }, 122)
  }
  assert.equal(host.last('answer'), undefined)
  assert.equal(guest.last('answer'), undefined)
  server.receive(host, { ...answer, value: value + 1 }, 123)
  assert.equal(host.last('answer').correct, false)
  assert.equal(host.last('state').quiz.mistakes, 1)
  server.receive(host, answer, 250)
  assert.equal(host.last('answer').correct, true)
  assert.equal(host.last('state').phase, 'playing')
  assert.equal(host.last('state').stats.correct, 1)
  server.tick(300)
  assert.equal(guest.last('state').stats.correct, 0)
  assert.equal(guest.last('answer'), undefined)
  assert.equal(host.last('state').fighters.map(decodeFighter)[0].ammo, 10)
})

test('Countdown, sequence, round and phase block stale controls, and held input expires', () => {
  const server = new Rooms({ countdown: 1 })
  const { host } = lobby(server)
  server.receive(host, { type: 'start' }, 0)
  server.receive(host, input(1, { fire: true }), 100)
  server.tick(900)
  assert.equal(host.last('state').time, 0)
  assert.equal(host.last('state').ack, 0)
  server.tick(1000)
  assert.equal(host.last('state').countdown, 0)
  assert.equal(host.last('state').time, 0)
  server.receive(host, input(2, { y: 1 }), 1001)
  server.receive(host, input(1, { fire: true }), 1002)
  server.receive(host, input(3, { round: 2, fire: true }), 1003)
  server.receive(host, input(4, { epoch: 1, fire: true }), 1004)
  server.tick(1100)
  assert.equal(host.last('state').ack, 2)
  assert.equal(host.last('state').stats.shots, 0)
  const me = () => decodeFighter(host.last('state').fighters[0])
  assert.ok(me().speed > 0)
  server.tick(1500)
  assert.equal(me().speed, 0)
})

test('One fire packet never repeats, quick taps survive and fresh held input fires again', () => {
  const server = new Rooms({ countdown: 0 })
  const { host } = lobby(server)
  server.receive(host, { type: 'start' }, 0)
  server.receive(host, input(1, { fire: true, y: 1 }), 1)
  server.tick(60)
  server.tick(200)
  server.tick(300)
  assert.equal(host.last('state').stats.shots, 1)
  assert.ok(decodeFighter(host.last('state').fighters[0]).speed > 0)
  server.receive(host, input(2, { fire: true }), 310)
  server.receive(host, input(3), 311)
  server.tick(360)
  assert.equal(host.last('state').stats.shots, 2)
  for (let i = 1; i <= 10; i++) {
    const now = 360 + i * 33
    server.receive(host, input(3 + i, { fire: true }), now)
    server.tick(now)
  }
  assert.equal(host.last('state').stats.shots, 3)
})

test('A real shot replaces an open reload quiz, then five verified answers release the queue', () => {
  const server = new Rooms({ countdown: 0 })
  const { host, guest } = lobby(server)
  server.receive(host, { type: 'start' }, 0)
  const [target, shooter] = guest.last('state').fighters.map(decodeFighter)
  const yaw = Math.atan2(shooter.x - target.x, shooter.z - target.z)
  server.receive(host, { type: 'reload', round: 1, epoch: 0 }, 1)
  const reload = host.last('state').quiz
  server.receive(guest, input(1, { fire: true, yaw }), 2)
  server.tick(60)
  server.receive(guest, input(2, { yaw }), 61)
  for (let now = 100; now <= 900; now += 100) server.tick(now)
  assert.equal(guest.last('state').stats.hits, 1)
  assert.equal(guest.last('state').quiz, null)
  assert.equal(host.last('state').score.orange, 1)
  assert.equal(host.last('state').quiz.reason, 'hit')
  assert.notEqual(host.last('state').quiz.id, reload.id)
  server.receive(host, { type: 'answer', round: 1, id: reload.id, value: 0 }, 901)
  assert.equal(host.last('answer'), undefined)
  for (let i = 0; i < 5; i++) {
    const { id, question: { a, b }, done } = host.last('state').quiz
    assert.equal(done, i)
    const now = 1100 + i * 200
    server.tick(now)
    server.receive(host, { type: 'answer', round: 1, id, value: a * b }, now)
  }
  assert.equal(host.last('state').phase, 'queue')
  for (let now = 2000; now <= 5800; now += 100) server.tick(now)
  assert.equal(host.last('state').phase, 'queue')
  server.tick(6000)
  assert.equal(host.last('state').phase, 'playing')
  assert.equal(host.last('state').stats.correct, 5)
  assert.ok(decodeFighter(host.last('state').fighters[0]).shield > 0)
})

test('Room codes and reconnect keys isolate matches, and reconnecting restores pending math', () => {
  const server = new Rooms({ countdown: 0 })
  const a = lobby(server), b = lobby(server)
  assert.notEqual(a.code, b.code)
  for (const room of [a, b]) server.receive(room.host, { type: 'start' }, 0)
  server.receive(a.host, { type: 'reload', round: 1, epoch: 0 }, 1)
  const pending = a.host.last('state').quiz
  assert.ok(pending)
  server.disconnect(a.host, 10)
  server.tick(120)
  assert.equal(b.host.last('state').phase, 'playing')
  assert.equal(b.host.last('state').quiz, null)
  const resume = { type: 'resume', key: a.host.last('welcome').key, code: a.code }
  assert.ok(connect(server, { ...resume, code: b.code }, 130).last('error'))
  const returned = connect(server, resume, 140)
  assert.equal(returned.last('begin').room.self, 0)
  assert.deepEqual(returned.last('state').quiz, pending)
  assert.equal(returned.last('state').time, a.guest.last('state').time)
  assert.equal(returned.last('state').phase, 'math')
})

test('A disconnected student receives their own final result once, followed by the lobby', () => {
  const server = new Rooms({ countdown: 0 })
  const { host, guest, code } = lobby(server, { minutes: 1 })
  server.receive(host, { type: 'start' }, 0)
  server.receive(guest, { type: 'reload', round: 1, epoch: 0 }, 1)
  const { id, question } = guest.last('state').quiz
  server.receive(guest, { type: 'answer', round: 1, id, value: question.a * question.b }, 100)
  for (let now = 200; now <= 50000; now += 200) server.tick(now)
  server.disconnect(guest, 50001)
  for (let now = 50200; now <= 60200; now += 200) server.tick(now)
  assert.equal(host.last('state').phase, 'ended')
  assert.equal(host.last('state').stats.correct, 0)
  assert.equal(guest.last('state').phase, 'playing')
  const resume = { type: 'resume', code, key: guest.last('welcome').key }
  assert.ok(connect(server, { ...resume, key: 'invalid' }, 60210).last('error'))
  const returned = connect(server, resume, 60300)
  assert.deepEqual(returned.messages.map(m => m.type), ['welcome', 'begin', 'state', 'room'])
  assert.equal(returned.last('begin').room.self, 4)
  assert.equal(returned.last('state').phase, 'ended')
  assert.equal(returned.last('state').round, 1)
  assert.equal(returned.last('state').stats.correct, 1)
  assert.deepEqual(returned.last('state').score, host.last('state').score)
  server.disconnect(returned, 60400)
  const again = connect(server, resume, 60500)
  assert.deepEqual(again.messages.map(m => m.type), ['welcome', 'room'])
  server.receive(host, { type: 'start' }, 60600)
  assert.equal(again.last('state').round, 2)
  assert.equal(again.last('state').stats.correct, 0)
})

test('Simultaneous expirations remove every departed fighter before publishing one forfeit', () => {
  const server = new Rooms({ countdown: 0 })
  const { host, guest, code } = lobby(server)
  const extra = ['Bo', 'Jo'].map(name => connect(server, { type: 'join', code, name }))
  server.receive(host, { type: 'start' }, 0)
  for (const ws of [host, ...extra]) server.disconnect(ws, 1)
  server.tick(1 + RECONNECT_MS)
  assert.equal(guest.last('state').abandoned, true)
  assert.deepEqual(guest.last('state').fighters.map(p => p[0]), [4])
  assert.equal(guest.messages.filter(m => m.phase === 'ended').length, 1)
  assert.equal(guest.last('room').room.host, 4)
  assert.equal(guest.last('room').room.roster.length, 1)
})

test('A reserved seat can recover an abandoned result only within the reconnect window', () => {
  const server = new Rooms({ countdown: 0 })
  const { host, guest, code } = lobby(server)
  server.receive(host, { type: 'start' }, 0)
  server.disconnect(guest, 10)
  server.receive(host, { type: 'leave' }, 20)
  const resume = { type: 'resume', code, key: guest.last('welcome').key }
  const returned = connect(server, resume, 30)
  assert.equal(returned.last('state').abandoned, true)
  assert.equal(returned.last('room').room.host, 4)
  server.disconnect(returned, 40)
  const expired = connect(server, resume, 40 + RECONNECT_MS)
  assert.ok(expired.last('error'))
  assert.equal(expired.last('state'), undefined)
  server.tick(40 + RECONNECT_MS)
  assert.equal(server.rooms.size, 0)
})

test('Expired disconnect ends a duel, transfers host and releases the last room', () => {
  const server = new Rooms({ countdown: 0, limit: 1 })
  const { host, guest, code } = lobby(server)
  server.receive(host, { type: 'start' }, 0)
  server.disconnect(host, 10)
  server.tick(1000)
  assert.equal(guest.last('state').phase, 'playing')
  server.tick(36000)
  assert.equal(guest.last('state').phase, 'ended')
  assert.equal(guest.last('state').abandoned, true)
  const room = guest.last('room').room
  assert.equal(room.host, room.self)
  assert.equal(room.roster.length, 1)
  assert.ok(connect(server, { type: 'resume', key: host.last('welcome').key, code }, 36001).last('error'))
  server.receive(guest, { type: 'leave' }, 36002)
  assert.equal(server.rooms.size, 0)
})

test('A rematch keeps the room, clears the previous quiz and rejects delayed packets', () => {
  const server = new Rooms({ countdown: 0 })
  const { host, guest, code } = lobby(server, { minutes: 1 })
  server.receive(host, { type: 'start' }, 0)
  server.receive(host, { type: 'reload', round: 1, epoch: 0 }, 1)
  for (let now = 200; now <= 60200; now += 200) server.tick(now)
  assert.equal(host.last('state').phase, 'ended')
  assert.equal(guest.last('room').room.code, code)
  server.receive(host, { type: 'start' }, 60300)
  assert.equal(guest.last('begin').round, 2)
  assert.equal(host.last('state').quiz, null)
  server.receive(host, input(1, { fire: true }), 60301)
  server.tick(60400)
  assert.equal(host.last('state').stats.shots, 0)
  assert.equal(host.last('state').phase, 'playing')
})

test('The room limit and inactivity cleanup release capacity', () => {
  const server = new Rooms({ limit: 1 })
  const { host, guest } = lobby(server)
  const request = { type: 'create', name: 'Lin', settings: { addition: true } }
  assert.ok(connect(server, request).last('error'))
  const later = 21 * 60 * 1000
  server.tick(later)
  assert.equal(host.readyState, 3)
  assert.equal(guest.readyState, 3)
  assert.equal(server.rooms.size, 0)
  assert.ok(connect(server, request, later).last('welcome'))
})

test('Room settings allow each new topic alone, with only the necessary fields sent to its owner',()=>{
  for(const [topic,op] of [['division','÷'],['algebra','algebra'],['fractions','brøk']]){
    const server=new Rooms({countdown:0})
    const {host,guest}=lobby(server,{tables:[],[topic]:true})
    assert.equal(guest.last('room').room.settings[topic],true)
    server.receive(host,{type:'start'},0)
    server.receive(host,{type:'reload',round:1,epoch:0,crouch:true},1)
    const {quiz}=host.last('state')
    assert.equal(quiz.question.op,op)
    assert.equal('answer' in quiz.question,false)
    assert.equal('kind' in quiz.question,topic==='algebra')
    assert.equal('c' in quiz.question,topic==='fractions')
    server.tick(55)
    const other=guest.last('state')
    assert.equal(other.quiz,null)
    assert.equal(decodeFighter(other.fighters[0]).crouch,true)
  }
})

test('Both clients see the same crouch and lean and malformed inputs cannot exceed the reach limit',()=>{
  const server=new Rooms({countdown:0})
  const {host,guest}=lobby(server)
  server.receive(host,{type:'start'},0)
  server.receive(host,input(1,{crouch:true,lean:-20}),1)
  server.tick(200)
  for(const ws of [host,guest]){
    const p=decodeFighter(ws.last('state').fighters[0])
    assert.equal(p.crouch,true)
    assert.equal(p.lean,-1)
  }
  server.receive(host,input(2,{crouch:'yes',lean:'bad'}),201)
  server.tick(400)
  const p=decodeFighter(guest.last('state').fighters[0])
  assert.equal(p.crouch,false)
  assert.equal(p.lean,0)
})
