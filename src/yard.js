/* 組み立て場。操作は前作 BOXEL SHIP の造船所にならう:
   下のパレットで選び、3Dのコマの面を押して置く。ドラッグで回し、ホイールかピンチで寄る。
   設置・置換・削除、層別編集、範囲、透視、底から見る、対称、取り消しとやり直し */
;(function () {
  const $ = (i) => document.getElementById(i)
  const CFG = BB_CFG
  const { S, LV, NV, LIFT_OFF, MAT, DES, isAxis, linked, stats, within, ZONES, zoneOf, clip, SYMS } = BB_TOPS
  const { LIST, find, mount, swapLevels, clearLevel } = BB_PARTS
  const { soloLife, launchOmega } = BB_SIM
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
  const BASE_Y = 0.07 // 作業台に立てたときの軸先の高さ
  const cellOf = (i) => [(i % 9) - 4, (i / 81) | 0, (((i / 9) | 0) % 9) - 4]
  const inside = (x, y, z) => Math.abs(x) < 5 && Math.abs(z) < 5 && y >= 0 && y < LV
  const at = (x, y, z) => y * 81 + (z + 4) * 9 + x + 4
  const PAINT = [
    ['#ff6a3d', '朱'],
    ['#ffffff', '白'],
    ['#ff8fc4', '桃'],
    ['#35c08a', '緑'],
    ['#2fb7e8', '水色'],
    ['#8d6bff', '紫'],
  ]
  const SAMPLES = [
    ['maru', 'まる型'],
    ['toge', 'とげ型'],
    ['omo', 'おもり型'],
    ['hane', 'はね型'],
    ['tou', '塔型'],
  ]
  const TABS = [
    ['mat', '素材'],
    ['0', '内周'],
    ['1', '中周'],
    ['2', '外周'],
    ['span', 'またがる'],
  ]
  const MODES = [
    ['add', '設置'],
    ['swap', '置換'],
    ['erase', '削除'],
  ]

  function make({ W3, view, SV, save, tone, audio, active }) {
    const { T, cam, sc } = W3,
      canvas = $('cv')
    let mode = 'add',
      tab = 'mat',
      tool = 1,
      layer = null,
      area = false,
      xray = false
    let undo = [],
      redo = [],
      yaw = 0.6,
      pitch = 0.55,
      zoom = 1,
      twirl = 0,
      hover = null,
      noteT = 0
    const points = new Map()

    /* 置く場所・消す場所の見本と、層別編集のマス目 */
    const box = new T.BoxGeometry(1, 1, 1),
      M = new T.Matrix4()
    const cloud = (n, opacity) => {
      const m = new T.InstancedMesh(
        box,
        new T.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false }),
        n,
      )
      m.frustumCulled = false
      m.visible = false
      m.count = 0
      m.setColorAt(0, new T.Color('#fff'))
      sc.add(m)
      return m
    }
    const ghost = cloud(NV, 0.62),
      tiles = cloud(81, 0.5)
    const cog = new T.Mesh(
      new T.SphereGeometry(0.11, 16, 12),
      new T.MeshBasicMaterial({ color: '#e8302a', depthTest: false, transparent: true }),
    )
    cog.renderOrder = 9
    cog.visible = false
    sc.add(cog)
    const C = new T.Color()
    const fill = (m, list, color, size, dy = 0) => {
      m.count = list.length
      m.visible = list.length > 0
      list.forEach((i, n) => {
        const [x, y, z] = cellOf(i)
        m.setMatrixAt(
          n,
          M.makeScale(S * size, dy ? S * 0.06 : S * size, S * size).setPosition(
            x * S,
            BASE_Y + LIFT_OFF + (y + 0.5) * S + dy,
            z * S,
          ),
        )
        m.setColorAt(n, C.set(typeof color === 'function' ? color(i) : color))
      })
      m.instanceMatrix.needsUpdate = true
      m.instanceColor.needsUpdate = true
    }

    /* ---------- 設計の変更 ---------- */
    const note = (t) => {
      $('note').textContent = t
      $('note').hidden = !t
      noteT = t ? performance.now() + 2600 : 0
    }
    /* 上限を超えて、さらに増やす変更なら理由を返す */
    function over(d) {
      const n = stats(d),
        o = stats(SV.d),
        L = CFG.limit
      if (n.W > L.weight && n.W > o.W) return `重さの上限${L.weight}を超えるので置けません（置くと${n.W}）`
      if (n.n > L.count && n.n > o.n) return `個数の上限${L.count}を超えるので置けません（置くと${n.n}）`
      return ''
    }
    function commit(d, pitchUp = 520) {
      if (d === SV.d) return false
      const no = over(d)
      if (no) return (note(no), false)
      undo.push(SV.d)
      if (undo.length > 100) undo.shift()
      redo = []
      SV.d = d
      save()
      tone(pitchUp, 0.05, 0.08)
      draw()
      return true
    }
    function step(from, to) {
      if (from.length) {
        to.push(SV.d)
        SV.d = from.pop()
        save()
        draw()
      }
    }
    const mirror = (i) => {
      const [x, y, z] = cellOf(i)
      return [...new Set(SYMS[SV.sym].f(x, z).map(([a, b]) => at(a, y, b)))]
    }
    const paint = (d, list, m) => {
      const c = [...d]
      for (const i of list) if (!isAxis(i) && zoneOf(i) >= 0) c[i] = String(m)
      return clip(c.join(''))
    }
    const isPart = () => typeof tool !== 'number'

    /* 押した場所に対して何が起きるか。{d 結果, cells 見本, red 消す, why 置けない理由} */
    function plan(hit, act) {
      const { i, face } = hit
      const [x, y, z] = cellOf(i)
      if (act === 'erase') {
        if (isAxis(i)) return { why: '軸は外せません' }
        if (!+SV.d[i]) return null
        if (!isPart()) {
          const l = mirror(i).filter((k) => +SV.d[k] && !isAxis(k))
          return { d: paint(SV.d, l, 0), cells: l, red: true }
        }
        // パーツを選んでいるときは、押したパーツを1つ丸ごと外す
        const q = find(SV.d)[y][zoneOf(i)],
          l = []
        for (let k = 0; k < NV; k++) {
          const kz = zoneOf(k),
            ky = (k / 81) | 0
          if (
            !isAxis(k) &&
            +SV.d[k] &&
            (q ? q.p.slots.some(([j, w]) => q.y + j === ky && w === kz) : ky === y && kz === zoneOf(i))
          )
            l.push(k)
        }
        return { d: paint(SV.d, l, 0), cells: l, red: true }
      }
      let d = SV.d,
        t = [x, y, z]
      if (act === 'add' && face) t = [x + face[0], y + face[1], z + face[2]]
      if (t[1] < 0) {
        // 底に足すときは、全体を1段持ち上げる
        if (/[1-9]/.test(d.slice(81 * (LV - 1)))) return { why: `高さは${LV}段までです` }
        d = '0'.repeat(81) + d.slice(0, 81 * (LV - 1))
        t[1] = 0
      }
      const lift = d !== SV.d
      if (t[1] >= LV) return { why: `高さは${LV}段までです` }
      if (isPart()) {
        const e = mount(d, tool, t[1]),
          b = Math.min(t[1], LV - tool.h)
        return { d: e, cells: tool.v.map(([k]) => k + b * 81), part: true, lift }
      }
      if (!inside(...t) || zoneOf(at(...t)) < 0) return { why: '最外周の外には置けません' }
      const k = at(...t)
      if (isAxis(k)) return { why: '軸の通り道です。軸のまわりに置いてください' }
      const l = mirror(k).filter(
        (n) => zoneOf(n) >= 0 && !isAxis(n) && (act === 'swap' || layer !== null || !+d[n]),
      )
      return { d: paint(d, l, tool), cells: l, lift }
    }

    /* ---------- 画面の点 → コマの面 ---------- */
    const ray = new T.Raycaster(),
      P = new T.Vector3()
    function pick(e) {
      const b = canvas.getBoundingClientRect()
      ray.setFromCamera(
        { x: ((e.clientX - b.left) / b.width) * 2 - 1, y: 1 - ((e.clientY - b.top) / b.height) * 2 },
        cam,
      )
      const o = ray.ray.origin,
        r = ray.ray.direction
      if (layer !== null) {
        const h = BASE_Y + LIFT_OFF + (layer + 0.5) * S,
          t = (h - o.y) / r.y
        if (t < 0) return null
        P.copy(r).multiplyScalar(t).add(o)
        const x = Math.round(P.x / S),
          z = Math.round(P.z / S)
        return inside(x, layer, z) && zoneOf(at(x, layer, z)) >= 0 ? { i: at(x, layer, z) } : null
      }
      let best = null,
        bt = 1e9
      for (let i = 0; i < NV; i++) {
        if (!+SV.d[i]) continue
        const [x, y, z] = cellOf(i),
          c = [x * S, BASE_Y + LIFT_OFF + (y + 0.5) * S, z * S]
        let a = -1e9,
          f = 1e9,
          ax = 0
        for (let k = 0; k < 3; k++) {
          const q = [r.x, r.y, r.z][k] || 1e-9,
            p = [o.x, o.y, o.z][k]
          const u = (c[k] - S / 2 - p) / q,
            v = (c[k] + S / 2 - p) / q
          if (Math.min(u, v) > a) {
            a = Math.min(u, v)
            ax = k
          }
          f = Math.min(f, Math.max(u, v))
        }
        if (a > f || a < 0 || a >= bt) continue
        bt = a
        const face = [0, 0, 0]
        face[ax] = [r.x, r.y, r.z][ax] > 0 ? -1 : 1
        best = { i, face }
      }
      return best
    }
    const actOf = (e) => (e.button === 2 || e.buttons & 2 ? 'erase' : e.altKey ? 'swap' : mode)
    function show(e) {
      hover = e
      const hit = e && pick(e),
        p = hit && plan(hit, actOf(e))
      canvas.style.cursor = p && !p.why ? 'pointer' : 'grab'
      if (!p || p.why) return fill(ghost, [], '#fff', 1)
      fill(
        ghost,
        p.cells,
        p.red || over(p.d) ? '#ff2a2a' : p.part ? (i) => colorOf(partAt(i)) : colorOf(tool),
        1.04,
      )
      ghost.position.y = p.lift ? -S : 0
    }
    const colorOf = (m) => (m === 1 ? SV.col : MAT[m] ? MAT[m].c : '#fff')
    const partAt = (i) => {
      for (let b = 0; b <= LV - tool.h; b++) {
        const m = tool.m[i - b * 81]
        if (m) return m
      }
      return 1
    }
    function act(e, kind) {
      const hit = pick(e)
      if (!hit) return
      const p = plan(hit, kind)
      if (!p) return
      if (p.why) return note(p.why)
      commit(p.d, p.red ? 260 : 520)
    }
    function rect(a, b) {
      const [x, , z] = cellOf(a),
        [X, , Z] = cellOf(b),
        l = new Set()
      for (let i = Math.min(x, X); i <= Math.max(x, X); i++)
        for (let k = Math.min(z, Z); k <= Math.max(z, Z); k++)
          for (const n of mirror(at(i, layer, k))) if (zoneOf(n) >= 0 && !isAxis(n)) l.add(n)
      return [...l]
    }

    /* ---------- 入力 ---------- */
    const pinch = () => {
      const [a, b] = points.values()
      return Math.hypot(a.x - b.x, a.y - b.y)
    }
    const zoomBy = (k) => {
      zoom = clamp(zoom * k, 0.6, 3)
    }
    canvas.addEventListener('contextmenu', (e) => active() && e.preventDefault())
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!active()) return
        e.preventDefault()
        zoomBy(Math.exp(-e.deltaY * 0.0012))
      },
      { passive: false },
    )
    canvas.addEventListener('pointerdown', (e) => {
      if (!active()) return
      audio()
      closeMenu()
      try {
        canvas.setPointerCapture(e.pointerId)
      } catch (_) {}
      const p = { x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY, kind: actOf(e), drag: false }
      points.set(e.pointerId, p)
      if (points.size > 1) {
        for (const q of points.values()) {
          q.drag = true
          q.stroke = q.start = null
        }
        return
      }
      if (layer !== null && !isPart()) {
        const h = pick(e)
        if (h && (area || e.shiftKey)) p.start = p.end = h.i
        else if (h) p.stroke = { base: SV.d, last: -1 }
      }
    })
    canvas.addEventListener('pointermove', (e) => {
      if (!active()) return
      const p = points.get(e.pointerId)
      if (!p) {
        if (e.pointerType !== 'touch') show(e)
        return
      }
      const old = points.size === 2 ? pinch() : 0,
        dx = e.clientX - p.x,
        dy = e.clientY - p.y
      if (Math.hypot(e.clientX - p.ox, e.clientY - p.oy) > 5) p.drag = true
      p.x = e.clientX
      p.y = e.clientY
      if (old) return zoomBy(pinch() / Math.max(old, 8))
      if (!p.drag) return
      if (p.start != null) {
        const h = pick(e)
        if (h) p.end = h.i
        return fill(ghost, rect(p.start, p.end), p.kind === 'erase' ? '#ff2a2a' : colorOf(tool), 1.04)
      }
      fill(ghost, [], '#fff', 1)
      if (p.stroke) {
        // 層の上をなぞって続けて塗る
        const h = pick(e)
        if (h && h.i !== p.stroke.last) {
          p.stroke.last = h.i
          act(e, p.kind)
        }
        return
      }
      if (layer !== null) return
      yaw -= dx * 0.008
      pitch = clamp(pitch + dy * 0.006, -1.35, 1.45)
      refresh()
    })
    const up = (e) => {
      const p = points.get(e.pointerId)
      points.delete(e.pointerId)
      if (!p || !active() || e.type !== 'pointerup') return
      if (p.start != null && p.drag) {
        const l = rect(p.start, p.end)
        commit(
          paint(SV.d, p.kind === 'swap' ? l.filter((i) => +SV.d[i]) : l, p.kind === 'erase' ? 0 : tool),
          p.kind === 'erase' ? 260 : 520,
        )
      } else if (!p.drag) act({ clientX: p.ox, clientY: p.oy }, p.kind)
      if (e.pointerType === 'touch') fill(ghost, [], '#fff', 1)
      else show(e)
    }
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(k, up)
    canvas.addEventListener('pointerleave', () => {
      if (active()) {
        hover = null
        fill(ghost, [], '#fff', 1)
      }
    })
    addEventListener('keydown', (e) => {
      if (!active()) return
      if (e.ctrlKey || e.metaKey) {
        if (e.code !== 'KeyZ' && e.code !== 'KeyY') return
        e.preventDefault()
        return e.shiftKey || e.code === 'KeyY' ? step(redo, undo) : step(undo, redo)
      }
      const n = +e.key
      if (n >= 1 && n < MAT.length) {
        tab = 'mat'
        tool = n
        if (mode === 'erase') mode = 'add'
        draw()
      } else if (e.code === 'KeyX') $('m-erase').click()
      else if (e.code === 'KeyM') $('symB').click()
      else if (e.code === 'KeyL') $('layerB').click()
      else if (e.code === 'BracketRight') setLayer(Math.min(LV - 1, (layer ?? -1) + 1))
      else if (e.code === 'BracketLeft') setLayer(Math.max(0, (layer ?? 1) - 1))
      else if (e.code === 'Escape') {
        closeMenu()
        mode = 'add'
        setLayer(null)
      }
    })

    /* ---------- 画面 ---------- */
    // 底から見上げるときは、床と路地が視界をふさぐので隠す
    const scenery = (v) => {
      W3.dm.visible = W3.alley.visible = v
      for (const k of W3.kids) k.visible = v
    }
    const setLayer = (v) => {
      layer = v
      area = v === null ? false : area
      if (v !== null) pitch = Math.max(pitch, 0.3)
      draw()
    }
    const closeMenu = () => {
      $('menu').hidden = true
      $('menuB').ariaExpanded = 'false'
    }
    MODES.forEach(([k, n]) => {
      const b = document.createElement('button')
      b.id = 'm-' + k
      b.textContent = n
      b.onclick = () => {
        mode = k
        draw()
      }
      $('modes').append(b)
    })
    TABS.forEach(([k, n]) => {
      const b = document.createElement('button')
      b.textContent = n
      b.dataset.k = k
      b.onclick = () => {
        tab = k
        const l = items()
        tool = l[0].tool
        draw()
        $('pal').scrollLeft = 0
      }
      $('ptabs').append(b)
    })
    $('undo').onclick = () => step(undo, redo)
    $('redo').onclick = () => step(redo, undo)
    const symKeys = Object.keys(SYMS)
    $('symB').onclick = () => {
      SV.sym = symKeys[(symKeys.indexOf(SV.sym) + 1) % symKeys.length]
      save()
      draw()
      note('対称: ' + SYMS[SV.sym].n)
    }
    $('spinB').onclick = () => {
      SV.dir = -SV.dir
      twirl = 1
      save()
      draw()
    }
    $('layerB').onclick = () => setLayer(layer === null ? clamp(topLevel(), 0, LV - 1) : null)
    $('xrayB').onclick = () => {
      xray = !xray
      draw()
    }
    $('bottomB').onclick = () => {
      if (layer !== null) setLayer(null)
      pitch = pitch < 0 ? 0.55 : -0.75
      refresh()
    }
    $('homeB').onclick = () => {
      yaw = 0.6
      pitch = 0.55
      zoom = 1
      refresh()
    }
    $('zin').onclick = () => zoomBy(1.2)
    $('zout').onclick = () => zoomBy(1 / 1.2)
    $('areaB').onclick = () => {
      area = !area
      draw()
    }
    $('lvUp').onclick = () => {
      if (layer < LV - 1) {
        const d = swapLevels(SV.d, layer, layer + 1)
        layer++
        if (!commit(d)) draw()
      }
    }
    $('lvDown').onclick = () => {
      if (layer > 0) {
        const d = swapLevels(SV.d, layer, layer - 1)
        layer--
        if (!commit(d)) draw()
      }
    }
    $('lvClear').onclick = () => commit(clearLevel(SV.d, layer), 260)
    $('menuB').onclick = () => {
      $('menu').hidden = !$('menu').hidden
      $('menuB').ariaExpanded = String(!$('menu').hidden)
    }
    $('clear').onclick = () => {
      commit(clip('0'.repeat(NV)), 260)
      closeMenu()
    }
    SAMPLES.forEach(([k, n]) => {
      const b = document.createElement('button')
      b.textContent = n
      b.onclick = () => {
        commit(DES[k])
        closeMenu()
      }
      $('tmpl').append(b)
    })
    PAINT.forEach(([c, n]) => {
      const b = document.createElement('button')
      b.innerHTML = `<i style="background:${c}"></i>`
      b.ariaLabel = '木の色 ' + n
      b.dataset.c = c
      b.onclick = () => {
        SV.col = c
        save()
        draw()
      }
      $('paint').append(b)
    })
    const topLevel = () => {
      let t = 0
      for (let i = 0; i < NV; i++) if (+SV.d[i]) t = (i / 81) | 0
      return t
    }

    /* 斜め上から見たブロックの絵 */
    function art(v, h) {
      const k = 6,
        X = (x, z) => (x - z) * k * 0.87,
        Y = (x, y, z) => (x + z) * k * 0.5 - y * k
      const shade = (c, f) =>
        '#' +
        [1, 3, 5]
          .map((n) =>
            Math.round(parseInt(c.slice(n, n + 2), 16) * f)
              .toString(16)
              .padStart(2, '0'),
          )
          .join('')
      const l = v.map(([i, m]) => [...cellOf(i), m]).sort((a, b) => a[1] - b[1] || a[0] + a[2] - b[0] - b[2])
      const pt = (x, y, z) => X(x, z).toFixed(1) + ',' + Y(x, y, z).toFixed(1)
      let xs = [],
        ys = [],
        q = ''
      for (const [x, y, z, m] of l) {
        const c = colorOf(m),
          f = (a, s) =>
            `<path d="M${a.map((p) => pt(x + p[0], y + p[1], z + p[2])).join('L')}Z" fill="${shade(c, s)}"/>`
        q +=
          f(
            [
              [0, 1, 1],
              [1, 1, 1],
              [1, 0, 1],
              [0, 0, 1],
            ],
            0.72,
          ) +
          f(
            [
              [1, 1, 0],
              [1, 1, 1],
              [1, 0, 1],
              [1, 0, 0],
            ],
            0.58,
          ) +
          f(
            [
              [0, 1, 0],
              [1, 1, 0],
              [1, 1, 1],
              [0, 1, 1],
            ],
            1,
          )
        xs.push(X(x, z + 1), X(x + 1, z))
        ys.push(Y(x, y + 1, z), Y(x + 1, y, z + 1))
      }
      const a = Math.min(...xs) - 1,
        b = Math.min(...ys) - 1
      return `<svg viewBox="${a} ${b} ${Math.max(...xs) - a + 1} ${Math.max(...ys) - b + 1}" aria-hidden="true">${q}</svg>`
    }
    const weigh = (p) => p.v.reduce((a, v) => a + MAT[v[1]].w, 0)
    function items() {
      if (tab === 'mat')
        return MAT.slice(1).map((m, i) => ({ tool: i + 1, n: m.n, s: `重さ${m.w}`, v: [[40, i + 1]] }))
      return LIST.filter((p) =>
        tab === 'span' ? p.zones.length > 1 : p.zones.length === 1 && p.zones[0] === +tab,
      ).map((p) => ({
        tool: p,
        n: p.n,
        s: `重${weigh(p)} 個${p.v.length}${p.h > 1 ? ` ${p.h}段` : ''}`,
        v: p.v,
      }))
    }
    let shown = ''
    function palette() {
      const key = tab + SV.col
      if (key !== shown) {
        shown = key
        $('pal').textContent = ''
        for (const it of items()) {
          const b = document.createElement('button')
          b.innerHTML = `${art(it.v)}<span>${it.n}</span><small>${it.s}</small>`
          b.tool = it.tool
          b.onclick = () => {
            tool = it.tool
            if (mode === 'erase') mode = 'add'
            draw()
          }
          $('pal').append(b)
        }
      }
      for (const b of $('pal').children) b.ariaPressed = b.tool === tool && mode !== 'erase'
      for (const b of $('ptabs').children) b.ariaPressed = b.dataset.k === tab
    }

    /* 選択や設計が変わったときの描き直し */
    function draw() {
      const c = SV.d,
        ok = linked(c),
        st = stats(c),
        L = CFG.limit
      let off = 0
      for (let i = 0; i < NV; i++) if (+c[i] && !ok[i]) off++
      const shownC = layer === null ? c : c.slice(0, (layer + 1) * 81).padEnd(NV, '0')
      view.build(shownC, SV.col, (i, col) => {
        if (!ok[i]) col.lerp(C.set('#ff2a2a'), 0.55)
        else if (layer !== null && ((i / 81) | 0) < layer) col.lerp(C.set('#17132b'), 0.45)
      })
      const mt = view.m.material
      if (mt.transparent !== xray) {
        mt.transparent = xray
        mt.needsUpdate = true
      }
      mt.opacity = xray ? 0.42 : 1
      mt.depthWrite = !xray
      cog.visible = xray
      cog.position.set(st.mx * S, BASE_Y + st.h, st.mz * S)
      const free = []
      if (layer !== null)
        for (let k = 0; k < 81; k++) if (zoneOf(k) >= 0 && !+c[layer * 81 + k]) free.push(layer * 81 + k)
      fill(tiles, free, (i) => ['#ffffff', '#9fd0ff', '#ffe27a'][zoneOf(i)], 0.9, -S * 0.47)
      const good = within(st),
        w = launchOmega(st),
        life = soloLife(st)
      $('stats').innerHTML = [
        ['重さ', st.W / L.weight, `${st.W}/${L.weight}`, st.W > L.weight],
        ['個数', st.n / L.count, `${st.n}/${L.count}`, st.n > L.count],
        ['初速', w / CFG.omegaMax, `${(w / 6.283).toFixed(1)}回/秒`],
        ['持ち', life / 110, `約${Math.round(life)}秒`],
        ['攻め', (st.atk - 0.4) / 1.7, ''],
        ['安定', 1 - st.e / 1.2, ''],
      ]
        .map(
          ([n, v, t, no]) =>
            `<div class="${no ? 'no' : ''}"><span>${n}</span><em>${t}</em><b><i style="width:${clamp(v * 100, 3, 100)}%"></i></b></div>`,
        )
        .join('')
      $('warn').textContent = !good
        ? '上限を超えています。減らすと勝負できます'
        : off
          ? `赤い${off}個は支えがなく、回すと落ちます`
          : st.e > 0.25
            ? '重心がずれていて、ふらつきます'
            : ''
      $('warn').hidden = !$('warn').textContent
      $('play2').disabled = !good
      for (const [k] of MODES) $('m-' + k).ariaPressed = mode === k
      $('undo').disabled = !undo.length
      $('redo').disabled = !redo.length
      $('symB').innerHTML = `対称<b>${SYMS[SV.sym].n}</b>`
      $('symB').ariaPressed = SV.sym !== 'none'
      $('spinB').innerHTML = `${SV.dir > 0 ? '↻' : '↺'}<b>${SV.dir > 0 ? '時計回り' : '反時計回り'}</b>`
      $('layerB').ariaPressed = layer !== null
      $('xrayB').ariaPressed = xray
      $('levels').hidden = layer === null
      $('areaB').ariaPressed = area
      if (layer !== null) {
        const now = find(c),
          box = $('lays')
        box.textContent = ''
        for (let y = LV - 1; y >= 0; y--) {
          const b = document.createElement('button'),
            names = now[y].map((q, z) => (q ? q.p.n : q === false ? ZONES[z] + '自作' : '')).filter(Boolean)
          b.innerHTML = `<b>${y + 1}段</b><span>${names.join('・') || '空'}</span>`
          b.ariaPressed = y === layer
          b.onclick = () => setLayer(y)
          box.append(b)
        }
      }
      for (const b of $('paint').children) b.ariaPressed = b.dataset.c === SV.col
      palette()
      refresh()
      if (hover && !points.size) show(hover)
    }
    function refresh() {
      $('bottomB').ariaPressed = pitch < 0
      scenery(pitch > -0.02 || layer !== null)
    }

    return {
      open() {
        undo = []
        redo = []
        mode = 'add'
        layer = null
        area = xray = false
        hover = null
        points.clear()
        note('')
        closeMenu()
        this.tidy()
        yaw = 0.6
        pitch = 0.55
        zoom = 1
        draw()
        note('面を押すと置けます。ドラッグで回転')
      },
      /* 組み立て場を出るとき、見た目を試合用に戻す */
      close() {
        this.tidy()
        scenery(true)
      },
      tidy() {
        const mt = view.m.material
        if (mt.transparent) {
          mt.transparent = false
          mt.needsUpdate = true
        }
        mt.opacity = 1
        mt.depthWrite = true
        ghost.visible = tiles.visible = cog.visible = false
        canvas.style.cursor = ''
      },
      frame(raw) {
        if (noteT && performance.now() > noteT) note('')
        twirl = Math.max(0, twirl - raw * 1.1)
        view.g.position.set(0, BASE_Y, 0)
        view.g.rotation.set(0, 0, 0)
        view.r.visible = false
        // 回転方向を変えたときだけ、その向きに一回りして見せる
        view.sp.rotation.y = -SV.dir * Math.PI * 2 * (1 - (1 - twirl) ** 2) * (twirl > 0 ? 1 : 0)
      },
      camera(np, nt, W, H) {
        const p = layer === null ? pitch : 1.35,
          y = layer === null ? yaw : 0
        const h = BASE_Y + LIFT_OFF + S * (layer === null ? (topLevel() + 1) / 2 : layer)
        const D = Math.max(6.6, 5.4 / Math.min(1, W / H)) / zoom
        np.set(Math.sin(y) * Math.cos(p) * D, h + Math.sin(p) * D, Math.cos(y) * Math.cos(p) * D)
        nt.set(0, h, 0)
        return { tx: 0, ty: W > H ? 0.09 : 0.1 }
      },
      draw,
      get debug() {
        return { mode, tool, layer, area, xray, pitch, zoom, undo: undo.length }
      },
    }
  }
  window.BB_YARD = { make }
})()
