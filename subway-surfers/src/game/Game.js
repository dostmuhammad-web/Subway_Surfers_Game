import * as THREE from 'three'
import {
  createRunner,
  createPolice,
  createDog,
  createTrain,
  createHurdle,
  createBarrier,
  createCoin,
  createMegaBoot,
  createTrack,
  createSceneryTile,
  createSky,
  animateCharacter,
  animateDog,
} from './models.js'

const LANE_X = [-2.8, 0, 2.8]
const GRAVITY = 23
const JUMP_VELOCITY = 11.4
const MEGA_JUMP_VELOCITY = 17.6
const MEGA_DOUBLE_JUMP = 15.2
const MEGA_DURATION = 14
const MEGA_THRESHOLD = 5000

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

class Sound {
  constructor() {
    this.ctx = null
    this.muted = false
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (!AudioCtx) return
      this.ctx = new AudioCtx()
    }
    if (this.ctx.state === 'suspended') this.ctx.resume()
  }

  tone(frequency, duration, type = 'sine', volume = 0.06, slideTo = null) {
    if (!this.ctx || this.muted) return
    const now = this.ctx.currentTime
    const oscillator = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(frequency, now)
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, now + duration)
    gain.gain.setValueAtTime(volume, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    oscillator.connect(gain).connect(this.ctx.destination)
    oscillator.start(now)
    oscillator.stop(now + duration + 0.02)
  }

  noise(duration = 0.3, volume = 0.16, filterType = 'lowpass', frequency = 900) {
    if (!this.ctx || this.muted) return
    const now = this.ctx.currentTime
    const buffer = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * duration), this.ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length)
    const source = this.ctx.createBufferSource()
    source.buffer = buffer
    const filter = this.ctx.createBiquadFilter()
    filter.type = filterType
    filter.frequency.value = frequency
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(volume, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    source.connect(filter).connect(gain).connect(this.ctx.destination)
    source.start(now)
  }

  coin() {
    this.tone(920, 0.1, 'triangle', 0.075, 1400)
    window.setTimeout(() => this.tone(1380, 0.12, 'triangle', 0.045), 70)
  }

  jump() {
    this.tone(320, 0.16, 'sine', 0.05, 640)
  }

  roll() {
    this.tone(240, 0.16, 'sawtooth', 0.025, 120)
  }

  crash() {
    this.noise(0.42, 0.2)
    this.tone(180, 0.35, 'sawtooth', 0.08, 60)
  }

  siren() {
    this.tone(660, 0.28, 'square', 0.035, 880)
    window.setTimeout(() => this.tone(880, 0.3, 'square', 0.035, 620), 290)
  }

  spray(duration = 2.4) {
    this.noise(duration, 0.035, 'bandpass', 2100)
  }

  power() {
    const notes = [523, 659, 784, 1047, 1319]
    notes.forEach((note, index) => window.setTimeout(() => this.tone(note, 0.18, 'triangle', 0.07), index * 80))
  }

  click() {
    this.tone(520, 0.08, 'triangle', 0.035, 760)
  }
}

export class Game {
  constructor(canvas, callbacks = {}, profile = null) {
    window.__gameSteps = ['construct']
    this.canvas = canvas
    this.callbacks = callbacks
    this.phase = 'ready'
    this.time = 0
    this.runTime = 0
    this.speed = 18
    this.distance = 0
    this.score = 0
    this.coins = 0
    this.muted = false
    this.sound = new Sound()
    this.hudTimer = 0
    this.spawnDistance = 40
    this.chaseGap = 7.4
    this.chasePressure = 0
    this.crashTime = 0
    this.lastFrame = performance.now()
    this.keys = new Set()

    this.profile = profile
    this.profileUsername = profile?.username ?? null
    this.best = profile?.best ?? 0
    this.totalCoins = profile?.totalCoins ?? 0
    this.megaUnlocked = this.totalCoins >= MEGA_THRESHOLD
    this.megaTimer = 0
    this.airJumps = 0
    this.nextMegaDistance = 160
    this.megaBoots = []
    this.introSeen = false
    this.introStage = null

    this._buildScene()
    window.__gameSteps.push('scene')
    this._buildEntities()
    window.__gameSteps.push('entities')
    this._bindInput()
    window.__gameSteps.push('input')
    this._loop = this._loop.bind(this)
    this.raf = requestAnimationFrame(this._loop)
    window.__gameSteps.push('raf')
    this._emitHud()
    window.__gameSteps.push('hud')
    window.__subwayGame = this
  }

  setProfile(profile) {
    if (!profile) return
    if (profile.username !== this.profileUsername) {
      this.profileUsername = profile.username
      this.introSeen = false
    }
    this.profile = profile
    this.best = profile.best ?? 0
    this.totalCoins = profile.totalCoins ?? 0
    this.megaUnlocked = this.totalCoins >= MEGA_THRESHOLD
    this._emitHud()
  }

  _buildScene() {
    this.scene = new THREE.Scene()
    this.scene.fog = new THREE.Fog('#f3b48f', 60, 165)

    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 600)
    this.camera.position.set(0, 5.7, 13.8)
    this.lookTarget = new THREE.Vector3(0, 0.6, -9)
    this.cameraBase = this.camera.position.clone()
    this.camera.lookAt(this.lookTarget)

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.34

    this.scene.add(new THREE.HemisphereLight('#e0f2fe', '#64748b', 2.7))
    this.scene.add(new THREE.AmbientLight('#ffedd5', 0.55))
    const sun = new THREE.DirectionalLight('#fff1d6', 2.9)
    sun.position.set(-14, 24, -18)
    this.scene.add(sun)
    const rim = new THREE.DirectionalLight('#7dd3fc', 1.1)
    rim.position.set(10, 8, 14)
    this.scene.add(rim)

    this.sky = createSky()
    this.scene.add(this.sky)

    this.track = createTrack()
    this.scene.add(this.track.group)
    this.scenery = [0, 1, 2].map((i) => createSceneryTile(i))
    this.scenery.forEach((tile) => this.scene.add(tile))

    this.resize = this.resize.bind(this)
    window.addEventListener('resize', this.resize)
    this.resize()
  }

  _buildEntities() {
    this.player = {
      group: createRunner(),
      x: 0,
      y: 0,
      vy: 0,
      lane: 1,
      grounded: true,
      onTrain: null,
      rolling: false,
      rollTimer: 0,
      mode: 'run',
    }
    this.player.group.position.set(0, 0, 0)
    this.scene.add(this.player.group)

    this.police = createPolice()
    this.police.position.set(1.85, 0, this.chaseGap)
    this.scene.add(this.police)
    this.dog = createDog()
    this.dog.position.set(-1.7, 0, this.chaseGap - 1.3)
    this.scene.add(this.dog)

    this.megaAura = new THREE.Group()
    const auraMaterial = new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.75, depthWrite: false })
    const auraRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 8, 26), auraMaterial)
    auraRing.rotation.x = Math.PI / 2
    this.megaAura.add(auraRing)
    const auraRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.035, 8, 26),
      new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.6, depthWrite: false }),
    )
    auraRing2.rotation.x = Math.PI / 2
    this.megaAura.add(auraRing2)
    this.megaAura.visible = false
    this.scene.add(this.megaAura)

    this.obstacles = []
    this.coinPool = []
    this.activeCoins = []
    this.particles = []
    for (let i = 0; i < 60; i++) {
      const coin = createCoin()
      coin.visible = false
      this.scene.add(coin)
      this.coinPool.push(coin)
    }
    const particleGeometry = new THREE.BoxGeometry(0.12, 0.12, 0.12)
    for (let i = 0; i < 60; i++) {
      const mesh = new THREE.Mesh(particleGeometry, new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true }))
      mesh.visible = false
      this.scene.add(mesh)
      this.particles.push({ mesh, life: 0, vx: 0, vy: 0, vz: 0 })
    }
  }

  _bindInput() {
    this.onKeyDown = (event) => {
      const target = event.target
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      const key = event.key.toLowerCase()
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault()
      if (this.keys.has(key)) return
      this.keys.add(key)

      if (this.phase === 'intro') {
        if (key === 'enter' || key === ' ' || key === 'escape') this.skipIntro()
        return
      }
      if (key === 'p' || key === 'escape') {
        this.togglePause()
        return
      }
      if (key === 'm') {
        this.toggleMute()
        return
      }
      if (this.phase === 'over') {
        if (key === 'enter' || key === ' ') this.start()
        return
      }
      if (this.phase !== 'playing') return
      if (key === 'arrowleft' || key === 'a') this.moveLane(-1)
      else if (key === 'arrowright' || key === 'd') this.moveLane(1)
      else if (key === 'arrowup' || key === 'w' || key === ' ') this.jump()
      else if (key === 'arrowdown' || key === 's') this.roll()
    }
    this.onKeyUp = (event) => this.keys.delete(event.key.toLowerCase())

    this.onPointerDown = (event) => {
      this.pointerStart = { x: event.clientX, y: event.clientY, time: performance.now() }
    }
    this.onPointerUp = (event) => {
      if (this.phase === 'intro') {
        this.skipIntro()
        return
      }
      if (!this.pointerStart || this.phase !== 'playing') return
      const dx = event.clientX - this.pointerStart.x
      const dy = event.clientY - this.pointerStart.y
      this.pointerStart = null
      if (Math.abs(dx) < 26 && Math.abs(dy) < 26) {
        if (dy < 0) this.jump()
        else this.roll()
        return
      }
      if (Math.abs(dx) > Math.abs(dy)) this.moveLane(dx > 0 ? 1 : -1)
      else if (dy < 0) this.jump()
      else this.roll()
    }

    this.onContextMenu = (event) => event.preventDefault()
    this.onVisibility = () => {
      if (document.hidden && this.phase === 'playing') this.togglePause()
    }

    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    this.canvas.addEventListener('pointerdown', this.onPointerDown)
    this.canvas.addEventListener('pointerup', this.onPointerUp)
    this.canvas.addEventListener('contextmenu', this.onContextMenu)
    document.addEventListener('visibilitychange', this.onVisibility)
  }

  resize() {
    const width = this.canvas.clientWidth || window.innerWidth
    const height = this.canvas.clientHeight || window.innerHeight
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  start() {
    this.sound.unlock()
    this.sound.click()
    if (this.phase === 'over' || this.phase === 'crashing') this._resetRun()
    if (!this.introSeen) this._startIntro()
    else this._beginRun()
  }

  restart() {
    this._resetRun()
    this.start()
  }

  returnToMenu() {
    if (this.phase === 'intro') return
    this._resetRun()
    this.phase = 'ready'
    this.callbacks.onPhaseChange?.(this.phase)
    this._emitHud()
  }

  skipIntro() {
    if (this.phase === 'intro') this._endIntro()
  }

  togglePause() {
    if (this.phase === 'playing') {
      this.phase = 'paused'
      this.sound.click()
    } else if (this.phase === 'paused') {
      this.phase = 'playing'
      this.lastFrame = performance.now()
      this.sound.click()
    } else return
    this.callbacks.onPhaseChange?.(this.phase)
  }

  toggleMute() {
    this.muted = !this.muted
    this.sound.muted = this.muted
    if (!this.muted) {
      this.sound.unlock()
      this.sound.click()
    }
    this.callbacks.onMuteChange?.(this.muted)
  }

  moveLane(direction) {
    const next = clamp(this.player.lane + direction, 0, 2)
    if (next === this.player.lane) return
    this.player.lane = next
    if (this.player.onTrain && !this.player.onTrain.lanes.includes(next)) {
      this.player.onTrain = null
      this.player.grounded = false
      this.player.vy = -0.8
    }
  }

  jump() {
    if (this.phase !== 'playing') return
    const p = this.player
    const mega = this.megaTimer > 0
    if (p.grounded) {
      p.vy = mega ? MEGA_JUMP_VELOCITY : JUMP_VELOCITY
      p.grounded = false
      p.onTrain = null
      p.rolling = false
      p.rollTimer = 0
      this.airJumps = mega ? 1 : 0
      this.sound.jump()
      this._burst(p.x, p.y + 0.2, 5, '#bae6fd')
      return
    }
    if (mega && this.airJumps > 0) {
      this.airJumps -= 1
      p.vy = MEGA_DOUBLE_JUMP
      p.rolling = false
      this.sound.jump()
      this._burst(p.x, p.y + 0.3, 8, '#fde047')
    }
  }

  roll() {
    if (this.phase !== 'playing') return
    const p = this.player
    if (p.rolling) return
    p.rolling = true
    p.rollTimer = 0.72
    if (!p.grounded) p.vy = Math.min(p.vy, -7)
    this.sound.roll()
  }

  _resetRun() {
    this.obstacles.forEach((obstacle) => this.scene.remove(obstacle.group))
    this.obstacles.length = 0
    this.activeCoins.forEach((coin) => (coin.group.visible = false))
    this.coinPool.push(...this.activeCoins.map((coin) => coin.group))
    this.activeCoins.length = 0
    this.megaBoots.forEach((boot) => this.scene.remove(boot.group))
    this.megaBoots.length = 0
    this.particles.forEach((particle) => (particle.mesh.visible = false))

    Object.assign(this.player, {
      x: 0,
      y: 0,
      vy: 0,
      lane: 1,
      grounded: true,
      onTrain: null,
      rolling: false,
      rollTimer: 0,
      mode: 'run',
    })
    this.player.group.position.set(0, 0, 0)
    this.player.group.rotation.set(0, 0, 0)
    const parts = this.player.group.userData
    parts.rig.rotation.set(0, 0, 0)
    parts.rig.scale.set(1, 1, 1)
    if (parts.spray) parts.spray.visible = false

    this.speed = 18
    this.distance = 0
    this.score = 0
    this.coins = 0
    this.spawnDistance = 45
    this.chaseGap = 7.4
    this.chasePressure = 0
    this.crashTime = 0
    this.cameraTween = null
    this.megaTimer = 0
    this.airJumps = 0
    this.nextMegaDistance = 160
    this.megaAura.visible = false
    this.police.visible = true
    this.dog.visible = true
    this.police.position.set(1.85, 0, this.chaseGap)
    this.dog.position.set(-1.7, 0, this.chaseGap - 1.3)
    this.police.rotation.set(0, 0, 0)
    this.dog.rotation.set(0, 0, 0)
    this.camera.position.copy(this.cameraBase)
    this.lookTarget.set(0, 0.6, -9)
    this.lastFrame = performance.now()
    this._emitHud()
  }

  _beginRun() {
    this.phase = 'playing'
    this.runTime = 0
    this.lastFrame = performance.now()
    this.callbacks.onPhaseChange?.(this.phase)
    this._emitHud()
  }

  _buildIntroStage() {
    if (this.introStage) {
      this.introStage.visible = true
      this.scenery.forEach((tile) => (tile.visible = false))
      this._resetGraffiti()
      return
    }
    const stage = new THREE.Group()
    const wallMaterial = new THREE.MeshStandardMaterial({ color: '#4b5563', roughness: 0.95 })
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.8, 9.4), wallMaterial)
    wall.position.set(-6.85, 2.9, -6.6)
    stage.add(wall)

    const trimMaterial = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8, metalness: 0.2 })
    for (const y of [0.35, 5.55]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.22, 9.6), trimMaterial)
      trim.position.set(-6.82, y, -6.6)
      stage.add(trim)
    }
    const postMaterial = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7, metalness: 0.3 })
    for (const z of [-11.2, -2.0]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6.2, 0.5), postMaterial)
      post.position.set(-6.75, 3.1, z)
      stage.add(post)
    }

    const dumpster = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.2, 1.7),
      new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.8, metalness: 0.15 }),
    )
    dumpster.position.set(-6.1, 0.6, -12.2)
    stage.add(dumpster)
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.12, 1.76), new THREE.MeshStandardMaterial({ color: '#15803d' }))
    lid.position.set(-6.1, 1.24, -12.2)
    lid.rotation.z = 0.12
    stage.add(lid)

    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 384
    this.graffitiCanvas = canvas
    this.graffitiCtx = canvas.getContext('2d')
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    this.graffitiTexture = texture
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(7.6, 4.7),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
    )
    plane.position.set(-6.55, 2.55, -6.6)
    plane.rotation.y = Math.PI / 2
    stage.add(plane)

    const strokes = [
      { color: '#22d3ee', width: 20, points: [[0.07, 0.62], [0.15, 0.4], [0.23, 0.62], [0.31, 0.4], [0.39, 0.62], [0.47, 0.4], [0.55, 0.62], [0.63, 0.4], [0.71, 0.62], [0.79, 0.4], [0.87, 0.62]] },
      { color: '#22d3ee', width: 18, points: [[0.07, 0.62], [0.07, 0.78], [0.87, 0.78], [0.87, 0.62]] },
      { color: '#f472b6', width: 28, points: [[0.16, 0.24], [0.27, 0.13], [0.42, 0.16], [0.46, 0.27], [0.35, 0.35], [0.23, 0.35], [0.18, 0.47], [0.3, 0.53], [0.44, 0.52]] },
      { color: '#facc15', width: 26, points: [[0.53, 0.53], [0.53, 0.2], [0.67, 0.2], [0.73, 0.29], [0.66, 0.38], [0.53, 0.38]] },
      { color: '#a78bfa', width: 24, points: [[0.79, 0.53], [0.79, 0.2], [0.91, 0.2]] },
      { color: '#f8fafc', width: 12, points: [[0.14, 0.88], [0.34, 0.82], [0.54, 0.88], [0.76, 0.82], [0.91, 0.88]] },
      { color: '#22d3ee', width: 9, points: [[0.2, 0.7], [0.27, 0.65], [0.34, 0.7], [0.41, 0.65]] },
      { color: '#f472b6', width: 9, points: [[0.6, 0.7], [0.67, 0.65], [0.74, 0.7], [0.81, 0.65]] },
    ]
    this.graffitiOps = []
    for (const stroke of strokes) {
      for (let i = 0; i < stroke.points.length - 1; i++) {
        this.graffitiOps.push({
          color: stroke.color,
          width: stroke.width,
          x1: stroke.points[i][0],
          y1: stroke.points[i][1],
          x2: stroke.points[i + 1][0],
          y2: stroke.points[i + 1][1],
        })
      }
    }
    this.graffitiDrawn = 0
    this._resetGraffiti()

    this.introStage = stage
    this.scene.add(stage)
    this.scenery.forEach((tile) => (tile.visible = false))
  }

  _resetGraffiti() {
    if (!this.graffitiCtx || !this.graffitiTexture) return
    this.graffitiCtx.clearRect(0, 0, 640, 384)
    this.graffitiTexture.needsUpdate = true
    this.graffitiDrawn = 0
  }

  _drawGraffiti(progress) {
    if (!this.graffitiCtx) return
    const total = this.graffitiOps.length
    const target = Math.round(progress * total)
    if (target <= this.graffitiDrawn) return
    const ctx = this.graffitiCtx
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (let i = this.graffitiDrawn; i < target; i++) {
      const op = this.graffitiOps[i]
      ctx.strokeStyle = op.color
      ctx.lineWidth = op.width
      ctx.shadowBlur = 9
      ctx.shadowColor = op.color
      ctx.globalAlpha = 0.95
      ctx.beginPath()
      ctx.moveTo(op.x1 * 640, op.y1 * 384)
      ctx.lineTo(op.x2 * 640, op.y2 * 384)
      ctx.stroke()
      if (i % 6 === 0) {
        ctx.globalAlpha = 0.35
        ctx.fillStyle = op.color
        for (let s = 0; s < 3; s++) {
          const angle = Math.random() * Math.PI * 2
          const radius = 10 + Math.random() * 22
          ctx.beginPath()
          ctx.arc(op.x2 * 640 + Math.cos(angle) * radius, op.y2 * 384 + Math.sin(angle) * radius, 2 + Math.random() * 3, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
    this.graffitiDrawn = target
    this.graffitiTexture.needsUpdate = true
  }

  _startIntro() {
    this.phase = 'intro'
    this.introTime = 0
    this.introSiren = false
    this.introSeen = true
    this._buildIntroStage()
    const p = this.player
    p.group.position.set(-5.85, 0, -6.6)
    p.group.rotation.set(0, Math.PI / 2, 0)
    p.x = -5.85
    p.y = 0
    p.vy = 0
    p.lane = 1
    p.grounded = true
    p.onTrain = null
    p.rolling = false
    p.mode = 'run'
    const parts = p.group.userData
    parts.rig.rotation.set(0, 0, 0)
    parts.rig.scale.set(1, 1, 1)
    if (parts.spray) parts.spray.visible = true
    this.police.visible = false
    this.dog.visible = false
    this.police.position.set(-2.5, 0, -3.6)
    this.dog.position.set(-3.2, 0, -3.2)
    this.police.rotation.set(0, Math.PI / 2, 0)
    this.dog.rotation.set(0, Math.PI / 2, 0)
    this.sound.unlock()
    this.sound.spray(2.4)
    this.callbacks.onPhaseChange?.(this.phase)
    this._emitHud()
  }

  _updateIntro(dt) {
    this.introTime += dt
    const t = this.introTime
    const p = this.player
    const parts = p.group.userData

    this._drawGraffiti(clamp(t / 2.4, 0, 1))

    parts.rig.position.y = Math.sin(t * 7) * 0.02
    parts.rig.rotation.set(0, 0, 0)
    parts.rig.scale.set(1, 1, 1)
    parts.head.rotation.y = 0.28
    parts.arms[0].rotation.x = -0.5
    parts.arms[1].rotation.x = -1.35 + Math.sin(t * 9) * 0.12
    parts.arms[1].rotation.z = -0.15 + Math.cos(t * 7) * 0.08
    parts.legs[0].rotation.x = 0.08
    parts.legs[1].rotation.x = -0.12

    if (t > 3.1) {
      const turn = clamp((t - 3.1) / 0.4, 0, 1)
      p.group.rotation.y = Math.PI / 2 + (0 - Math.PI / 2) * ease(turn)
    }

    const reveal = ease(clamp((t - 2.5) / 1.7, 0, 1))
    const shake = t < 2.5 ? Math.sin(t * 60) * 0.006 : 0
    const camAX = -2.35
    const camAY = 2.95
    const camAZ = -2.1
    const lookAX = -5.9
    const lookAY = 2.15
    const lookAZ = -6.4
    const camBX = -1.1
    const camBY = 3.15
    const camBZ = -0.4
    const lookBX = -4.5
    const lookBY = 1.85
    const lookBZ = -5.3
    this.camera.position.set(
      camAX + (camBX - camAX) * reveal + shake,
      camAY + (camBY - camAY) * reveal,
      camAZ + (camBZ - camAZ) * reveal,
    )
    this.lookTarget.set(
      lookAX + (lookBX - lookAX) * reveal,
      lookAY + (lookBY - lookAY) * reveal,
      lookAZ + (lookBZ - lookAZ) * reveal,
    )

    if (t > 2.5) {
      this.police.visible = true
      this.dog.visible = true
      const approach = ease(clamp((t - 2.5) / 1.7, 0, 1))
      this.police.position.set(-2.5 + (-4.35 + 2.5) * approach, 0, -3.6 + (-5.0 + 3.6) * approach)
      this.dog.position.set(-3.2 + (-5.1 + 3.2) * approach, 0, -3.2 + (-5.2 + 3.2) * approach)
      this.police.rotation.y = Math.PI / 2 - 0.25
      this.dog.rotation.y = Math.PI / 2 - 0.3
      animateCharacter(this.police, this.time * 1.5, 1)
      animateDog(this.dog, this.time * 1.7, 1)
      if (!this.introSiren) {
        this.introSiren = true
        this.sound.siren()
      }
    }

    if (t > 4.25) this._endIntro()
  }

  _endIntro() {
    if (this.introStage) this.introStage.visible = false
    this.scenery.forEach((tile) => (tile.visible = true))
    const parts = this.player.group.userData
    if (parts.spray) parts.spray.visible = false
    parts.rig.rotation.set(0, 0, 0)
    parts.rig.scale.set(1, 1, 1)
    parts.head.rotation.y = 0
    this.player.group.position.set(0, 0, 0)
    this.player.group.rotation.set(0, 0, 0)
    this.player.x = 0
    this.player.y = 0
    this.player.vy = 0
    this.player.lane = 1
    this.player.grounded = true
    this.player.onTrain = null
    this.player.rolling = false
    this.player.rollTimer = 0
    this.police.visible = true
    this.dog.visible = true
    this.police.position.set(1.85, 0, this.chaseGap)
    this.dog.position.set(-1.7, 0, this.chaseGap - 1.3)
    this.police.rotation.set(0, 0, 0)
    this.dog.rotation.set(0, 0, 0)
    this.camera.position.copy(this.cameraBase)
    this.lookTarget.set(0, 0.6, -9)
    this._beginRun()
  }

  _spawnObstacle(type, laneIndexes, length = 22, palette = 0) {
    let group
    if (type === 'train') group = createTrain(laneIndexes, length, palette)
    else if (type === 'hurdle') group = createHurdle()
    else group = createBarrier()
    const z = -118 - (type === 'train' ? length / 2 : 0)
    group.position.set(type === 'train' ? group.userData.cx : LANE_X[laneIndexes[0]], 0, z)
    this.scene.add(group)
    let drift = 0
    if (type === 'train') {
      const pick = Math.random()
      if (pick < 0.24) drift = 3 + Math.random() * 4
      else if (pick < 0.48) drift = -(2 + Math.random() * 4)
    }
    const obstacle = {
      group,
      type,
      lanes: laneIndexes,
      z,
      prevZ: z,
      length: type === 'train' ? length : 1,
      top: group.userData.top,
      halfWidth: group.userData.halfWidth ?? 1.1,
      drift,
    }
    this.obstacles.push(obstacle)
    return obstacle
  }

  _spawnCoin(lane, z, height = 1.15) {
    const coin = this.coinPool.pop()
    if (!coin) return
    coin.visible = true
    coin.position.set(LANE_X[lane], height, z)
    this.activeCoins.push({ group: coin, x: LANE_X[lane], y: height })
  }

  _spawnMegaBoot() {
    if (!this.megaUnlocked || this.megaTimer > 0) return
    const lane = Math.floor(Math.random() * 3)
    const boot = createMegaBoot()
    boot.position.set(LANE_X[lane], 1.15, -96)
    this.scene.add(boot)
    this.megaBoots.push({ group: boot, lane, x: LANE_X[lane], phase: Math.random() * Math.PI * 2 })
    this.callbacks.onMegaBootSpawn?.()
  }

  _activateMega() {
    this.megaTimer = MEGA_DURATION
    this.airJumps = 1
    this.chasePressure = Math.min(1, this.chasePressure + 0.7)
    this.sound.power()
    this._burst(this.player.x, this.player.y + 0.4, 22, '#fde047')
    this.callbacks.onMegaUnlockActivated?.()
  }

  _spawnPattern() {
    const pick = (array) => array[Math.floor(Math.random() * array.length)]
    const freeLane = Math.floor(Math.random() * 3)
    const zone = -86 - Math.random() * 16
    const palette = Math.floor(Math.random() * 4)
    const roll = Math.random()

    if (roll < 0.34) {
      const lane = pick([0, 1, 2].filter((l) => l !== freeLane))
      this._spawnObstacle('train', [lane], 22 + Math.random() * 10, palette)
      const coinLane = pick([0, 1, 2].filter((l) => l !== lane))
      for (let i = 0; i < 7; i++) this._spawnCoin(coinLane, zone - i * 2.4)
    } else if (roll < 0.55) {
      const adjacent = freeLane === 0 ? [1, 2] : freeLane === 2 ? [0, 1] : pick([[0, 1], [1, 2]])
      this._spawnObstacle('train', adjacent, 26, palette)
      for (let i = 0; i < 9; i++) this._spawnCoin(freeLane, zone - i * 2.4)
    } else if (roll < 0.75) {
      const lanes = Math.random() > 0.5 ? [0, 1, 2] : [pick([0, 1, 2])]
      lanes.forEach((lane) => this._spawnObstacle('hurdle', [lane]))
      const lane = pick([0, 1, 2])
      for (let i = 0; i < 5; i++) this._spawnCoin(lane, zone - i * 2.4, 1.4 + Math.sin(i / 1.5) * 0.4)
    } else if (roll < 0.9) {
      const lane = pick([0, 1, 2])
      this._spawnObstacle('barrier', [lane])
      const coinLane = pick([0, 1, 2].filter((l) => l !== lane))
      for (let i = 0; i < 6; i++) this._spawnCoin(coinLane, zone - i * 2.4)
    } else {
      const lane = pick([0, 1, 2])
      for (let i = 0; i < 12; i++) this._spawnCoin(lane, zone - i * 2.2, 1.1 + Math.sin(i / 2) * 0.5)
    }
  }

  _burst(x, y, count, color) {
    let spawned = 0
    for (const particle of this.particles) {
      if (particle.life > 0) continue
      particle.mesh.visible = true
      particle.mesh.material.color.set(color)
      particle.mesh.position.set(x + (Math.random() - 0.5) * 0.4, y, Math.random() * 0.4)
      particle.mesh.scale.setScalar(0.6 + Math.random() * 0.8)
      particle.vx = (Math.random() - 0.5) * 4
      particle.vy = 2 + Math.random() * 3
      particle.vz = (Math.random() - 0.5) * 4
      particle.life = 0.6 + Math.random() * 0.3
      if (++spawned >= count) break
    }
  }

  _crash() {
    if (this.phase !== 'playing') return
    this.phase = 'crashing'
    this.crashTime = 0
    this.player.mode = 'fall'
    this.player.vy = 6.2
    this.player.grounded = false
    this.player.onTrain = null
    this.player.rolling = false
    this.megaTimer = 0
    this.megaAura.visible = false
    this.sound.crash()
    this.sound.siren()
    this._burst(this.player.x, 1.1, 18, '#fca5a5')
    this.cameraTween = {
      t: 0,
      duration: 0.8,
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(8.2, 3.7, 6.4),
      fromTarget: this.lookTarget.clone(),
      toTarget: new THREE.Vector3(0, 1.1, 2.2),
    }
    this.callbacks.onPhaseChange?.(this.phase)
    this._emitHud()
  }

  _finishCrash() {
    this.phase = 'over'
    const finalScore = Math.floor(this.score)
    const best = Math.max(this.best, finalScore)
    this.best = best
    this.callbacks.onGameOver?.({
      score: finalScore,
      coins: this.coins,
      best,
      unlockedMega: this.megaUnlocked,
    })
    this.callbacks.onPhaseChange?.(this.phase)
    this._emitHud()
  }

  _emitHud() {
    const proximity = clamp(1 - (this.chaseGap - 2) / 6, 0, 1)
    this.callbacks.onHud?.({
      score: Math.floor(this.score),
      coins: this.coins,
      best: this.best,
      distance: Math.floor(this.distance),
      level: Math.floor((this.speed - 18) / 2.6) + 1,
      proximity,
      mega: this.megaTimer > 0 ? clamp(this.megaTimer / MEGA_DURATION, 0, 1) : 0,
      megaSeconds: Math.ceil(Math.max(0, this.megaTimer)),
      unlocked: this.megaUnlocked,
      totalCoins: this.totalCoins,
    })
  }

  _updateWorld(dt) {
    const dz = this.speed * dt
    this.distance += dz
    this.score += dz * 1.35
    if (this.megaTimer > 0) this.megaTimer = Math.max(0, this.megaTimer - dt)

    this.track.moving.position.z = (this.track.moving.position.z + dz) % this.track.period
    for (const tile of this.scenery) {
      tile.position.z += dz
      if (tile.position.z > 100) tile.position.z -= 300
    }

    this.spawnDistance -= dz
    if (this.spawnDistance <= 0) {
      this._spawnPattern()
      this.spawnDistance = 28 + Math.random() * 22 - Math.min(8, this.distance / 450)
    }

    if (this.megaUnlocked && this.megaTimer <= 0 && this.distance > this.nextMegaDistance) {
      this._spawnMegaBoot()
      this.nextMegaDistance = this.distance + 520 + Math.random() * 260
    }

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obstacle = this.obstacles[i]
      obstacle.prevZ = obstacle.z
      obstacle.z += (this.speed + (obstacle.drift || 0)) * dt
      obstacle.group.position.z = obstacle.z
      if (obstacle.z - obstacle.length / 2 > 22) {
        this.scene.remove(obstacle.group)
        this.obstacles.splice(i, 1)
      }
    }

    for (let i = this.activeCoins.length - 1; i >= 0; i--) {
      const coin = this.activeCoins[i]
      coin.group.position.z += dz
      coin.group.rotation.y += dt * 4.5
      const dx = Math.abs(coin.group.position.x - this.player.x)
      const dy = Math.abs(coin.y - (this.player.y + 1.15))
      if (Math.abs(coin.group.position.z) < 0.75 && dx < 0.72 && dy < 1.05) {
        this.coins += 1
        this.score += 25
        this.sound.coin()
        this._burst(coin.group.position.x, coin.y, 4, '#fde68a')
        coin.group.visible = false
        this.coinPool.push(coin.group)
        this.activeCoins.splice(i, 1)
      } else if (coin.group.position.z > 18) {
        coin.group.visible = false
        this.coinPool.push(coin.group)
        this.activeCoins.splice(i, 1)
      }
    }

    for (let i = this.megaBoots.length - 1; i >= 0; i--) {
      const boot = this.megaBoots[i]
      boot.group.position.z += dz
      boot.group.position.y = 1.15 + Math.sin(this.time * 3 + boot.phase) * 0.12
      boot.group.rotation.y += dt * 2.4
      const data = boot.group.userData
      data.ring.rotation.z += dt * 1.7
      data.ring2.rotation.z -= dt * 1.4
      const dx = Math.abs(boot.group.position.x - this.player.x)
      if (Math.abs(boot.group.position.z) < 0.95 && dx < 0.85) {
        this._activateMega()
        this.scene.remove(boot.group)
        this.megaBoots.splice(i, 1)
      } else if (boot.group.position.z > 16) {
        this.scene.remove(boot.group)
        this.megaBoots.splice(i, 1)
      }
    }
  }

  _checkCollisions() {
    const p = this.player
    for (const obstacle of this.obstacles) {
      const nearEdge = obstacle.z + obstacle.length / 2
      const farEdge = obstacle.z - obstacle.length / 2
      const inLanes = obstacle.lanes.some((lane) => Math.abs(p.x - LANE_X[lane]) < 1.02)
      const overlapped = nearEdge > -0.7 && farEdge < 0.7
      const nearCrossed = obstacle.prevZ + obstacle.length / 2 < 0.45 && nearEdge >= 0.45

      if (obstacle.type === 'train') {
        if (p.onTrain === obstacle) {
          if (!inLanes || farEdge > 0.75) {
            p.onTrain = null
            p.grounded = false
            p.vy = -0.6
          } else {
            p.y = obstacle.top
            p.vy = 0
            p.grounded = true
          }
          continue
        }
        if (!inLanes || !overlapped) continue
        if (p.y > obstacle.top + 0.55) continue
        if (p.y >= obstacle.top - 0.78) {
          p.y = obstacle.top
          p.vy = 0
          p.grounded = true
          p.onTrain = obstacle
          this.chasePressure = Math.max(0, this.chasePressure - 0.1)
          this._burst(p.x, p.y, 5, '#e0f2fe')
        } else {
          this._crash()
          return
        }
      } else if (obstacle.type === 'hurdle') {
        if (inLanes && overlapped && p.y < 0.82) {
          this._crash()
          return
        }
        if (inLanes && nearCrossed) this.chasePressure = Math.min(1, this.chasePressure + 0.3)
      } else {
        if (inLanes && overlapped && !p.rolling && p.y < 2.25) {
          this._crash()
          return
        }
        if (inLanes && nearCrossed) this.chasePressure = Math.min(1, this.chasePressure + 0.3)
      }
    }
  }

  _updatePlayer(dt) {
    const p = this.player
    const targetX = LANE_X[p.lane]
    p.x += (targetX - p.x) * Math.min(1, dt * 11)

    if (p.rolling) {
      p.rollTimer -= dt
      if (p.rollTimer <= 0) p.rolling = false
    }

    if (!p.onTrain && p.mode !== 'fall') {
      p.vy -= GRAVITY * dt
      p.y += p.vy * dt
      if (p.y <= 0) {
        p.y = 0
        p.vy = 0
        p.grounded = true
      }
    } else if (p.mode === 'fall') {
      p.vy -= GRAVITY * dt
      p.y = Math.max(0, p.y + p.vy * dt)
    }

    if (p.grounded) this.airJumps = this.megaTimer > 0 ? Math.max(this.airJumps, 1) : 0

    p.group.position.x = p.x
    p.group.userData.rig.position.y = p.y

    if (p.mode === 'fall') {
      animateCharacter(p.group, this.time, 1, 'fall')
    } else {
      animateCharacter(p.group, this.time, 1, p.rolling ? 'roll' : p.y > 0.08 ? 'jump' : 'run')
    }
    if (p.group.userData.shadow) {
      p.group.userData.shadow.material.opacity = clamp(0.32 - p.y * 0.05, 0.07, 0.32)
    }

    this.megaAura.visible = this.megaTimer > 0 && p.mode !== 'fall'
    if (this.megaAura.visible) {
      this.megaAura.position.set(p.x, p.y + 0.14, 0)
      this.megaAura.rotation.y += dt * 4
      this.megaAura.scale.setScalar(1 + Math.sin(this.time * 9) * 0.08)
      if (Math.random() < dt * 9) this._burst(p.x, p.y + 0.15, 1, '#fde047')
    }

    if (this.megaTimer <= 0) this.airJumps = 0
  }

  _updateChase(dt) {
    this.chasePressure *= Math.exp(-0.22 * dt)
    const closing = this.phase === 'crashing' || this.phase === 'over'
    const baseGap = 7.4 - (this.megaUnlocked ? 0.45 : 0) - (this.megaTimer > 0 ? 0.7 : 0)
    const targetGap = closing ? 1.9 : Math.max(3.4, baseGap - this.chasePressure * 3.2)
    const rate = this.phase === 'playing' ? 1.5 : 2.6
    this.chaseGap += (targetGap - this.chaseGap) * Math.min(1, dt * rate)
    const sway = Math.sin(this.time * 8) * 0.12

    this.police.position.x += ((closing ? 2.35 : 1.85 + sway) - this.police.position.x) * Math.min(1, dt * 5)
    this.dog.position.x += ((closing ? -2.35 : -1.7 - sway * 0.6) - this.dog.position.x) * Math.min(1, dt * 5)
    this.police.position.z = this.chaseGap
    this.dog.position.z = this.chaseGap - 1.35

    const animationSpeed = closing ? 1.7 : 1 + this.chasePressure * 0.4 + (this.megaTimer > 0 ? 0.3 : 0)
    animateCharacter(this.police, this.time * animationSpeed, 1)
    animateDog(this.dog, this.time * animationSpeed, 1)
  }

  _updateParticles(dt) {
    for (const particle of this.particles) {
      if (particle.life <= 0) continue
      particle.life -= dt
      if (particle.life <= 0) {
        particle.mesh.visible = false
        continue
      }
      particle.vy -= 9 * dt
      particle.mesh.position.x += particle.vx * dt
      particle.mesh.position.y += particle.vy * dt
      particle.mesh.position.z += particle.vz * dt
      particle.mesh.rotation.x += dt * 6
      particle.mesh.rotation.y += dt * 8
      particle.mesh.material.opacity = clamp(particle.life * 2, 0, 1)
    }
  }

  _updateCamera(dt) {
    if (this.cameraTween) {
      const tween = this.cameraTween
      tween.t = Math.min(1, tween.t + dt / tween.duration)
      const t = ease(tween.t)
      this.camera.position.lerpVectors(tween.fromPos, tween.toPos, t)
      this.lookTarget.lerpVectors(tween.fromTarget, tween.toTarget, t)
      if (tween.t >= 1) this.cameraTween = null
    } else if (this.phase === 'playing') {
      this.camera.position.x += (this.player.x * 0.3 - this.camera.position.x) * Math.min(1, dt * 3)
      this.camera.position.y += (5.7 - this.camera.position.y) * Math.min(1, dt * 3)
      this.camera.position.z += (13.8 - this.camera.position.z) * Math.min(1, dt * 3)
      this.lookTarget.x += (this.player.x * 0.25 - this.lookTarget.x) * Math.min(1, dt * 3)
    }

    if (this.phase === 'crashing' && this.crashTime < 0.45) {
      const amount = 0.22 * (1 - this.crashTime / 0.45)
      this.camera.position.x += (Math.random() - 0.5) * amount
      this.camera.position.y += (Math.random() - 0.5) * amount
    }
    this.camera.lookAt(this.lookTarget)
  }

  _loop(now) {
    this.raf = requestAnimationFrame(this._loop)
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000 || 0)
    this.lastFrame = now
    this.time += dt

    if (this.phase === 'intro') {
      this._updateIntro(dt)
      this._updateParticles(dt)
      this.renderer.render(this.scene, this.camera)
      return
    }

    if (this.phase === 'playing' || this.phase === 'crashing' || this.phase === 'ready') {
      if (this.phase === 'playing') {
        const ramp = this.megaUnlocked ? 235 : 265
        const cap = this.megaUnlocked ? 40 : 35
        const boost = this.megaTimer > 0 ? 1.18 : 1
        this.speed = Math.min(cap, (18 + this.distance / ramp) * boost)
        this._updateWorld(dt)
        this._checkCollisions()
        this._updatePlayer(dt)
        this.hudTimer += dt
        if (this.hudTimer > 0.1) {
          this.hudTimer = 0
          this._emitHud()
        }
      } else if (this.phase === 'crashing') {
        this.crashTime += dt
        this.speed *= Math.exp(-3.2 * dt)
        this._updateWorld(dt)
        this._updatePlayer(dt)
        if (this.crashTime > 1.9) this._finishCrash()
      } else {
        this._updatePlayer(dt)
      }
      this._updateChase(dt)
      this._updateParticles(dt)
      this._updateCamera(dt)
    }

    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    window.removeEventListener('resize', this.resize)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    this.canvas.removeEventListener('pointerup', this.onPointerUp)
    this.canvas.removeEventListener('contextmenu', this.onContextMenu)
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.renderer.dispose()
  }
}
