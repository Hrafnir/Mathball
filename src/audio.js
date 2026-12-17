// Short, mono sound effects assembled from filtered noise and pressure pulses.
// Bake them once, then pan and vary playback speed for individual events.
function buildEffects(context) {
  const rate = context.sampleRate
  const effects = new Map()
  let data

  function make(name, seconds, build) {
    const buffer = context.createBuffer(1, Math.ceil(seconds * rate), rate)
    data = buffer.getChannelData(0)
    build()
    for (let i = 0; i < data.length; i++) data[i] = Math.tanh(data[i])
    effects.set(name, buffer)
  }

  // Band-limited noise with a fast attack and an exponential release.
  function burst(start, duration, gain, low, high, attack = 0.0005) {
    const offset = Math.floor(start * rate)
    const count = Math.min(data.length - offset, Math.floor(duration * rate))
    const a = 1 - Math.exp(-2 * Math.PI * high / rate)
    const b = 1 - Math.exp(-2 * Math.PI * low / rate)
    const scale = gain / Math.sqrt(a)
    let fast = 0, slow = 0
    for (let i = 0; i < count; i++) {
      fast += a * (Math.random() * 2 - 1 - fast)
      slow += b * (fast - slow)
      const envelope = Math.min(1, i / (attack * rate)) * Math.exp(-5 * i / count)
      data[offset + i] += (fast - slow) * scale * envelope
    }
  }

  function pop(start, width, gain) {
    const offset = Math.floor(start * rate)
    const size = rate * width
    for (let i = 0; i < size * 8 && offset + i < data.length; i++) {
      const t = i / size - 4
      data[offset + i] += gain * (1 - t * t) * Math.exp(-0.5 * t * t)
    }
  }

  function wetPaint() {
    burst(0, 0.12, 0.74, 110, 1550)
    burst(0.001, 0.14, 0.32, 1700, 7400)
    for (let i = 0; i < 17; i++) {
      const start = 0.007 + Math.random() ** 2 * 0.141
      const gain = 0.44 * (1 - start / 0.18)
      pop(start, 0.00018 + Math.random() * 0.00048, gain)
      burst(start, 0.018, gain, 360, 3400)
    }
  }

  make('shot', 0.24, () => {
    // Valve snap, compressed air, then a quieter reflected crack.
    burst(0, 0.028, 0.91, 800, 11000)
    pop(0.001, 0.00113, 0.86)
    burst(0.003, 0.122, 1.1, 95, 740)
    burst(0.007, 0.142, 0.31, 1100, 5600)
    burst(0.044, 0.19, 0.22, 140, 2800)
  })
  make('splat', 0.18, wetPaint)
  make('hit', 0.18, () => {
    wetPaint()
    burst(0.002, 0.045, 0.79, 1700, 8400)
    burst(0.046, 0.041, 0.53, 2500, 11300)
  })
  make('out', 0.43, () => {
    wetPaint()
    pop(0, 0.0024, 1.03)
    burst(0.002, 0.097, 1.2, 190, 2600)
    burst(0.021, 0.4, 1.15, 62, 290, 0.014)
  })
  make('reload', 0.46, () => {
    // Latch opening, sliding a fresh tube into place and snapping it shut.
    burst(0, 0.066, 0.77, 400, 5400)
    burst(0.043, 0.11, 0.56, 170, 1680)
    burst(0.12, 0.24, 0.46, 700, 7400, 0.061)
    burst(0.267, 0.087, 0.81, 110, 1800)
    pop(0.268, 0.001, 0.48)
    burst(0.334, 0.09, 0.72, 930, 7100)
  })
  make('click', 0.049, () => {
    pop(0, 0.00033, 0.36)
    burst(0.001, 0.032, 0.42, 620, 4800)
  })
  make('correct', 0.11, () => {
    pop(0, 0.00045, 0.43)
    burst(0, 0.035, 0.46, 940, 4800)
    burst(0.038, 0.07, 0.62, 2400, 10700)
  })
  make('wrong', 0.17, () => {
    // A raspy, irregular mechanical buzz.
    for (let i = 0; i < 15; i++) {
      const start = i * 0.009 + Math.random() * 0.002
      pop(start, 0.00087, 0.32)
      burst(start, 0.027, 0.38, 130, 1450)
    }
  })
  return effects
}

export class GameAudio {
  #context
  #master
  #effects
  #enabled = true

  get enabled() { return this.#enabled }
  set enabled(value) {
    this.#enabled = Boolean(value)
    if (this.#context) {
      this.#master.gain.setTargetAtTime(this.enabled ? 0.45 : 0, this.#context.currentTime, 0.006)
    }
  }

  // Call from a pointer or keyboard gesture. Keep gameplay available without audio.
  unlock() {
    if (!this.enabled) return
    try {
      if (!this.#context) {
        const context = new AudioContext({ latencyHint: 'interactive' })
        this.#master = context.createGain()
        this.#master.gain.value = 0.45
        this.#master.connect(context.destination)
        this.#effects = buildEffects(context)
        this.#context = context
      }
      if (this.#context.state !== 'running') this.#context.resume().catch(() => {})
    } catch {
      this.enabled = false
    }
  }

  play(name, volume = 1, pan = 0) {
    if (!this.enabled || !this.#effects?.has(name) || volume <= 0) return
    const context = this.#context
    const source = context.createBufferSource()
    source.buffer = this.#effects.get(name)
    source.playbackRate.value = 0.96 + Math.random() * 0.08
    const gain = context.createGain()
    gain.gain.value = Math.min(1, volume)
    source.connect(gain)
    if (pan && context.createStereoPanner) {
      const stereo = context.createStereoPanner()
      stereo.pan.value = Math.max(-1, Math.min(1, pan))
      gain.connect(stereo).connect(this.#master)
    } else {
      gain.connect(this.#master)
    }
    source.start()
  }
}
