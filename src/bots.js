import { eyePosition, intersect } from './stance.js'
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const clamp = (v, min, max) => Math.min(max, Math.max(min, v))
const reaction = { easy: 2.45, normal: 1.2, hard: 0.7 }
const bodyRadius = 0.4
const clearance = bodyRadius + 0.03

// The graph is shared by both teams. Sight rays pass over low cover,
// while movement tests expand each obstacle by the player's radius.
function navigation({ width, depth, blocks }) {
  function clear(a, b, pad = clearance) {
    if (Math.abs(b.x) + pad > width / 2 || Math.abs(b.z) + pad > depth / 2) return false
    const dx = b.x - a.x, dz = b.z - a.z
    for (const wall of blocks) {

      const x = wall.x - a.x, z = wall.z - a.z
      const w = wall.w / 2 + pad, d = wall.d / 2 + pad
      if (x < Math.min(dx, 0) - w || x > Math.max(dx, 0) + w ||
          z < Math.min(dz, 0) - d || z > Math.max(dz, 0) + d) continue
      // The last separating axis is perpendicular to the segment.
      if (Math.abs(x * dz - z * dx) <= w * Math.abs(dz) + d * Math.abs(dx)) return false
    }
    return true
  }

  const cols = Math.ceil(width / 0.8), rows = Math.ceil(depth / 0.8)
  const cells = new Array(cols * rows)
  for (let i = 0; i < cells.length; i++) {
    const col = i % cols, row = Math.floor(i / cols)
    const cell = {
      x: (col + 0.5) * width / cols - width / 2,
      z: (row + 0.5) * depth / rows - depth / 2,
      links: [],
    }
    if (!clear(cell, cell)) continue
    cells[i] = cell
    for (const j of [i - 1, i - cols, i - cols - 1, i - cols + 1]) {
      const other = cells[j]
      if (other && Math.abs(col - j % cols) <= 1 && clear(cell, other)) {
        cell.links.push(j)
        other.links.push(i)
      }
    }
  }

  const from = new Int32Array(cells.length), queue = new Int32Array(cells.length)
  function route(start, goal) {
    if (clear(start, goal)) return [goal]
    let closest = Infinity, root = -1
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i]
      if (!cell) continue
      const cost = distance(start, cell)
      // A bot coming from collision resolution may already touch a wall.
      if (cost < closest && clear(start, cell, bodyRadius - 0.001)) {
        root = i
        closest = cost
      }
    }
    if (root === -1) return []
    // Find the nearest reachable point even when the requested goal
    // falls inside cover. Store paths backwards for cheap waypoint pops.
    from.fill(-1)
    from[root] = root
    queue[0] = root
    let best = root, count = 1
    for (let i = 0; i < count; i++) {
      const index = queue[i], cell = cells[index]
      if (distance(cell, goal) < distance(cells[best], goal)) best = index
      if (distance(cells[best], goal) < 0.55) break
      for (const j of cell.links) {
        if (from[j] !== -1) continue
        from[j] = index
        queue[count++] = j
      }
    }
    const path = clear(cells[best], goal) ? [goal] : []
    for (let i = best; i !== root; i = from[i]) path.push(cells[i])
    path.push(cells[root])
    return path
  }
  return { clear, route }
}

function base(fighters, team) {
  const players = fighters.filter(p => p.team === team)
  const mean = key => players.reduce((sum, p) => sum + p[key], 0) / players.length
  return { x: mean('x'), z: mean('z') }
}

export function createAI(arena, rng = Math.random) {
  const random = (min, max) => min + rng() * (max - min)
  const { clear, route } = navigation(arena)
  const { width, depth, zone } = arena
  const states = new Map()
  let bases

  return function control(bot, fighters, dt, time, mode, difficulty) {
    bases ??= { blue: base(fighters, 'blue'), orange: base(fighters, 'orange') }
    const home = bases[bot.team], away = bases[bot.team === 'blue' ? 'orange' : 'blue']
    const length = distance(home, away) || 1
    const fx = (away.x - home.x) / length, fz = (away.z - home.z) / length
    let s = states.get(bot.id)
    if (!s || time - s.last > 0.6 || !bot.alive) {
      const team = fighters.filter(p => p.team === bot.team)
      const rank = team.findIndex(p => p.id === bot.id)
      s = { rank, lane: (rank + 0.5) / team.length - 0.5, planAt: 0, path: [] }
      states.set(bot.id, s)
    }
    s.last = time
    if (!bot.alive) return { vx: 0, vz: 0, yaw: bot.yaw, shoot: false }

    let target, targetEye, chase, closest = Infinity, best = Infinity
    const eye = eyePosition(bot)
    for (const p of fighters) {
      if (p.team === bot.team || !p.alive || p.shield > 0) continue
      const range = distance(bot, p)
      if (range < closest) {
        chase = p
        closest = range
      }
      const score = range * (s.lock === p.id ? 0.65 : 1)
      if (score >= best) continue
      const facing = -Math.sin(bot.yaw) * (p.x - bot.x) - Math.cos(bot.yaw) * (p.z - bot.z)
      if (range > 8 && facing < -0.25 * range) continue
      const aim = eyePosition(p)
      const hidden = arena.blocks.some(wall => intersect(eye, aim.x-eye.x, aim.y-eye.y, aim.z-eye.z,
        wall.x, wall.h/2, wall.z, wall.w/2, wall.h/2, wall.d/2, 1))
      if (!hidden) {
        targetEye = aim
        target = p
        best = score
      }
    }

    if (target) {
      if (target.id !== s.lock || time - s.seen > 0.4) {
        s.lock = target.id
        s.ready = time + (reaction[difficulty] ?? reaction.normal) * random(0.85, 1.15)
        s.planAt = 0
      }
      s.seen = time
    }

    const zoneRunner = mode === 'zone' && s.rank !== 3
    const rushing = zoneRunner && distance(bot, zone) > zone.r * 0.95
    if (time >= s.planAt) {
      let goal
      if (zoneRunner) {
        const angle = s.rank * Math.PI * 2 / 3 + (bot.team === 'orange' ? Math.PI : 0) + random(-0.35, 0.35)
        const r = zone.r * random(0.4, 0.84)
        goal = { x: zone.x + Math.cos(angle) * r, z: zone.z + Math.sin(angle) * r }
      } else if (target) {
        // Push from long range, sidestep in a duel, back off up close.
        const range = distance(bot, target) || 1
        const x = (target.x - bot.x) / range, z = (target.z - bot.z) / range
        const push = bot.ammo ? clamp((range - 10) * 0.6, -3, 6) : -3
        const side = random(2, 5) * (rng() < 0.5 ? -1 : 1)
        goal = { x: bot.x + push * x + side * z, z: bot.z + push * z - side * x }
        if (!clear(bot, goal)) {
          goal.x -= 2 * side * z
          goal.z += 2 * side * x
        }
      } else {
        // Separate lanes on approach. Converge once across midfield.
        const focus = mode === 'zone' || !chase ? zone : chase
        const approach = (bot.x - home.x) * fx + (bot.z - home.z) * fz
        const offset = approach < length * 0.38
          ? s.lane * Math.min(width, depth) * 0.74
          : random(-4, 4)
        goal = { x: focus.x + offset * fz, z: focus.z - offset * fx }
      }
      // Leave space for the other team to respawn and break out.
      const excess = (goal.x - home.x) * fx + (goal.z - home.z) * fz - 0.78 * length
      goal.x = clamp(goal.x - Math.max(excess, 0) * fx, -width / 2 + 1, width / 2 - 1)
      goal.z = clamp(goal.z - Math.max(excess, 0) * fz, -depth / 2 + 1, depth / 2 - 1)
      s.path = route(bot, goal)
      s.planAt = time + (target && !rushing ? random(1, 2) : random(1.8, 3))
    }

    const path = s.path
    while (path.length > 1 && clear(bot, path[path.length - 2])) path.pop()
    const next = path[path.length - 1]
    const gap = next ? distance(bot, next) : 0
    const speed = target && !rushing ? 2.25 : 4.1
    const factor = gap > (path.length > 1 ? 0.0001 : 0.05) ? Math.min(speed / gap, 1 / dt) : 0
    const vx = factor ? (next.x - bot.x) * factor : 0
    const vz = factor ? (next.z - bot.z) * factor : 0
    if (!factor && !zoneRunner) s.planAt = Math.min(s.planAt, time + 0.4)

    const look = targetEye || (gap > 0.1 ? next : chase || away)
    const turn = Math.atan2(bot.x - look.x, bot.z - look.z) - bot.yaw
    const delta = Math.atan2(Math.sin(turn), Math.cos(turn))
    const yaw = bot.yaw + clamp(delta, -dt * 4.8, dt * 4.8)
    const shoot = !!target && bot.ammo > 0 && Math.abs(delta) < 0.12 &&
      time >= s.ready && (time - s.ready) % 1.65 < 0.75
    const pitch = targetEye ? Math.atan2(targetEye.y-eye.y, distance(eye, targetEye)) : 0
    return { vx, vz, yaw, pitch, shoot, targetId: target?.id }
  }
}
