import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const palettes = {
  blue: { jersey: 0x0865ff, dark: 0x1527a6, flash: 0x08e7ff },
  orange: { jersey: 0xff511b, dark: 0xcc2311, flash: 0xffbd16 },
}
const black = 0x0e1422, armor = 0x263247, edge = 0x475770
const silver = 0xa9b5cd, white = 0xf9ffff, pink = 0xff087b
const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 })
const glass = new THREE.MeshBasicMaterial({ vertexColors: true })
const zero = [0, 0, 0]
const up = new THREE.Vector3(0, 1, 0)
const halfPi = Math.PI / 2

// Batch each independently animated bone into one vertex-coloured geometry.
class Parts {
  pieces = []
  frame = new THREE.Matrix4()

  local(at, rotation, build) {
    const parent = this.frame
    const transform = rotation.isQuaternion
      ? new THREE.Matrix4().makeRotationFromQuaternion(rotation)
      : new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation))
    this.frame = parent.clone().multiply(transform.setPosition(...at))
    build()
    this.frame = parent
  }

  between(a, b, build) {
    const axis = new THREE.Vector3(...b).sub(new THREE.Vector3(...a))
    const length = axis.length()
    this.local(a, new THREE.Quaternion().setFromUnitVectors(up, axis.normalize()), () => build(length))
  }

  add(geometry, color) {
    geometry.applyMatrix4(this.frame)
    geometry.deleteAttribute('uv')
    const rgb = new THREE.Color(color)
    const colors = new Float32Array(geometry.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    this.pieces.push(geometry)
  }

  box(color, at, size, rotation = zero) {
    const geo = new THREE.BoxGeometry(...size)
    geo.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)))
    this.add(geo.translate(...at), color)
  }

  // Horizontal cross sections [height, width, depth, forward/back offset].
  shape(color, at, levels, sides = 10, squared = false) {
    const xyz = [], indices = []
    const radius = n => squared ? THREE.MathUtils.clamp(n * 1.6, -1, 1) : n
    for (const [y, w, d, z = 0] of levels) {
      for (let i = 0; i < sides; i++) {
        const a = (i + 0.5) * Math.PI * 2 / sides
        xyz.push(radius(Math.sin(a)) * w / 2, y, z + radius(Math.cos(a)) * d / 2)
      }
    }
    const last = sides * (levels.length - 1)
    for (let i = 0; i < last; i++) {
      const j = i % sides === sides - 1 ? i + 1 - sides : i + 1
      indices.push(i, j, j + sides, i, j + sides, i + sides)
    }
    // The end caps have separate normals to keep the rims sharp.
    const bottom = last + sides, top = bottom + sides
    xyz.push(...xyz.slice(0, sides * 3), ...xyz.slice(last * 3, (last + sides) * 3))
    for (let i = 1; i < sides - 1; i++) {
      indices.push(bottom, bottom + i + 1, bottom + i, top, top + i, top + i + 1)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    this.add(geo.translate(...at), color)
  }

  band(color, at, width, height, depth = width, rotation = zero) {
    this.local(at, rotation, () => this.shape(color, zero, [
      [-height / 2, width, depth], [height / 2, width, depth],
    ]))
  }

  finish() {
    return mergeGeometries(this.pieces)
  }
}

function buildLeg({ jersey, dark, flash }, side) {
  const thigh = new Parts(), calf = new Parts(), shoe = new Parts()
  thigh.shape(armor, zero, [
    [-0.46, 0.14, 0.15], [-0.36, 0.18, 0.21], [-0.17, 0.22, 0.24],
    [-0.05, 0.23, 0.25], [0.055, 0.18, 0.18],
  ])
  thigh.band(black, [0, -0.33, 0], 0.2, 0.04, 0.22)
  thigh.shape(dark, [side * 0.09, 0, 0], [
    [-0.295, 0.05, 0.12], [-0.12, 0.068, 0.18], [-0.08, 0.05, 0.16],
  ], 8, true)
  thigh.box(jersey, [side * 0.122, -0.162, 0], [0.012, 0.112, 0.131], [0.1, 0, 0])
  thigh.box(flash, [side * 0.124, -0.237, -0.009], [0.012, 0.017, 0.126], [0.1, 0, 0])

  calf.shape(black, zero, [
    [-0.408, 0.129, 0.135], [-0.32, 0.145, 0.15], [-0.16, 0.18, 0.2, 0.018],
    [-0.05, 0.18, 0.17], [0.055, 0.15, 0.15],
  ])
  calf.band(dark, [0, -0.275, 0], 0.164, 0.07, 0.19)
  calf.band(jersey, [0, -0.253, 0], 0.17, 0.027, 0.195)
  calf.shape(edge, [0, 0, -0.065], [
    [-0.145, 0.118, 0.063], [-0.044, 0.179, 0.14], [0.035, 0.181, 0.125, 0.007], [0.072, 0.115, 0.075, 0.019],
  ], 8, true)
  calf.shape(armor, [0, 0, -0.116], [
    [-0.107, 0.095, 0.044, 0.012], [-0.038, 0.145, 0.05], [0.034, 0.136, 0.046],
  ], 8, true)
  calf.box(jersey, [0, -0.018, -0.14], [0.085, 0.019, 0.007])

  shoe.shape(armor, zero, [
    [-0.082, 0.177, 0.305, -0.059], [-0.017, 0.168, 0.28, -0.06],
    [0.032, 0.158, 0.18, -0.013], [0.089, 0.14, 0.142],
  ], 8, true)
  shoe.shape(black, [0, 0, -0.059], [
    [-0.106, 0.169, 0.292], [-0.073, 0.184, 0.312],
  ], 8, true)
  shoe.box(jersey, [0, -0.054, -0.058], [0.18, 0.016, 0.18], [-0.1, 0, 0])
  shoe.box(black, [0, 0, -0.119], [0.09, 0.028, 0.108], [-0.46, 0, 0])
  for (let i = -1; i <= 1; i++) {
    shoe.box(edge, [0, 0.015 + i * 0.012, -0.125 + i * 0.024], [0.079, 0.007, 0.009], [-0.46, 0, 0])
  }
  return { thigh: thigh.finish(), calf: calf.finish(), shoe: shoe.finish() }
}

function buildTorso({ jersey, dark, flash }, number) {
  const body = new Parts()
  body.shape(armor, zero, [
    [-0.06, 0.395, 0.275], [0.12, 0.39, 0.266], [0.33, 0.465, 0.332],
    [0.475, 0.536, 0.321], [0.55, 0.434, 0.28], [0.58, 0.227, 0.209],
  ], 12)
  body.band(black, [0, 0.592, 0], 0.195, 0.174)
  body.band(dark, [0, 0.563, 0], 0.239, 0.035)
  body.shape(black, zero, [
    [0.115, 0.43, 0.308], [0.345, 0.49, 0.36], [0.49, 0.464, 0.352],
  ], 8, true)
  body.shape(jersey, [0, 0, -0.16], [
    [0.227, 0.24, 0.072], [0.4, 0.373, 0.092], [0.485, 0.307, 0.07],
  ], 8, true)
  for (const s of [-1, 1]) {
    body.box(armor, [s * 0.147, 0.499, -0.012], [0.079, 0.157, 0.318], [0, 0, -s * 0.13])
    body.box(edge, [s * 0.153, 0.494, -0.172], [0.072, 0.038, 0.014], [0, 0, -s * 0.13])
    body.box(dark, [s * 0.227, 0.229, 0], [0.021, 0.189, 0.183], [0, 0, -s * 0.14])
    for (let i = 0; i < 3; i++) {
      body.box(armor, [s * (0.238 + i * 0.006), 0.173 + i * 0.05, 0], [0.019, 0.027, 0.187], [0, 0, -s * 0.14])
    }
    body.box(white, [s * 0.068, 0.38, -0.204], [0.133, 0.032, 0.01], [0, 0, s * 0.32])
    body.box(flash, [s * 0.046, 0.337, -0.203], [0.088, 0.014, 0.01], [0, 0, s * 0.32])
    body.box(edge, [s * 0.196, 0.186, -0.107], [0.048, 0.11, 0.086], [0, -s * 0.48, 0])
  }
  for (let i = -1; i <= 1; i++) {
    body.box(armor, [i * 0.102, 0.193, -0.173], [0.089, 0.106, 0.072])
    body.box(edge, [i * 0.102, 0.22, -0.21], [0.092, 0.046, 0.014])
  }
  body.band(black, [0, 0.059, 0], 0.445, 0.094, 0.34)
  body.box(edge, [0, 0.061, -0.171], [0.104, 0.066, 0.032])
  body.box(black, [0, 0.061, -0.188], [0.063, 0.036, 0.01])

  // Spare paint pods held upside down in the belt.
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.113
    body.band(edge, [x, 0.067, 0.185], 0.102, 0.228)
    body.band(black, [x, 0.063, 0.185], 0.11, 0.12)
    body.band(jersey, [x, -0.042, 0.185], 0.112, 0.043)
  }

  // A jersey number with squared, athletic lettering.
  body.box(jersey, [0, 0.362, 0.181], [0.31, 0.272, 0.027])
  body.box(flash, [0, 0.466, 0.196], [0.208, 0.012, 0.006])
  const digits = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']
  for (const [i, char] of String(number % 100).padStart(2, '0').split('').entries()) {
    const x = (i - 0.5) * 0.122
    for (const [key, dx, dy] of [
      ['a', 0, 2], ['b', 1, 1], ['c', 1, -1], ['d', 0, -2], ['e', -1, -1], ['f', -1, 1], ['g', 0, 0],
    ]) {
      if (!digits[char].includes(key)) continue
      body.box(white, [x + dx * 0.036, 0.346 + dy * 0.037, 0.198],
        dx ? [0.025, 0.08, 0.01] : [0.09, 0.024, 0.01])
    }
  }
  return body.finish()
}

function buildArms(colors) {
  const { jersey, dark, flash } = colors
  const arms = new Parts()
  for (const side of [-1, 1]) {
    const shoulder = [side * 0.226, 0, side * 0.08]
    const elbow = side === 1 ? [0.34, -0.24, -0.079] : [-0.222, -0.186, -0.348]
    const hand = side === 1 ? [0.101, -0.119, -0.328] : [0.101, -0.11, -0.54]
    arms.between(shoulder, elbow, l => {
      arms.shape(jersey, zero, [
        [-0.086, 0.128, 0.154], [0.013, 0.21, 0.222], [0.115, 0.19, 0.196],
        [l - 0.04, 0.157, 0.164], [l, 0.141, 0.14],
      ])
      arms.band(white, [0, 0.098, 0], 0.201, 0.033, 0.204)
      arms.band(flash, [0, 0.145, 0], 0.195, 0.016)
      arms.band(dark, [0, l - 0.08, 0], 0.176, 0.079)
    })
    arms.between(elbow, hand, l => {
      arms.shape(armor, zero, [
        [-0.059, 0.111, 0.124], [0.021, 0.179, 0.184], [0.12, 0.163, 0.16],
        [l - 0.065, 0.109, 0.122], [l, 0.096, 0.096],
      ])
      arms.band(black, [0, 0.035, 0], 0.19, 0.06)
      arms.band(jersey, [0, 0.135, 0], 0.167, 0.092)
      arms.band(flash, [0, 0.171, 0], 0.17, 0.012)
      arms.band(black, [0, l - 0.082, 0], 0.137, 0.062)
    })
    arms.shape(black, hand, [
      [-0.057, 0.098, 0.081], [-0.023, 0.123, 0.122], [0.057, 0.108, 0.095],
    ], 8, true)
    for (let f = -1; f <= 1; f++) {
      arms.box(edge, [hand[0] - side * 0.012, hand[1] + f * 0.028, hand[2] - 0.057], [0.073, 0.022, 0.022])
    }
  }
  // Align the marker and the hands in the same rotating shoulder space.
  arms.local([0.101, 0, 0], zero, () => {
    arms.box(black, [0, -0.118, -0.32], [0.063, 0.175, 0.075], [-0.23, 0, 0])
    arms.box(black, [0, -0.106, -0.542], [0.068, 0.14, 0.076])
    arms.band(black, [0, -0.149, -0.151], 0.129, 0.256, 0.129, [halfPi, 0, 0])
    arms.band(dark, [0, -0.149, -0.119], 0.134, 0.069, 0.134, [halfPi, 0, 0])
    arms.shape(armor, [0, 0, -0.408], [
      [-0.071, 0.073, 0.295], [-0.023, 0.092, 0.382], [0.037, 0.092, 0.383], [0.053, 0.072, 0.304],
    ], 8, true)
    arms.box(jersey, [0, 0.008, -0.408], [0.098, 0.028, 0.271])
    arms.box(silver, [0, -0.019, -0.457], [0.095, 0.008, 0.107])
    const barrel = (color, z, length, diameter) =>
      arms.band(color, [0, 0.014, z], diameter, length, diameter, [halfPi, 0, 0])
    barrel(black, -0.761, 0.38, 0.049)
    barrel(jersey, -0.632, 0.126, 0.069)
    barrel(edge, -0.619, 0.05, 0.071)
    barrel(flash, -0.676, 0.013, 0.071)
    barrel(edge, -0.918, 0.05, 0.057)
    barrel(flash, -0.927, 0.008, 0.059)
    arms.band(armor, [0.028, 0.069, -0.433], 0.066, 0.127, 0.066, [0, 0, -0.55])
    arms.shape(black, [0.062, 0, -0.405], [
      [0.092, 0.078, 0.129, -0.013], [0.14, 0.152, 0.239], [0.19, 0.146, 0.261],
      [0.224, 0.112, 0.184, 0.024],
    ], 8, true)
    arms.box(jersey, [0.062, 0.17, -0.402], [0.154, 0.022, 0.144], [0.18, 0, 0])
    arms.box(flash, [0.062, 0.15, -0.402], [0.154, 0.006, 0.117], [0.18, 0, 0])
    arms.band(edge, [0.062, 0.222, -0.349], 0.106, 0.02)
  })
  return arms.finish()
}

function buildHelmet({ jersey, dark, flash }) {
  const head = new Parts()
  head.shape(black, zero, [
    [-0.141, 0.19, 0.2], [-0.056, 0.28, 0.3], [0.088, 0.305, 0.334], [0.14, 0.228, 0.253],
  ], 12)
  head.shape(jersey, zero, [
    [0.046, 0.33, 0.355], [0.112, 0.317, 0.335], [0.153, 0.252, 0.277], [0.176, 0.14, 0.18],
  ], 12)
  head.shape(dark, [0, 0, -0.014], [
    [0.072, 0.357, 0.386], [0.116, 0.342, 0.372],
  ], 12)
  // Two folded ends of the team headband.
  head.box(dark, [-0.046, 0.088, 0.172], [0.073, 0.058, 0.05], [0.29, 0, 0.25])
  head.box(jersey, [-0.098, 0.068, 0.23], [0.021, 0.05, 0.155], [0.36, -0.69, 0.08])
  head.box(dark, [-0.17, 0.056, 0.344], [0.017, 0.045, 0.132], [-0.16, -0.37, -0.26])
  head.box(flash, [-0.177, 0.06, 0.359], [0.019, 0.047, 0.017], [-0.16, -0.37, -0.26])
  head.box(dark, [-0.029, 0.026, 0.223], [0.058, 0.015, 0.148], [0.85, 0.22, 0])
  head.box(pink, [-0.045, 0.099, 0.195], [0.041, 0.013, 0.01], [0.24, 0, 0.52])
  head.shape(armor, [0, 0, -0.076], [
    [-0.17, 0.15, 0.144, -0.022], [-0.102, 0.265, 0.216],
    [-0.045, 0.307, 0.216], [0.009, 0.308, 0.208],
  ], 8, true)
  head.shape(black, [0, 0, -0.056], [
    [-0.059, 0.283, 0.262], [-0.019, 0.323, 0.304], [0.072, 0.326, 0.302],
  ], 12)
  for (const s of [-1, 1]) {
    head.band(armor, [s * 0.148, 0, 0.025], 0.151, 0.05, 0.126, [0, 0, halfPi])
    head.band(jersey, [s * 0.172, 0, 0.025], 0.107, 0.015, 0.093, [0, 0, halfPi])
    head.box(black, [s * 0.18, -0.004, 0.022], [0.007, 0.022, 0.069], [0.4, 0, 0])
    head.box(jersey, [s * 0.134, -0.07, -0.099], [0.021, 0.051, 0.159], [0.32, s * 0.37, 0])
    head.box(flash, [s * 0.145, -0.068, -0.095], [0.01, 0.012, 0.13], [0.32, s * 0.37, 0])
    for (let i = 0; i < 3; i++) {
      head.box(black, [s * (0.019 + i * 0.025), -0.103, -0.184], [0.014, 0.068 - i * 0.01, 0.01], [0.12, 0, -s * 0.33])
    }
    head.box(flash, [s * 0.032, 0.093, -0.201], [0.064, 0.013, 0.012], [0, 0, s * 0.18])
  }
  return head.finish()
}

// Curved mirrored shield with a baked sky, bright horizon and dark foreground.
function buildLens() {
  const xyz = [], rgb = [], indices = []
  const steps = 18
  const rows = [
    [-0.048, 0xb8350a], [-0.019, 0xff7400], [0.006, 0xffbc23],
    [0.009, 0xffeb8c], [0.039, 0xffad18], [0.063, 0xc83e05],
  ]
  for (const [y, color] of rows) {
    for (let i = 0; i <= steps; i++) {
      const t = i * 2 / steps - 1, a = t * 1.28
      const notch = Math.max(0, 1 - Math.abs(t) * 3) * 0.033
      const lift = (0.063 - y) / 0.105 * (t * t * 0.04 + notch)
      xyz.push(0.171 * Math.sin(a), y + lift, -0.061 - 0.161 * Math.cos(a))
      const glow = Math.exp(-(((t - 0.46 + 1.6 * y) * 8) ** 2))
      const tint = new THREE.Color(color).lerp(new THREE.Color(0xfff9b1), glow * 0.72)
      tint.multiplyScalar(1 - 0.52 * t * t)
      rgb.push(...tint.toArray())
      if (i && xyz.length / 3 > steps + 1) {
        const j = xyz.length / 3 - 1
        indices.push(j, j - steps - 1, j - 1, j - 1, j - steps - 1, j - steps - 2)
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
  geo.setIndex(indices)
  return geo
}

const cache = new Map()
let lens
function sharedKit(team) {
  if (!cache.has(team)) {
    const colors = palettes[team]
    cache.set(team, {
      legs: [-1, 1].map(side => buildLeg(colors, side)),
      arms: buildArms(colors),
      head: buildHelmet(colors),
    })
  }
  return cache.get(team)
}

function attach(parent, geometry, x, y, z, material = cloth) {
  const part = new THREE.Mesh(geometry, material)
  part.castShadow = material === cloth
  part.receiveShadow = material === cloth
  part.position.set(x, y, z)
  parent.add(part)
  return part
}

/** Local -Z is forward. The caller controls world translation and yaw. */
export function createPlayerModel(team, number = 1) {
  const kit = sharedKit(team)
  const group = new THREE.Group()
  const hips = new THREE.Group()
  group.add(hips)
  const torso = attach(hips, buildTorso(palettes[team], number), 0, 0, 0)
  const shoulders = attach(hips, kit.arms, 0, 0.51, -0.095)
  const head = attach(hips, kit.head, 0, 0.754, -0.164)
  attach(head, lens ??= buildLens(), 0, 0, 0, glass)
  const length = 0.425
  const legs = kit.legs.map(({ thigh, calf, shoe }, i) => {
    const side = i * 2 - 1
    const hip = attach(hips, thigh, side * 0.111, 0, 0)
    const knee = attach(hip, calf, 0, -length, 0)
    const ankle = attach(knee, shoe, 0, -length, 0)
    hip.rotation.order = 'YZX'
    ankle.rotation.order = 'XZY'
    ankle.rotation.y = -side * 0.106
    return { side, hip, knee, ankle }
  })
  const headCenter = new THREE.Vector3()
  let phase = number * 2.4
  let run = 0, duck = 0
  function update(dt, { time = 0, speed = 0, shooting = 0, pitch = 0, crouch = false, lean = 0 }) {
    const { damp, clamp, lerp } = THREE.MathUtils
    run = dt ? damp(run, clamp(speed, 0, 1), 14, dt) : 0
    duck = dt ? damp(duck, Number(crouch), 23, dt) : Number(crouch)
    phase += dt * (6 + 9 * run) * Math.min(1, run * 5)
    const breath = Math.sin(time * 2.8 + number) * (1 - run)
    const stride = Math.sin(phase)
    const swing = Math.cos(phase)
    // Sink the pelvis back between the heels and move weight onto the leaning side.
    const standing = 0.926 - (0.052 + 0.061 * stride ** 2) * run
    const tucked = 0.33 + 0.04 * lean ** 2 - (0.015 + 0.016 * stride ** 2) * run
    const rise = lerp(standing, tucked, duck) + 0.004 * breath
    const shift = lean * lerp(0.085, 0.13, duck)
    hips.position.set(shift + 0.023 * run * swing, rise, 0.21 * duck)

    // Solve two equal-length links from hip to each planted or swinging ankle.
    for (const { side, hip, knee, ankle } of legs) {
      // Widen the knees and shorten each crouched step, keeping both soles planted at rest.
      hip.rotation.y = duck * (-side * 0.48 + lean * 0.24)
      hip.rotation.z = side * 0.065 - lean * lerp(0.104, 0.22, duck)
      const advance = 0.23 * duck + side * ((1 - run) * -0.129 + stride * lerp(0.408, 0.13, duck) * run)
      const lift = Math.max(0, side * swing) ** 2 * run
      const drop = (rise - 0.106 - lift * lerp(0.18, 0.05, duck)) / Math.cos(hip.rotation.z)
      const bend = Math.acos(Math.min(1, Math.hypot(drop, advance) / (length * 2)))
      hip.rotation.x = Math.atan2(advance, drop) + bend
      knee.rotation.x = -2 * bend
      ankle.rotation.x = -hip.rotation.x - knee.rotation.x - lift * lerp(0.56, 0.2, duck)
      ankle.rotation.z = -hip.rotation.z
    }

    // Fold the spine forward, then bank around the pelvis while keeping the marker on target.
    const neck = lerp(0.754, 0.624, duck)
    const reach = 0.46 * lean - shift
    const roll = -Math.asin(reach / neck)
    const shoulder = lerp(0.51, 0.438, duck)
    torso.rotation.set(-0.174 - 0.4 * duck - lerp(0.092, 0.037, duck) * run + 0.008 * breath,
      -0.34 + 0.075 * run * stride, roll + 0.029 * run * swing, 'ZXY')
    shoulders.position.set(-shoulder * Math.sin(roll), shoulder * Math.cos(roll),
      -0.095 - 0.19 * duck - 0.046 * run + 0.025 * shooting)
    shoulders.rotation.set(clamp(pitch, -0.79, 0.79) + 0.054 * shooting + 0.014 * breath,
      0.068 * run * stride, 0.82 * roll + 0.041 * run * swing)
    head.position.set(reach, neck * Math.cos(roll), -0.164 - 0.252 * duck - 0.062 * run + 0.009 * shooting)
    head.rotation.set(-0.057 + shoulders.rotation.x * 0.82, 0.021 * run * stride, -0.065 + 0.55 * roll)
    return headCenter.addVectors(hips.position, head.position)
  }
  update(0, {})
  return { group, update }
}
