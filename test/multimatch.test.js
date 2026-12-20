import test from 'node:test'
import assert from 'node:assert/strict'
import { arenas } from '../src/arenas.js'
import { MultiMatch, MAGAZINE, RESPAWN } from '../src/match.js'

const roster = [{ id: 6, name: 'Tiril' }, { id: 1, name: 'Thea' }]
const arena = { ...arenas[0], blocks: [] }
const dt = 1 / 60
function match(settings = {}) {
  return new MultiMatch(arena, {
    mode: 'time', minutes: 1, target: 2, difficulty: 'normal',
    tables: [7], bots: false, ...settings,
  }, roster)
}
function frames(game, count, inputs = new Map()) {
  for (let i = 0; i < count; i++) game.step(dt, inputs)
}

test('Sparse human slots retain their teams and never fall back to AI for missing input', () => {
  const game = match()
  assert.deepEqual(game.fighters.map(p => [p.id, p.name, p.team]), [
    [1, 'Thea', 'blue'], [6, 'Tiril', 'orange'],
  ])
  game.ai = () => assert.fail('AI should not control a human')
  const [blue, orange] = game.fighters
  const x = blue.x, z = blue.z
  frames(game, 60, new Map([[1, {
    x: 20, y: -1, yaw: Math.PI / 2, pitch: 10, aim: true, sprint: true,
  }]]))
  assert.ok(Math.abs(blue.x - x - 3 / Math.SQRT2) < 1e-7)
  assert.ok(Math.abs(blue.z - z + 3 / Math.SQRT2) < 1e-7)
  assert.equal(blue.pitch, 1.43)
  assert.equal(orange.z, arena.spawns.orange[2].z)
  const before = [blue.x, blue.z, blue.yaw, blue.pitch]
  game.step(dt, new Map([[1, { x: Infinity, y: NaN, yaw: NaN, pitch: 'up', fire: 'yes' }]]))
  frames(game, 60)
  assert.deepEqual([blue.x, blue.z, blue.yaw, blue.pitch], before)
  assert.equal(blue.speed, 0)
  assert.equal(blue.ammo, MAGAZINE)
})

test('Independent reloads freeze only the students answering and hide solutions in JSON', () => {
  const game = match()
  const a = game.players.get(1), b = game.players.get(6)
  game.step(dt, new Map([[1, { fire: true, aim: true }], [6, { fire: true }]]))
  assert.deepEqual(game.balls.map(ball => [ball.id, ball.aimed]), [[1, true], [2, false]])
  assert.ok(game.reload(1))
  assert.equal(game.reload(1), false)
  assert.equal(game.phase, 'playing')
  const before = [a.fighter.x, a.fighter.z, a.fighter.yaw]
  const otherZ = b.fighter.z
  frames(game, 60, new Map([[1, { y: 1, yaw: 1, fire: true }], [6, { y: 1 }]]))
  assert.ok(game.time >= 1)
  assert.deepEqual([a.fighter.x, a.fighter.z, a.fighter.yaw], before)
  assert.equal(a.stats.shots, 1)
  assert.ok(b.fighter.z > otherZ)
  assert.ok(game.reload(6))
  assert.notEqual(a.quiz.id, b.quiz.id)
  assert.equal(JSON.parse(JSON.stringify(a.quiz)).question.answer, undefined)
  assert.equal(game.answer(1, a.quiz.question.answer + 1), false)
  assert.equal(a.quiz.mistakes, 1)
  assert.equal(game.answer(6, b.quiz.question.answer), true)
  assert.equal(b.phase, 'playing')
  assert.equal(b.fighter.ammo, MAGAZINE)
  assert.equal(b.stats.wrong, 0)
  assert.equal(a.phase, 'math')
  assert.equal(a.fighter.ammo, MAGAZINE - 1)
})

test('Empty magazines never trigger a reload until the player asks', () => {
  const game = match()
  const a = game.players.get(1)
  frames(game, 120, new Map([[1, { fire: true }]]))
  frames(game, 60)
  assert.equal(a.stats.shots, 10)
  assert.equal(a.phase, 'playing')
  assert.equal(a.quiz, null)
  const z = a.fighter.z
  frames(game, 40, new Map([[1, { y: 1, fire: true }]]))
  assert.ok(a.fighter.z < z)
  assert.equal(a.stats.shots, 10)
  assert.equal(game.reload(1), true)
  assert.equal(a.quiz.reason, 'reload')
  assert.equal(a.fighter.ammo, 0)
  assert.equal(game.answer(1, a.quiz.question.answer), true)
  assert.equal(a.fighter.ammo, 10)
  assert.equal(game.players.get(6).phase, 'playing')
})

test('A hit replaces pending reload math and starts the queue only after five correct answers', () => {
  const game = match()
  const a = game.players.get(1), b = game.players.get(6)
  Object.assign(b.fighter, { x: a.fighter.x, z: a.fighter.z - 3 })
  game.reload(1)
  let previous = a.quiz.id
  frames(game, 4, new Map([[6, { fire: true, yaw: Math.PI }]]))
  assert.equal(a.quiz.reason, 'hit')
  assert.equal(a.stats.outs, 1)
  assert.equal(b.stats.hits, 1)
  assert.equal(game.score.orange, 1)
  frames(game, (RESPAWN + 1) * 60)
  assert.equal(a.fighter.alive, false)
  assert.equal(game.phase, 'playing')
  for (let i = 0; i < 5; i++) {
    const { id, done, question } = a.quiz
    assert.ok(Number.isInteger(id) && id > previous)
    assert.equal(done, i)
    assert.equal(game.answer(1, question.answer, previous), false)
    assert.equal(game.answer(1, question.answer + 1, id), false)
    assert.equal(game.answer(1, question.answer, id), true)
    previous = id
  }
  assert.equal(a.phase, 'queue')
  assert.equal(a.stats.correct, 5)
  assert.equal(a.stats.wrong, 5)
  assert.equal(game.reload(1), false)
  frames(game, RESPAWN * 60 - 1, new Map([[1, { fire: true }]]))
  assert.equal(a.fighter.alive, false)
  assert.equal(a.stats.shots, 0)
  frames(game, 1)
  assert.equal(a.phase, 'playing')
  assert.equal(a.fighter.alive, true)
  assert.ok(a.fighter.shield > 0)
})

test('Both match modes end for everyone even with questions outstanding', () => {
  for (const mode of ['time', 'zone']) {
    const game = match({ mode })
    const a = game.players.get(1), b = game.players.get(6)
    Object.assign(b.fighter, { x: 0, z: 0 })
    game.reload(1)
    const { answer } = a.quiz.question
    frames(game, (mode === 'time' ? 60 : 2) * 60)
    assert.equal(game.phase, 'ended')
    assert.equal(a.phase, 'ended')
    assert.equal(b.phase, 'ended')
    assert.equal(game.answer(1, answer), false)
    assert.equal(game.reload(6), false)
    assert.equal(game.score.orange, mode === 'zone' ? 2 : 0)
  }
})

test('Leaving removes a human or gives the slot to a bot, including during hit math', () => {
  const duel = match()
  duel.step(dt, new Map([[6, { fire: true }]]))
  assert.ok(duel.leave(6))
  assert.equal(duel.balls.length, 0)
  assert.equal(duel.events.length, 0)
  assert.deepEqual(duel.fighters.map(p => p.id), [1])
  assert.equal(duel.reload(6), false)
  const game = match({ bots: true })
  assert.equal(game.fighters.length, 8)
  const a = game.players.get(1)
  game.hit(a.fighter, game.fighters[6])
  game.leave(1)
  assert.equal(game.players.has(1), false)
  assert.equal(game.fighters[1].bot, true)
  assert.equal(game.fighters.length, 8)
  const controlled = new Set()
  game.ai = p => {
    controlled.add(p.id)
    return { yaw: p.yaw, vx: 0, vz: 0, shoot: false }
  }
  frames(game, RESPAWN * 60 + 1)
  assert.equal(game.fighters[1].alive, true)
  assert.ok(controlled.has(1))
  assert.ok(!controlled.has(6))
})
