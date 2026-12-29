/* 路地の景色と、コマ・破片の見た目 */
;(function () {
  const { S, NV, MAT, isAxis } = BB_TOPS,
    { bowl } = BB_SIM,
    CFG = BB_CFG,
    R0 = CFG.ring[0]
  const TAU = Math.PI * 2,
    rnd = (a = 1, b = 0) => b + Math.random() * (a - b),
    $ = (i) => document.getElementById(i)
  function make() {
    const T = THREE,
      gl = new T.WebGLRenderer({ canvas: $('cv'), antialias: true })
    gl.setPixelRatio(Math.min(devicePixelRatio, 2))
    gl.shadowMap.enabled = true
    gl.shadowMap.type = T.PCFSoftShadowMap
    const sc = new T.Scene(),
      GROUND = '#ffc61a'
    sc.background = new T.Color('#ffc61a')
    const cam = new T.PerspectiveCamera(38, 1, 0.5, 200)
    const hemi = new T.HemisphereLight('#ffffff', '#ffb060', 1.9)
    sc.add(hemi)
    const sun = new T.DirectionalLight('#fff4dc', 2.5)
    sun.position.set(-9, 20, 8)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, far: 50 })
    sun.shadow.bias = -0.0006
    sun.shadow.normalBias = 0.03
    sc.add(sun)
    const BOX = new T.BoxGeometry(1, 1, 1),
      LAM = () => new T.MeshLambertMaterial(),
      M4 = new T.Matrix4(),
      Q = new T.Quaternion(),
      V = new T.Vector3(),
      V2 = new T.Vector3(),
      C = new T.Color(),
      EU = new T.Euler()
    const boxes = (list, par = sc) => {
      const m = new T.InstancedMesh(BOX, LAM(), list.length)
      list.forEach(([x, y, z, w, h, d, c], i) => {
        m.setMatrixAt(i, M4.compose(V.set(x, y, z), Q.identity(), V2.set(w, h, d)))
        m.setColorAt(i, C.set(c))
      })
      m.castShadow = m.receiveShadow = true
      par.add(m)
      return m
    }
    let alley
    /* 路地 */
    {
      const g = [],
        GY = -5.6
      g.push([0, GY - 0.5, 0, 160, 1, 160, '#ffc61a'])
      for (let i = 0; i < 70; i++) {
        const x = Math.round(rnd(22, -22)),
          z = Math.round(rnd(16, -22))
        g.push([x, GY + 0.01, z, rnd(2.4, 0.8), 0.06, rnd(2.4, 0.8), i % 3 ? '#f7b400' : '#ffd84f'])
      }
      for (let y = 0; y < 5; y++)
        for (let a = 0; a < 20; a++) {
          const t = (a / 20) * TAU,
            r = 3.7 + (y === 2 ? 0.25 : y === 1 || y === 3 ? 0.15 : 0)
          g.push([
            Math.cos(t) * r,
            GY + 0.5 + y * 0.95,
            Math.sin(t) * r,
            1.15,
            0.95,
            1.15,
            y === 1 || y === 3 ? '#17132b' : a % 2 ? '#c96a2b' : '#b55a20',
          ])
        }
      const crate = (x, z, y = 0, c = '#e8302a') => {
        const b = GY + y
        g.push([x, b + 1.1, z, 2.6, 2.2, 2.6, c])
        for (const s of [0.35, 1.1, 1.85]) g.push([x, b + s, z, 2.75, 0.35, 2.75, '#fff'])
      }
      crate(-13, -9)
      crate(-13.2, -9, 2.2, '#2146d6')
      crate(-16.2, -8)
      crate(14, -10, 0, '#2146d6')
      crate(17, -9)
      for (let i = 0; i < 4; i++) {
        const x = 11.7 + i * 0.95,
          z = -6.6
        g.push(
          [x, GY + 0.7, z, 0.6, 1.4, 0.6, '#5fd3e0'],
          [x, GY + 1.7, z, 0.38, 0.7, 0.38, '#8fe6ee'],
          [x, GY + 2.15, z, 0.46, 0.25, 0.46, '#fff'],
        )
      }
      /* ねこ */
      const cx = -11,
        cz = 5
      g.push(
        [cx, GY + 0.8, cz, 1.3, 1.2, 2.2, '#fff'],
        [cx, GY + 1.8, cz + 1.1, 1.5, 1.3, 1.2, '#fff'],
        [cx - 0.5, GY + 2.6, cz + 1.1, 0.4, 0.45, 0.4, '#17132b'],
        [cx + 0.5, GY + 2.6, cz + 1.1, 0.4, 0.45, 0.4, '#ff8a2b'],
        [cx + 0.77, GY + 1.95, cz + 1.4, 0.06, 0.25, 0.22, '#17132b'],
        [cx, GY + 1.5, cz - 1.1, 1.32, 0.5, 0.6, '#ff8a2b'],
        [cx, GY + 2, cz - 1.5, 0.3, 2, 0.3, '#17132b'],
      )
      alley = boxes(g)
    }
    /* 見物の子どもたち */
    const kids = [
      [-2.55, '#fff', '#17132b', '#ffcf9e'],
      [-2.02, '#2146d6', '#5b2c14', '#e8a873'],
      [-1.55, '#ff6fae', '#17132b', '#ffd8b0'],
      [-1.08, '#35c08a', '#e8302a', '#ffcf9e'],
      [-0.58, '#e8302a', '#3a2010', '#c98350'],
    ].map(([a, sh, hr, sk], i) => {
      const g = new T.Group(),
        r = 10.1
      g.position.set(Math.cos(a) * r, -5.6, Math.sin(a) * r)
      g.rotation.y = -a - Math.PI / 2
      const y = (i % 2) * 0.5
      boxes(
        [
          [0, 2.1 + y / 2, 0, 2, 2.6 + y, 1.3, sh],
          [-0.5, 0.4, 0, 0.7, 0.9, 0.8, '#17132b'],
          [0.5, 0.4, 0, 0.7, 0.9, 0.8, '#17132b'],
          [0, 4.5 + y, 0, 2.2, 2, 1.9, sk],
          [0, 5.6 + y, 0, 2.4, 0.6, 2.1, hr],
          [0, 4.7 + y, -0.95, 2.4, 1.6, 0.3, hr],
          [-0.5, 4.5 + y, 0.97, 0.3, 0.45, 0.08, '#17132b'],
          [0.5, 4.5 + y, 0.97, 0.3, 0.45, 0.08, '#17132b'],
          [0, 3.95 + y, 0.97, 0.5, 0.2, 0.08, '#e8302a'],
          [-1.25, 2.6 + y, 0.5, 0.5, 0.6, 1.7, sk],
          [1.25, 2.6 + y, 0.5, 0.5, 0.6, 1.7, sk],
        ],
        g,
      )
      sc.add(g)
      g.userData = { p: rnd(TAU), b: 0 }
      return g
    })
    /* 床 */
    const CELL = 0.5,
      dish = []
    for (let x = -14; x <= 14; x++)
      for (let z = -14; z <= 14; z++) {
        const d = Math.hypot(x, z) * CELL
        if (d <= R0 + 0.12) dish.push({ x: x * CELL, z: z * CELL, d, k: (x + z) & 1 })
      }
    const dm = new T.InstancedMesh(BOX, LAM(), dish.length)
    dm.castShadow = dm.receiveShadow = true
    dm.frustumCulled = false
    sc.add(dm)
    const dcol = (c) =>
      c.d > 6.5
        ? c.k
          ? '#e8302a'
          : '#fff'
        : c.d > 4.2 && c.d < 4.75
          ? '#fff'
          : c.d < 0.8
            ? '#ffc61a'
            : c.k
              ? '#2146d6'
              : '#2b54ea'
    function resetDish() {
      for (const c of dish) {
        c.y = 0
        c.v = 0
        c.f = -1
      }
      drawDish(0, true)
    }
    function drawDish(dt, all, warn) {
      let ch = all
      for (let i = 0; i < dish.length; i++) {
        const c = dish[i]
        if (c.f >= 0 && c.y > -40) {
          c.f -= dt
          if (c.f < 0) {
            c.f = 0
            c.v -= 22 * dt
            c.y += c.v * dt
          }
          ch = true
        }
        const top = Math.round(bowl(c.d) * 8) / 8
        dm.setMatrixAt(i, M4.makeScale(CELL * 0.98, 0.9, CELL * 0.98).setPosition(c.x, top - 0.45 + c.y, c.z))
        dm.setColorAt(i, C.set(warn && c.f < 0 && c.d > warn ? '#ff9d2e' : dcol(c)))
      }
      dm.instanceMatrix.needsUpdate = true
      dm.instanceColor.needsUpdate = true
    }
    /* コマの見た目 */
    class View {
      constructor(ring) {
        this.g = new T.Group()
        this.sp = new T.Group()
        this.g.add(this.sp)
        this.m = new T.InstancedMesh(BOX, LAM(), NV + 2)
        this.m.castShadow = true
        this.m.receiveShadow = true
        this.m.frustumCulled = false
        this.sp.add(this.m)
        sc.add(this.g)
        this.r = new T.Mesh(
          new T.RingGeometry(1, 1.13, 4, 1),
          new T.MeshBasicMaterial({ color: ring, transparent: true, opacity: 0.95, depthWrite: false }),
        )
        this.r.geometry = new T.RingGeometry(0.9, 1, 40)
        this.r.rotation.x = -Math.PI / 2
        sc.add(this.r)
      }
      build(c, col, tint) {
        let n = 0
        const put = (x, y, z, w, h, c) => {
          this.m.setMatrixAt(n, M4.makeScale(w, h, w).setPosition(x, y, z))
          this.m.setColorAt(n++, c)
        }
        put(0, 0.09, 0, 0.12, 0.2, C.set('#17132b'))
        put(0, 0.25, 0, 0.26, 0.18, C.set('#93a2b8'))
        for (let i = 0; i < NV; i++) {
          const m = c[i]
          if (!+m) continue
          const x = (i % 9) - 4,
            z = (((i / 9) | 0) % 9) - 4,
            y = (i / 81) | 0
          C.set(+m === 1 ? col : MAT[+m].c)
          C.multiplyScalar(isAxis(i) ? 1.1 : (x + z + y) & 1 ? 1 : 0.88)
          if (tint) tint(i, C)
          put(x * S, 0.34 + (y + 0.5) * S, z * S, S * 0.95, S * 0.95, C)
        }
        this.m.count = n
        this.m.instanceMatrix.needsUpdate = true
        this.m.instanceColor.needsUpdate = true
      }
      /* t は記録から読んだ姿勢。ph の方角へ th だけ傾く */
      pose(t) {
        this.g.position.set(t.x, t.y + 0.02, t.z)
        this.g.rotation.set(Math.sin(t.ph) * t.th, 0, -Math.cos(t.ph) * t.th)
        this.sp.rotation.y = -t.a
        this.r.visible = !t.out
        const q = t.rad * 1.12
        this.r.scale.set(q, q, 1)
        this.r.position.set(
          t.x,
          Math.max(bowl(Math.hypot(t.x, t.z)), bowl(Math.hypot(t.x, t.z) + t.rad)) + 0.09,
          t.z,
        )
      }
      show(v) {
        this.g.visible = v
        if (!v) this.r.visible = false
      }
    }
    /* 破片と火花 */
    const PN = 220,
      parts = [],
      pm = new T.InstancedMesh(BOX, LAM(), PN)
    pm.frustumCulled = false
    pm.castShadow = true
    pm.count = 0
    sc.add(pm)
    pm.setColorAt(0, C.set('#fff'))
    const puff = (x, y, z, s, c, v, l, k) => {
      if (parts.length >= PN) parts.shift()
      parts.push({ x, y, z, s, c, vx: v[0], vy: v[1], vz: v[2], l, k, a: rnd(6) })
    }
    function drawParts(dt, R) {
      for (let i = parts.length; i--;) {
        const p = parts[i]
        p.l -= dt
        if (p.l < 0) {
          parts.splice(i, 1)
          continue
        }
        p.vy -= (p.k ? 18 : 9) * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.z += p.vz * dt
        p.a += dt * 8
        const r = Math.hypot(p.x, p.z),
          fl = (r < R ? bowl(r) : -5.6) + p.s / 2
        if (p.y < fl && p.y > fl - 1.2 && p.vy < 0) {
          p.y = fl
          p.vy *= -0.4
          p.vx *= 0.7
          p.vz *= 0.7
        }
      }
      pm.count = parts.length
      parts.forEach((p, i) => {
        const s = p.s * Math.min(1, p.l * 3)
        pm.setMatrixAt(
          i,
          M4.compose(V.set(p.x, p.y, p.z), Q.setFromEuler(EU.set(p.a, p.a * 0.7, 0)), V2.set(s, s, s)),
        )
        pm.setColorAt(i, C.set(p.c))
      })
      pm.instanceMatrix.needsUpdate = true
      pm.instanceColor.needsUpdate = true
    }
    /* 狙いの矢印 */
    const arrow = new T.Group()
    for (let i = 0; i < 7; i++) {
      const m = new T.Mesh(BOX, new T.MeshBasicMaterial({ color: i % 2 ? '#ffc61a' : '#ffffff' }))
      m.position.set(0, 0.5, -1.8 - i * 0.55)
      m.scale.set(i === 6 ? 0.6 : 0.3, 0.12, 0.34)
      arrow.add(m)
    }
    sc.add(arrow)
    arrow.visible = false

    return {
      T,
      dm,
      alley,
      gl,
      sc,
      cam,
      hemi,
      sun,
      GROUND,
      kids,
      resetDish,
      drawDish,
      dish,
      View,
      puff,
      parts,
      drawParts,
      arrow,
    }
  }
  window.BB_SCENE = { make }
})()
