import assert from 'node:assert/strict'
import test from 'node:test'
import { arenas } from '../src/arenas.js'
import { createAI } from '../src/bots.js'

const dt = 1 / 20

for (const arena of arenas) {
  for (const mode of ['time', 'zone']) {
    test(`${arena.name} / ${mode} — both teams navigate cover and engage`, () => {
      let seed = 1234
      const control = createAI(arena, () => (seed = seed * 16807 % 2147483647) / 2147483647)
      const fighters = []
      for (const [team, points] of Object.entries(arena.spawns)) {
        for (const point of points) {
          fighters.push({ ...point, id: fighters.length, team, ammo: 10, alive: true, shield: 1 })
        }
      }

      // Test steering directly, with no collision correction or eliminations
      // that could mask a bad path or interrupt a push to the objective.
      const shooters = new Set(), captured = new Set()
      for (let tick = 0; tick < 15 / dt; tick++) {
        for (const p of fighters) {
          p.shield -= dt
          const action = control(p, fighters, dt, tick * dt, mode, 'normal')
          p.x += action.vx * dt
          p.z += action.vz * dt
          p.yaw = action.yaw
          assert.ok(Number.isFinite(p.yaw))
          assert.ok(Math.abs(p.x) + 0.4 <= arena.width / 2)
          assert.ok(Math.abs(p.z) + 0.4 <= arena.depth / 2)
          const blocked = arena.blocks.some(b =>
            Math.abs(p.x - b.x) < b.w / 2 + 0.4 && Math.abs(p.z - b.z) < b.d / 2 + 0.4)
          assert.ok(!blocked, `Bot ${p.id} entered cover at ${p.x}, ${p.z}`)
          if (action.shoot) {
            const enemy = fighters[action.targetId]
            assert.notEqual(enemy.team, p.team)
            assert.ok(enemy.shield <= 0)
            shooters.add(p.id)
          }
          const { x, z, r } = arena.zone
          if (Math.hypot(p.x - x, p.z - z) <= r) captured.add(p.id)
        }
      }
      assert.equal(shooters.size, fighters.length, 'Every bot should get a shot')
      if (mode === 'zone') {
        for (const team of Object.keys(arena.spawns)) {
          const arrivals = fighters.filter(p => p.team === team && captured.has(p.id))
          assert.ok(arrivals.length >= 3, `${team} should send three players into the zone`)
        }
      }
    })
  }
}

test('Bots respect cover, shields, reaction time and empty magazines', () => {
  const wall = { x: 0, z: 0, w: 5, d: 2, h: 3 }
  const control = createAI({ ...arenas[0], blocks: [wall] }, () => 0.5)
  const bot = { id: 0, x: 0, z: 5, yaw: 0, team: 'blue', alive: true, ammo: 10 }
  const enemy = { id: 1, x: 0, z: -5, team: 'orange', alive: true, shield: 0 }
  const aim = tick => control(bot, [bot, enemy], dt, tick * dt, 'time', 'normal')
  assert.equal(aim(0).targetId, undefined)
  wall.h = 1.2
  enemy.shield = 1
  assert.equal(aim(1).targetId, undefined)
  enemy.shield = 0
  assert.equal(aim(2).targetId, enemy.id)
  for (let tick = 3; tick < 25; tick++) assert.equal(aim(tick).shoot, false)
  assert.equal(aim(27).shoot, true)
  bot.ammo = 0
  assert.equal(aim(28).shoot, false)
})
