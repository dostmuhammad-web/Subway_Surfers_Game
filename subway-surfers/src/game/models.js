import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const geoCache = new Map()
const matCache = new Map()

export function boxGeo(w, h, d, r = 0.05) {
  const key = `b:${w}:${h}:${d}:${r}`
  if (!geoCache.has(key)) geoCache.set(key, new RoundedBoxGeometry(w, h, d, 2, r))
  return geoCache.get(key)
}

export function ballGeo(r, segments = 14) {
  const key = `s:${r}:${segments}`
  if (!geoCache.has(key)) geoCache.set(key, new THREE.SphereGeometry(r, segments, Math.max(8, segments - 4)))
  return geoCache.get(key)
}

export function tubeGeo(radius, height, segments = 12) {
  const key = `c:${radius}:${height}:${segments}`
  if (!geoCache.has(key)) geoCache.set(key, new THREE.CylinderGeometry(radius, radius, height, segments))
  return geoCache.get(key)
}

export function mat(color, opts = {}) {
  const key = `m:${color}:${JSON.stringify(opts)}`
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.04, ...opts }))
  }
  return matCache.get(key)
}

function put(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function shadowFor(root, radius = 0.55) {
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 20),
    new THREE.MeshBasicMaterial({ color: 0x0a1020, transparent: true, opacity: 0.3, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.035
  root.add(shadow)
  return shadow
}

export function createCharacter({ hoodie, pants, cap, skin = '#ffc99c', police = false, sprayCan = false }) {
  const root = new THREE.Group()
  const rig = new THREE.Group()
  root.add(rig)

  const cloth = mat(hoodie)
  const clothDark = mat(hoodie, { color: new THREE.Color(hoodie).multiplyScalar(0.72) })
  const legMat = mat(pants)
  const skinMat = mat(skin)
  const shoeMat = mat('#f8fafc')
  const capMat = mat(cap)
  const dark = mat('#141a2b')

  const torso = put(rig, boxGeo(0.66, 0.74, 0.4, 0.15), cloth, 0, 1.17, 0)
  put(rig, boxGeo(0.68, 0.18, 0.42, 0.08), clothDark, 0, 0.82, 0)
  put(rig, boxGeo(0.46, 0.34, 0.22, 0.1), mat(police ? '#1e293b' : '#fb923c'), 0, 1.2, 0.27)

  const neck = put(rig, tubeGeo(0.1, 0.16), skinMat, 0, 1.6, 0)
  neck.rotation.x = 0.1
  const head = new THREE.Group()
  head.position.set(0, 1.85, 0)
  rig.add(head)
  put(head, ballGeo(0.27), skinMat)
  put(head, boxGeo(0.5, 0.17, 0.16, 0.06), capMat, 0, 0.18, -0.05)
  put(head, boxGeo(0.44, 0.06, 0.3, 0.03), capMat, 0, 0.11, -0.25)
  put(head, ballGeo(0.035, 8), dark, -0.1, 0.01, -0.25)
  put(head, ballGeo(0.035, 8), dark, 0.1, 0.01, -0.25)
  if (police) {
    put(head, boxGeo(0.32, 0.07, 0.05, 0.02), mat('#0f172a', { roughness: 0.2 }), 0, 0.02, -0.275)
    put(head, boxGeo(0.14, 0.05, 0.04, 0.02), mat('#facc15', { metalness: 0.5, roughness: 0.3 }), 0, 0.23, -0.24)
    put(head, boxGeo(0.2, 0.05, 0.05, 0.02), mat('#3f2a1d'), 0, -0.12, -0.25)
  } else {
    put(head, boxGeo(0.3, 0.08, 0.18, 0.04), mat('#111827'), 0, 0.32, 0.02)
  }

  const arms = []
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group()
    pivot.position.set(side * 0.44, 1.44, 0)
    rig.add(pivot)
    put(pivot, tubeGeo(0.105, 0.52), cloth, 0, -0.26, 0)
    put(pivot, ballGeo(0.12), skinMat, 0, -0.55, 0)
    if (police && side === 1) {
      const baton = put(pivot, tubeGeo(0.035, 0.42), mat('#1c1917'), 0.02, -0.82, -0.02)
      baton.rotation.z = 0.22
    }
    arms.push(pivot)
  }

  const legs = []
  const shoes = []
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group()
    pivot.position.set(side * 0.18, 0.78, 0)
    rig.add(pivot)
    put(pivot, tubeGeo(0.13, 0.62), legMat, 0, -0.3, 0)
    shoes.push(put(pivot, boxGeo(0.24, 0.15, 0.4, 0.06), shoeMat, 0, -0.65, -0.09))
    legs.push(pivot)
  }

  let spray = null
  if (sprayCan) {
    spray = new THREE.Group()
    const body = put(spray, tubeGeo(0.085, 0.32, 10), mat('#e2e8f0', { metalness: 0.65, roughness: 0.28 }), 0, 0, 0)
    body.rotation.x = 0.2
    put(spray, tubeGeo(0.05, 0.09, 8), mat('#22d3ee', { metalness: 0.4 }), 0, 0.2, 0.02)
    put(spray, tubeGeo(0.03, 0.06, 8), mat('#111827'), 0, 0.27, 0.04)
    put(spray, boxGeo(0.16, 0.14, 0.02, 0.01), mat('#f43f5e'), 0, -0.02, -0.086)
    spray.position.set(0, -0.62, -0.12)
    spray.rotation.z = 0.25
    spray.visible = false
    arms[1].add(spray)
  }

  const shadow = shadowFor(root, police ? 0.65 : 0.55)
  root.userData = { rig, head, arms, legs, shoes, torso, shadow, police, spray }
  return root
}

export function createRunner() {
  return createCharacter({ hoodie: '#22d3ee', pants: '#f97316', cap: '#a855f7', sprayCan: true })
}

export function createPolice() {
  const root = createCharacter({ hoodie: '#1d4ed8', pants: '#172554', cap: '#0f172a', police: true })
  root.scale.setScalar(1.06)
  return root
}

export function createDog() {
  const root = new THREE.Group()
  const rig = new THREE.Group()
  root.add(rig)
  const fur = mat('#c2742e')
  const darkFur = mat('#3b2418')
  const collar = mat('#2563eb', { emissive: '#1d4ed8', emissiveIntensity: 0.5 })

  put(rig, boxGeo(0.44, 0.44, 0.92, 0.19), fur, 0, 0.66, 0)
  put(rig, boxGeo(0.46, 0.22, 0.62, 0.1), darkFur, 0, 0.85, 0.1)
  const head = new THREE.Group()
  head.position.set(0, 0.9, -0.58)
  rig.add(head)
  put(head, ballGeo(0.26), fur)
  put(head, boxGeo(0.24, 0.16, 0.3, 0.07), darkFur, 0, -0.08, -0.24)
  put(head, ballGeo(0.07, 8), mat('#0b1120'), 0, -0.05, -0.38)
  put(head, ballGeo(0.045, 8), mat('#0b1120'), -0.13, 0.06, -0.22)
  put(head, ballGeo(0.045, 8), mat('#0b1120'), 0.13, 0.06, -0.22)
  for (const side of [-1, 1]) {
    const ear = put(head, boxGeo(0.11, 0.22, 0.09, 0.03), darkFur, side * 0.16, 0.27, 0.03)
    ear.rotation.z = side * 0.2
  }
  put(rig, tubeGeo(0.235, 0.1), collar, 0, 0.76, -0.42).rotation.x = Math.PI / 2
  put(rig, boxGeo(0.1, 0.11, 0.05, 0.02), mat('#facc15', { metalness: 0.6 }), 0, 0.72, -0.51)

  const legs = []
  for (const x of [-0.17, 0.17]) {
    for (const z of [-0.32, 0.34]) {
      const pivot = new THREE.Group()
      pivot.position.set(x, 0.5, z)
      rig.add(pivot)
      put(pivot, tubeGeo(0.075, 0.42), z < 0 ? darkFur : fur, 0, -0.2, 0)
      put(pivot, boxGeo(0.14, 0.08, 0.18, 0.03), darkFur, 0, -0.43, -0.03)
      legs.push(pivot)
    }
  }
  const tail = new THREE.Group()
  tail.position.set(0, 0.78, 0.46)
  rig.add(tail)
  const tailMesh = put(tail, tubeGeo(0.07, 0.5), darkFur, 0, 0.2, 0)
  tailMesh.rotation.x = -0.6

  shadowFor(root, 0.55)
  root.userData = { rig, head, legs, tail }
  return root
}

export function animateCharacter(character, time, intensity = 1, mode = 'run') {
  const { rig, arms, legs, head, tail } = character.userData
  if (!rig) return
  const stride = Math.sin(time * 13)
  if (mode === 'roll') {
    rig.scale.y += (0.5 - rig.scale.y) * 0.25
    rig.rotation.x += (-0.55 - rig.rotation.x) * 0.25
    arms[0].rotation.x = -1.4
    arms[1].rotation.x = -1.4
    legs[0].rotation.x = 1.2
    legs[1].rotation.x = 1.2
  } else if (mode === 'jump') {
    rig.scale.y += (1 - rig.scale.y) * 0.25
    rig.rotation.x += (0 - rig.rotation.x) * 0.25
    arms[0].rotation.x = -1.2
    arms[1].rotation.x = -1.2
    legs[0].rotation.x = 0.65
    legs[1].rotation.x = -0.4
  } else if (mode === 'fall') {
    rig.scale.y += (1 - rig.scale.y) * 0.2
    rig.rotation.x += (1.9 - rig.rotation.x) * 0.12
    rig.rotation.z += (0.8 - rig.rotation.z) * 0.1
  } else {
    rig.scale.y += (1 - rig.scale.y) * 0.25
    rig.rotation.x += (0 - rig.rotation.x) * 0.25
    rig.rotation.z += (0 - rig.rotation.z) * 0.25
    arms[0].rotation.x = stride * 0.85 * intensity
    arms[1].rotation.x = -stride * 0.85 * intensity
    legs[0].rotation.x = -stride * 0.95 * intensity
    legs[1].rotation.x = stride * 0.95 * intensity
    rig.position.y = Math.abs(Math.sin(time * 13)) * 0.055 * intensity
  }
  if (head) head.rotation.z = Math.sin(time * 6.5) * 0.035
  if (tail) tail.rotation.z = Math.sin(time * 15) * 0.3
}

export function animateDog(dog, time, intensity = 1) {
  const { rig, legs, head, tail } = dog.userData
  const stride = Math.sin(time * 18)
  legs.forEach((leg, i) => {
    leg.rotation.x = (i === 0 || i === 3 ? stride : -stride) * 0.8 * intensity
  })
  rig.position.y = Math.abs(Math.sin(time * 18)) * 0.05 * intensity
  head.rotation.z = Math.sin(time * 9) * 0.08
  tail.rotation.z = Math.sin(time * 20) * 0.45
}

const trainPalettes = [
  { body: '#f8fafc', stripe: '#ef4444', accent: '#dc2626' },
  { body: '#e2e8f0', stripe: '#2563eb', accent: '#1d4ed8' },
  { body: '#fef3c7', stripe: '#f59e0b', accent: '#d97706' },
  { body: '#dcfce7', stripe: '#16a34a', accent: '#15803d' },
]

export function createTrain(laneIndexes, length, paletteIndex = 0) {
  const palette = trainPalettes[paletteIndex % trainPalettes.length]
  const xs = laneIndexes.map((lane) => (lane - 1) * 2.8)
  const cx = xs.reduce((sum, x) => sum + x, 0) / xs.length
  const width = laneIndexes.length * 2.8 - 0.35
  const root = new THREE.Group()
  const body = put(root, boxGeo(width, 2.42, length, 0.22), mat(palette.body), cx, 1.68, 0)
  put(root, boxGeo(width + 0.06, 0.22, length + 0.05, 0.06), mat('#334155'), cx, 0.48, 0)
  put(root, boxGeo(width + 0.02, 0.16, length - 0.6, 0.05), mat(palette.stripe), cx, 1.15, 0)
  put(root, boxGeo(width - 0.28, 0.16, length - 1.2, 0.05), mat('#cbd5e1'), cx, 2.94, 0)

  const glass = mat('#173b5e', { metalness: 0.35, roughness: 0.18, emissive: '#0b2540', emissiveIntensity: 0.4 })
  const frontZ = -length / 2 - 0.01
  put(root, boxGeo(width - 0.45, 0.72, 0.07, 0.1), glass, cx, 2.16, frontZ)
  put(root, boxGeo(0.75, 0.25, 0.07, 0.04), mat('#0f172a', { emissive: '#22d3ee', emissiveIntensity: 0.8 }), cx, 2.62, frontZ - 0.02)
  for (const side of [-1, 1]) {
    put(root, ballGeo(0.13, 10), mat('#fff7cc', { emissive: '#fde68a', emissiveIntensity: 1.2 }), cx + side * (width / 2 - 0.35), 0.95, frontZ - 0.05)
  }
  put(root, boxGeo(width - 0.3, 0.22, 0.12, 0.05), mat(palette.accent), cx, 0.72, frontZ)

  const slots = []
  for (let z = -length / 2 + 2.3; z < length / 2 - 1.5; z += 2.9) slots.push(z)
  const dummy = new THREE.Object3D()
  const windowInstances = new THREE.InstancedMesh(boxGeo(0.06, 0.62, 1.35, 0.04), glass, slots.length * 2)
  const doorInstances = new THREE.InstancedMesh(boxGeo(0.07, 1.1, 0.95, 0.04), mat(palette.accent), slots.length * 2)
  let instance = 0
  for (const side of [-1, 1]) {
    for (const z of slots) {
      dummy.position.set(cx + side * (width / 2 + 0.02), 2.02, z)
      dummy.updateMatrix()
      windowInstances.setMatrixAt(instance, dummy.matrix)
      dummy.position.set(cx + side * (width / 2 + 0.03), 1.55, z + 1.45)
      dummy.updateMatrix()
      doorInstances.setMatrixAt(instance, dummy.matrix)
      instance++
    }
  }
  windowInstances.instanceMatrix.needsUpdate = true
  doorInstances.instanceMatrix.needsUpdate = true
  root.add(windowInstances, doorInstances)

  for (const z of [-length / 2 + 4, 0, length / 2 - 4]) {
    for (const side of [-1, 1]) {
      const wheel = put(root, tubeGeo(0.28, 0.16, 12), mat('#111827'), cx + side * (width / 2 + 0.02), 0.3, z)
      wheel.rotation.z = Math.PI / 2
    }
  }
  body.receiveShadow = false
  root.userData = { top: 2.97, lanes: laneIndexes, length, halfWidth: width / 2, cx }
  return root
}

export function createHurdle() {
  const root = new THREE.Group()
  const yellow = mat('#facc15')
  const dark = mat('#1f2937')
  put(root, boxGeo(2.2, 0.16, 0.22, 0.04), dark, 0, 0.14, 0)
  put(root, boxGeo(2.1, 0.22, 0.2, 0.04), yellow, 0, 0.55, 0)
  put(root, boxGeo(0.16, 0.72, 0.16, 0.03), yellow, -0.95, 0.4, 0)
  put(root, boxGeo(0.16, 0.72, 0.16, 0.03), yellow, 0.95, 0.4, 0)
  root.userData = { top: 0.72, type: 'hurdle' }
  return root
}

export function createBarrier() {
  const root = new THREE.Group()
  const blue = mat('#2563eb')
  const white = mat('#f8fafc')
  put(root, boxGeo(0.16, 2.35, 0.18, 0.04), white, -1.05, 1.18, 0)
  put(root, boxGeo(0.16, 2.35, 0.18, 0.04), white, 1.05, 1.18, 0)
  put(root, boxGeo(2.3, 0.62, 0.22, 0.05), blue, 0, 2.02, 0)
  put(root, boxGeo(1.2, 0.22, 0.06, 0.03), mat('#facc15'), 0, 2.02, -0.14)
  root.userData = { top: 2.3, clearance: 1.6, type: 'barrier' }
  return root
}

export function createCoin() {
  const root = new THREE.Group()
  const coin = put(
    root,
    new THREE.TorusGeometry(0.25, 0.075, 8, 18),
    mat('#facc15', { metalness: 0.75, roughness: 0.25, emissive: '#b45309', emissiveIntensity: 0.25 }),
  )
  put(root, new THREE.CircleGeometry(0.19, 16), mat('#fde68a', { metalness: 0.6, side: THREE.DoubleSide }), 0, 0, 0.01)
  root.userData = { coin }
  return root
}

export function createMegaBoot() {
  const root = new THREE.Group()
  const gold = mat('#fbbf24', { metalness: 0.7, roughness: 0.25, emissive: '#b45309', emissiveIntensity: 0.45 })
  const glow = mat('#22d3ee', { emissive: '#22d3ee', emissiveIntensity: 1.2, metalness: 0.2, roughness: 0.4 })
  const boot = new THREE.Group()
  boot.position.y = 0.1
  put(boot, boxGeo(0.46, 0.62, 0.44, 0.14), gold, 0, 0.6, 0)
  put(boot, boxGeo(0.5, 0.24, 0.72, 0.1), gold, 0, 0.22, -0.12)
  put(boot, boxGeo(0.52, 0.12, 0.78, 0.06), glow, 0, 0.08, -0.12)
  put(boot, boxGeo(0.34, 0.1, 0.1, 0.03), glow, 0, 0.74, -0.18)
  for (const side of [-1, 1]) {
    const wing = put(boot, boxGeo(0.06, 0.34, 0.26, 0.04), glow, side * 0.27, 0.66, 0.16)
    wing.rotation.z = side * 0.5
  }
  root.add(boot)
  const ring = put(root, new THREE.TorusGeometry(0.6, 0.05, 8, 26), glow, 0, 0.5, 0)
  ring.rotation.x = Math.PI / 2
  const ring2 = put(root, new THREE.TorusGeometry(0.78, 0.03, 8, 26), gold, 0, 0.5, 0)
  ring2.rotation.x = Math.PI / 2
  root.userData = { boot, ring, ring2 }
  return root
}

function windowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 128, 128)
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = Math.random() > 0.55 ? '#1e3a5f' : '#7dd3fc'
      ctx.fillRect(8 + col * 30, 6 + row * 16, 20, 10)
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function billboardTexture(text, color) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 256, 128)
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath()
    ctx.moveTo(i, 128)
    ctx.lineTo(i + 22, 0)
    ctx.lineTo(i + 42, 0)
    ctx.lineTo(i + 20, 128)
    ctx.fill()
  }
  ctx.font = 'bold 62px Arial'
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 128, 66)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function createTrack() {
  const group = new THREE.Group()
  const outer = put(group, new THREE.PlaneGeometry(240, 520), mat('#42536d'), 0, -0.05, -160)
  outer.rotation.x = -Math.PI / 2
  const ground = put(group, new THREE.PlaneGeometry(9.6, 520), mat('#2b3449'), 0, 0, -160)
  ground.rotation.x = -Math.PI / 2

  for (const x of [-4.1, -1.4, 1.4, 4.1]) {
    put(group, boxGeo(0.1, 0.09, 520, 0.02), mat('#94a3b8', { metalness: 0.7, roughness: 0.35 }), x, 0.075, -160)
  }
  for (const side of [-1, 1]) {
    put(group, boxGeo(2.6, 0.28, 520, 0.04), mat('#68758a'), side * 5.6, 0.05, -160)
    put(group, boxGeo(0.3, 0.35, 520, 0.05), mat('#cbd5e1'), side * 7, 0.12, -160)
  }

  const moving = new THREE.Group()
  group.add(moving)
  const sleeperGeo = boxGeo(8.6, 0.09, 0.28, 0.02)
  const sleeperMat = mat('#3f4a5d')
  const sleepers = new THREE.InstancedMesh(sleeperGeo, sleeperMat, 120)
  const dummy = new THREE.Object3D()
  for (let i = 0; i < 120; i++) {
    dummy.position.set(0, 0.035, 22 - i * 1.5)
    dummy.updateMatrix()
    sleepers.setMatrixAt(i, dummy.matrix)
  }
  sleepers.instanceMatrix.needsUpdate = true
  moving.add(sleepers)

  const dashMat = mat('#fbbf24')
  const dashes = new THREE.InstancedMesh(boxGeo(0.09, 0.03, 0.9, 0.01), dashMat, 80)
  for (let i = 0; i < 80; i++) {
    dummy.position.set(-4.1, 0.13, 20 - i * 3)
    dummy.updateMatrix()
    dashes.setMatrixAt(i, dummy.matrix)
  }
  dashes.instanceMatrix.needsUpdate = true
  moving.add(dashes)

  return { group, moving, period: 1.5 }
}

export function createSceneryTile(index) {
  const tile = new THREE.Group()
  const windows = windowTexture()
  const buildingColors = ['#f97316', '#0ea5e9', '#8b5cf6', '#f43f5e', '#14b8a6', '#eab308']
  const foliage = [mat('#22c55e'), mat('#16a34a'), mat('#4ade80')]

  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const height = 7 + Math.random() * 17
      const width = 3.5 + Math.random() * 3.5
      const depth = 4 + Math.random() * 4
      const z = -i * 17 - Math.random() * 6
      const x = side * (9.5 + Math.random() * 8)
      const wallMat = mat(buildingColors[(i + index * 2 + (side + 1)) % buildingColors.length])
      const windowsMat = new THREE.MeshStandardMaterial({
        map: windows,
        color: wallMat.color,
        roughness: 0.85,
      })
      windows.repeat.set(2, Math.max(2, Math.round(height / 4)))
      const building = put(tile, new THREE.BoxGeometry(width, height, depth), windowsMat, x, height / 2, z)
      building.userData.baseColor = wallMat.color
      put(tile, boxGeo(width + 0.3, 0.4, depth + 0.3, 0.05), mat('#e2e8f0'), x, height, z)
      if (i % 2 === 0) {
        put(tile, boxGeo(0.12, 1.4, 0.12, 0.02), mat('#94a3b8', { metalness: 0.6 }), x, height + 0.9, z)
      }
    }
    for (let i = 0; i < 4; i++) {
      const z = -8 - i * 25
      const x = side * 6.6
      put(tile, tubeGeo(0.1, 4.4, 8), mat('#64748b', { metalness: 0.5 }), x, 2.2, z)
      put(tile, boxGeo(0.9, 0.1, 0.1, 0.02), mat('#64748b'), x - side * 0.4, 4.35, z)
      put(tile, ballGeo(0.22, 10), mat('#fef08a', { emissive: '#fde047', emissiveIntensity: 1.5 }), x - side * 0.8, 4.2, z)
    }
    for (let i = 0; i < 2; i++) {
      const z = -30 - i * 45
      const x = side * 6.3
      const sign = put(
        tile,
        boxGeo(3.2, 1.6, 0.14, 0.05),
        new THREE.MeshStandardMaterial({
          map: billboardTexture(i % 2 ? 'GO!' : 'SURF', i % 2 ? '#f43f5e' : '#7c3aed'),
          roughness: 0.7,
        }),
        x,
        4.2,
        z,
      )
      sign.rotation.y = side * 0.25
      put(tile, tubeGeo(0.07, 2.8, 8), mat('#94a3b8'), x, 1.4, z)
    }
    for (let i = 0; i < 4; i++) {
      const z = -14 - i * 24
      const x = side * 6.1
      put(tile, tubeGeo(0.14, 2.2, 8), mat('#7c4a24'), x, 1.1, z)
      const crown = put(tile, new THREE.ConeGeometry(1.05, 2.2, 8), foliage[i % 3], x, 2.9, z)
      crown.rotation.y = Math.random() * 3
    }
  }
  tile.position.z = -index * 100
  return tile
}

export function createSky() {
  const geometry = new THREE.SphereGeometry(400, 24, 16)
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color('#2b57c9') },
      middleColor: { value: new THREE.Color('#9b86e8') },
      bottomColor: { value: new THREE.Color('#ffc38a') },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 middleColor;
      uniform vec3 bottomColor;
      varying vec3 vPos;
      void main() {
        float h = normalize(vPos).y;
        vec3 color = mix(bottomColor, middleColor, smoothstep(-0.08, 0.35, h));
        color = mix(color, topColor, smoothstep(0.2, 0.9, h));
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  })
  const sky = new THREE.Mesh(geometry, material)
  sky.frustumCulled = false

  const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, depthWrite: false, fog: false })
  for (let i = 0; i < 14; i++) {
    const cloud = new THREE.Group()
    const puffs = 3 + Math.floor(Math.random() * 3)
    for (let p = 0; p < puffs; p++) {
      const puff = put(cloud, ballGeo(1 + Math.random() * 1.2, 10), cloudMat, p * 1.7 - puffs, Math.random() * 0.6, Math.random() * 1.4)
      puff.scale.y = 0.45
    }
    cloud.position.set((Math.random() - 0.5) * 260, 30 + Math.random() * 55, -120 - Math.random() * 200)
    sky.add(cloud)
  }
  return sky
}
