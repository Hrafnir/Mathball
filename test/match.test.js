import assert from 'node:assert/strict'
import test from 'node:test'
import { arenas } from '../src/arenas.js'
import { Match, RESPAWN, EYE } from '../src/match.js'
import { createPractice } from '../src/practice.js'

// Stationary bots make the real projectile and scoring logic repeatable.
function match(mode = 'time', blocks = []) {
  const game = new Match({ ...arenas[0], blocks }, {
    mode, minutes: 1, target: 2, difficulty: 'normal', tables: [7],
  })
  game.ai = p => ({ vx: 0, vz: 0, yaw: p.yaw, shoot: false })
  return game
}

function frames(game, n, fire = false) {
  const input = { turn: 0, tilt: 0, x: 0, y: 0, fire }
  for (let i = 0; i < n; i++) game.step(1 / 60, input)
}

test('Ten shots leave the player mobile until manual reload, and the clock keeps running', () => {
  const game = match()
  assert.equal(game.me.ammo, 10)
  frames(game, 180, true)
  assert.equal(game.stats.shots, 10)
  assert.equal(game.me.ammo, 0)
  assert.equal(game.phase, 'playing')
  assert.equal(game.quiz, null)
  const z = game.me.z
  game.step(1/60,{turn:0,tilt:0,x:0,y:1,fire:true})
  assert.ok(game.me.z < z)
  assert.equal(game.stats.shots, 10)
  game.reload()
  assert.equal(game.phase, 'math')
  assert.equal(game.quiz.reason, 'reload')
  const { time, quiz: { question } } = game
  assert.equal(game.answer(question.answer + 1), false)
  frames(game, 60, true)
  assert.ok(game.time > time + .99)
  assert.equal(game.me.ammo, 0)
  assert.equal(game.quiz.question, question)
  assert.equal(game.answer(question.answer), true)
  assert.equal(game.phase, 'playing')
  assert.equal(game.me.ammo, 10)
  assert.deepEqual(game.stats.byOp['×'], { correct: 1, wrong: 1 })
})

test('Manual reload of a partial magazine cannot skip or reroll the question', () => {
  const game = match()
  frames(game, 1, true)
  game.reload()
  const { question } = game.quiz
  game.reload()
  assert.equal(game.quiz.question, question)
  assert.equal(game.answer(NaN), false)
  assert.equal(game.answer(question.answer + 1), false)
  assert.equal(game.me.ammo, 9)
  assert.equal(game.answer(question.answer), true)
  assert.equal(game.me.ammo, 10)
  assert.equal(game.answer(question.answer), false)
  assert.equal(game.stats.correct, 1)
  assert.equal(game.stats.wrong, 1)
})

test('A hit requires five correct answers before the respawn countdown starts', () => {
  const game = match()
  game.me.shield = 0
  game.me.ammo = 3
  game.balls.push({
    owner: game.fighters[4], x: game.me.x, y: EYE, z: game.me.z - 1,
    dir: { x: 0, y: 0, z: 1 }, age: 0,
  })
  frames(game, 1)
  assert.equal(game.stats.outs, 1)
  assert.equal(game.score.orange, 1)
  assert.equal(game.quiz.reason, 'hit')
  for (let i = 0; i < 5; i++) {
    const { answer } = game.quiz.question
    assert.equal(game.answer(answer + 1), false)
    frames(game, RESPAWN * 60 + 1, true)
    assert.equal(game.phase, 'math')
    assert.equal(game.quiz.done, i)
    assert.equal(game.me.alive, false)
    assert.equal(game.answer(answer), true)
  }
  assert.equal(game.phase, 'queue')
  assert.equal(game.me.respawn, RESPAWN)
  frames(game, RESPAWN * 60 - 1, true)
  assert.equal(game.me.alive, false)
  assert.equal(game.stats.shots, 0)
  frames(game, 1)
  assert.equal(game.phase, 'playing')
  assert.equal(game.me.alive, true)
  assert.equal(game.me.ammo, 10)
  assert.ok(game.me.shield > 0)
})

test('Timed scoring credits only the nearest eligible opponent and stops at the limit', () => {
  const game = match()
  const x = game.me.x, z = game.me.z
  const [, ally, , , far, near, protectedBot] = game.fighters
  Object.assign(ally, { x, z: z - 1, shield: 0 })
  Object.assign(protectedBot, { x, z: z - 2 })
  Object.assign(near, { x, z: z - 3, shield: 0 })
  Object.assign(far, { x, z: z - 3.5, shield: 0 })
  frames(game, 6, true)
  assert.equal(near.alive, false)
  assert.ok(ally.alive && protectedBot.alive && far.alive)
  assert.equal(game.stats.hits, 1)
  assert.deepEqual(game.score, { blue: 1, orange: 0 })
  frames(game, 60 * 60 - 7)
  assert.equal(game.phase, 'playing')
  frames(game, 60, true)
  assert.equal(game.phase, 'ended')
  assert.equal(game.stats.shots, 1)
})

test('A paintball cannot pass through thin cover on a slow frame', () => {
  const { x, z } = arenas[0].spawns.blue[0]
  const game = match('time', [{ x, z: z - 2, w: 3, h: 2, d: 0.05 }])
  const enemy = game.fighters[4]
  Object.assign(enemy, { x, z: z - 3, shield: 0 })
  game.step(0.06, { turn: 0, tilt: 0, x: 0, y: 0, fire: true })
  assert.ok(enemy.alive)
  assert.equal(game.balls.length, 0)
  assert.equal(game.score.blue, 0)
})

test('Only uncontested zone control awards points, ending at the target', () => {
  const game = match('zone')
  const enemy = game.fighters[4]
  Object.assign(game.me, { x: 0, z: 0 })
  frames(game, 30)
  assert.equal(game.zoneOwner, 'blue')
  Object.assign(enemy, { x: 1, z: 0 })
  frames(game, 90)
  assert.equal(game.zoneOwner, 'contested')
  game.hit(enemy, game.me)
  frames(game, 59)
  assert.deepEqual(game.score, { blue: 0, orange: 0 })
  frames(game, 1)
  assert.equal(game.score.blue, 1)
  frames(game, 60)
  assert.equal(game.score.blue, 2)
  assert.equal(game.phase, 'ended')
})

test('One practice deck covers tables 3–12 evenly with basic sums and nonnegative differences', () => {
  const tables = Array.from({ length: 10 }, (_, i) => i + 3)
  const next = createPractice({ tables, addition: true, subtraction: true })
  const pairs = new Set()
  const counts = { '×': 0, '+': 0, '−': 0 }
  for (let i = 0; i < 360; i++) {
    const { a, b, op, answer } = next()
    counts[op]++
    if (op === '×') {
      assert.ok(tables.includes(a) && b >= 1 && b <= 12)
      assert.equal(answer, a * b)
      pairs.add(`${a}×${b}`)
    } else if (op === '+') {
      assert.equal(answer, a + b)
      assert.ok(answer <= 20)
    } else {
      assert.equal(answer, a - b)
      assert.ok(answer >= 0)
    }
  }
  assert.deepEqual(counts, { '×': 120, '+': 120, '−': 120 })
  assert.equal(pairs.size, 120)
})

test('Practice respects selected operations across refills and rejects an empty selection', () => {
  assert.throws(() => createPractice({ tables: [] }))
  const times = createPractice({ tables: [12] })
  const minus = createPractice({ tables: [], subtraction: true })
  for (let i = 0; i < 25; i++) {
    const q = times()
    assert.equal(q.op, '×')
    assert.equal(q.a, 12)
    assert.equal(minus().op, '−')
  }
})
