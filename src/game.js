/* 進行: 狙う → 目押し → 落下(この間に決着まで計算) → 記録の再生 → 結果。撃った後は見るだけ */
;(function () {
  const $ = (i) => document.getElementById(i)
  const CFG = BB_CFG
  const { S, MAT, DES, FOES, linked, stats, within, clip, SYMS } = BB_TOPS
  const { Sim, sample, judge, bowl } = BB_SIM
  const TAU = Math.PI * 2,
    R0 = CFG.ring[0]
  const rnd = (a = 1, b = 0) => b + Math.random() * (a - b)
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches
  const GRADE = ['ジャスト！', '上々！', 'まずまず', 'しくじった…']

  /* ---------- 保存 ---------- */
  let SV = { d: DES.maru, col: '#ff6a3d', dir: 1, sym: 'quarter', won: 0, foe: 0, mute: false, seen: false }
  try {
    const o = JSON.parse(localStorage.getItem('baybox1'))
    if (o && /^([0-5]{243}|[0-5]{405})$/.test(o.d)) SV = { ...SV, ...o }
  } catch (e) {}
  SV.d = clip(SV.d)
  SV.dir = SV.dir === -1 ? -1 : 1
  if (!SYMS[SV.sym]) SV.sym = 'quarter'
  SV.won = clamp(SV.won | 0, 0, FOES.length)
  SV.foe = clamp(SV.foe | 0, 0, Math.min(FOES.length - 1, SV.won))
  if (!/^#[0-9a-f]{6}$/.test(SV.col)) SV.col = '#ff6a3d'
  const save = () => {
    try {
      localStorage.setItem('baybox1', JSON.stringify(SV))
    } catch (e) {}
  }

  /* ---------- 音 ---------- */
  let AC, hum, humG, master
  function audio() {
    if (AC) {
      AC.resume()
      return
    }
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)()
      master = AC.createGain()
      master.gain.value = SV.mute ? 0 : 0.5
      master.connect(AC.destination)
      hum = AC.createOscillator()
      hum.type = 'triangle'
      humG = AC.createGain()
      humG.gain.value = 0
      hum.connect(humG).connect(master)
      hum.start()
    } catch (e) {
      AC = null
    }
  }
  function tone(f, d, v, ty = 'square', f2 = f) {
    if (!AC) return
    const o = AC.createOscillator(),
      g = AC.createGain(),
      n = AC.currentTime
    o.type = ty
    o.frequency.setValueAtTime(f, n)
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), n + d)
    g.gain.setValueAtTime(v, n)
    g.gain.exponentialRampToValueAtTime(0.001, n + d)
    o.connect(g).connect(master)
    o.start()
    o.stop(n + d)
  }
  const clang = (p, slow) => {
    const f = rnd(1500, 1100) * (slow ? 0.45 : 1),
      l = slow ? 5 : 1,
      v = Math.min(p / 2, 2)
    tone(f, 0.18 * l, 0.1 * v, 'square', f * 0.96)
    tone(f * 1.52, 0.1 * l, 0.06 * v, 'triangle')
    tone(150, 0.12 * l, 0.2 * v, 'sine', 45)
  }
  const showMute = () => {
    $('mute').textContent = SV.mute ? '音 なし' : '音 あり'
    $('mute').ariaPressed = SV.mute
  }
  showMute()
  $('mute').onclick = () => {
    SV.mute = !SV.mute
    save()
    audio()
    if (master) master.gain.value = SV.mute ? 0 : 0.5
    showMute()
  }

  let gl2 = false
  try {
    gl2 = !!document.createElement('canvas').getContext('webgl2')
  } catch (e) {}
  if (!window.THREE || !gl2) {
    $('load').textContent = 'このブラウザでは3D表示を始められませんでした。別のブラウザで開いてください。'
    $('title').style.display = 'none'
    return
  }
  $('load').remove()
  const W3 = BB_SCENE.make()
  const { T, gl, sc, cam, hemi, sun, kids, resetDish, drawDish, dish, View, puff, parts, drawParts, arrow } =
    W3
  const views = [new View('#ffffff'), new View('#17132b')]
  const BG = new T.Color(W3.GROUND),
    DARK = new T.Color('#8a1410'),
    DARK2 = new T.Color('#14226e')

  /* ---------- 進行 ---------- */
  let state = 'title',
    score = [0, 0],
    shots = null,
    cols = [],
    foe = 0
  let sim = null,
    rec = null,
    P = null,
    J = null,
    round = 0
  let aim = { on: false, x: 0, z: -1, p: 0.7 }
  let t0 = 0,
    beat = -1,
    dropT = 0,
    wait = 0,
    shake = 0,
    fast = false,
    dark = 0,
    demoT = 0,
    lastCalc = null,
    sayUntil = 0
  let keys = {}
  const pose = [{}, {}]
  const set = (s) => {
    if (state === 'build' && s !== 'build') yard.close()
    state = s
    document.body.dataset.s = s
  }
  const say = (a = '', b = '', secs = 0) => {
    $('mt').textContent = a
    $('say').textContent = b
    sayUntil = secs ? performance.now() + secs * 1000 : 0
  }
  const stamp = (a, cls) => {
    const e = $('stamp')
    e.textContent = a
    e.className = cls || ''
    e.hidden = !a
  }
  const seed = () => (Math.random() * 4294967296) >>> 0

  function foeShot(i) {
    const f = FOES[i],
      a = rnd(0.5, -0.5) * (1.2 - f.sk * 0.6),
      sign = Math.random() < 0.5 ? -1 : 1
    return {
      d: f.d,
      dir: f.dir || 1,
      x: 0,
      z: -CFG.startRadius,
      dx: Math.sin(a),
      dz: Math.cos(a),
      power: rnd(0.9, 0.5),
      err: sign * (Math.random() + Math.random()) * 0.5 * (0.24 - 0.17 * f.sk),
    }
  }
  const myShot = (err) => ({
    d: SV.d,
    dir: SV.dir,
    x: 0,
    z: CFG.startRadius,
    dx: aim.x,
    dz: aim.z,
    power: aim.p,
    err,
  })

  /* 記録を頭から再生する準備 */
  function play(r, demo) {
    rec = r
    P = {
      t: 0,
      ei: 0,
      demo,
      c: r.shots.map((s) => {
        const c = Uint8Array.from(s.d, Number),
          ok = linked(c)
        return c.map((m, i) => (ok[i] ? m : 0))
      }),
      R: R0,
      stage: 0,
      warned: false,
      yuko: [0, 0],
      real: 0,
      over: false,
      stampAt: 0,
    }
    views.forEach((v, i) => {
      v.build(P.c[i], cols[i])
      v.show(true)
    })
    resetDish()
    parts.length = 0
    stamp('')
    dark = 0
  }
  function demo() {
    const a = (Math.random() * FOES.length) | 0
    cols = [SV.col, FOES[a].col]
    aim = { on: false, x: rnd(0.4, -0.4), z: -0.92, p: 0.7 }
    play(new Sim([myShot(0.03), foeShot(a)], seed()).run(), true)
    demoT = 0
  }
  function toTitle() {
    set('title')
    demo()
    const b = $('foes')
    b.textContent = ''
    FOES.forEach((f, i) => {
      const e = document.createElement('button')
      e.disabled = i > SV.won
      e.ariaPressed = i === SV.foe
      e.innerHTML = `${f.n}<small>${i > SV.won ? '前の相手に勝つと出る' : i < SV.won ? '勝利ずみ' : f.t}</small>`
      e.onclick = () => {
        SV.foe = i
        save()
        ;[...b.children].forEach((x, j) => (x.ariaPressed = j === i))
      }
      b.append(e)
    })
    b.children[SV.foe].scrollIntoView({ inline: 'center', block: 'nearest' })
  }
  function match() {
    audio()
    if (!within(stats(SV.d))) return toBuild()
    score = [0, 0]
    foe = SV.foe
    round = 0
    newRound()
  }
  function newRound() {
    round++
    rec = P = sim = null
    parts.length = 0
    resetDish()
    stamp('')
    dark = 0
    fast = false
    keys = {}
    cols = [SV.col, FOES[foe].col]
    aim = { on: false, x: 0, z: -1, p: 0.7 }
    ;[SV.d, FOES[foe].d].forEach((d, i) => {
      views[i].build(d, cols[i])
      views[i].show(true)
    })
    $('fn').textContent = FOES[foe].n
    $('res').hidden = true
    $('fast').hidden = true
    $('ringui').toggleAttribute('hidden', true)
    $('w0').style.width = $('w1').style.width = '100%'
    set('aim')
    hud()
    say(
      '',
      SV.seen
        ? '引っぱって狙い、放すと構える'
        : '手前に引っぱって向きと強さを決め、放すと構える。キーボードなら A・D と W・S で狙い、スペース',
    )
  }
  function ready() {
    if (state !== 'aim') return
    audio()
    set('count')
    t0 = performance.now() + 2600
    beat = -4
    arrow.visible = false
    $('ringui').toggleAttribute('hidden', false)
    say('', '「シュート！」で輪が重なった瞬間に押す')
  }
  /* err 秒ずれて押した。ここで初めて試合の条件が揃うので、計算を始める */
  function shoot(err) {
    if (state !== 'count') return
    J = judge(err)
    shots = [myShot(err), foeShot(foe)]
    sim = new Sim(shots, seed())
    lastCalc = { ms: 0 }
    set('drop')
    dropT = 0
    $('ringui').toggleAttribute('hidden', true)
    const ms = Math.round(Math.abs(err) * 1000)
    say(
      GRADE[J.grade],
      ms < 1
        ? 'ぴったり'
        : `${ms}ミリ秒 ${err < 0 ? '早い' : '遅い'}${J.grade === 3 ? '。傾いて落ちる' : ''}`,
    )
    SV.seen = true
    save()
    tone(300, 0.25, 0.2, 'sawtooth', J.grade ? 700 : 1300)
    if (!J.grade) [1047, 1568].forEach((f, i) => setTimeout(() => tone(f, 0.2, 0.12), 60 + i * 80))
  }
  function land() {
    play(sim.result())
    sim = null
    set('fight')
    say()
    $('fast').hidden = false
    $('fast').ariaPressed = false
    tone(110, 0.2, 0.35, 'sine', 45)
    if (!calm) shake = 0.35
    for (const i of [0, 1]) burst(rec.shots[i].x, bowl(CFG.startRadius) + 0.2, rec.shots[i].z, 10)
  }
  function hud() {
    ;[0, 1].forEach((i) => {
      $('s' + i).textContent = '●'.repeat(score[i]) + '○'.repeat(2 - score[i])
      const y = P ? P.yuko[i] : 0
      $('y' + i).textContent = y ? '有効 ' + y : ''
    })
  }
  const WHY = {
    out: ['弾き出した！', '弾き出された…'],
    stop: ['回り勝ち！', '先に倒れた…'],
    time: ['判定勝ち！', '判定負け…'],
  }
  function finish() {
    const w = rec.over.win
    $('fast').hidden = true
    stamp('')
    if (!P.replay) score[w]++
    hud()
    const why = WHY[rec.over.why][w]
    set('over')
    $('res').hidden = false
    $('replay').hidden = false
    const nx = $('next'),
      done = score[w] >= 2,
      last = foe === FOES.length - 1
    $('re').hidden = !done || w === 1
    $('fix').hidden = !done
    if (!done) {
      say(why, `${score[0]} 対 ${score[1]}`)
      nx.textContent = '次の一投'
      nx.onclick = newRound
    } else if (!w) {
      const first = SV.won === foe
      if (first) {
        SV.won++
        save()
      }
      say(last ? '路地裏の王者！' : '勝ち！', `${FOES[foe].n}に ${score[0]} 対 ${score[1]}`)
      nx.textContent = last ? 'タイトルへ' : '次の相手'
      nx.onclick = () => {
        if (last) return toTitle()
        SV.foe = foe + 1
        save()
        match()
      }
      if (!P.replay) [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.25, 0.15), i * 120))
    } else {
      say(
        '負け',
        rec.over.why === 'out'
          ? '軽いと飛びやすい。外周に重さを足すと粘れる'
          : '重さを外周に寄せて重心を真ん中にすると、長く回る',
      )
      nx.textContent = 'もう一回'
      nx.onclick = match
      if (!P.replay) tone(300, 0.6, 0.18, 'square', 90)
    }
  }
  $('replay').onclick = () => {
    const r = rec
    play(r)
    P.replay = true
    set('fight')
    say('', 'リプレイ', 1.2)
    $('res').hidden = true
    $('fast').hidden = false
    fast = false
    $('fast').ariaPressed = false
    hud()
  }
  $('fast').onclick = () => {
    fast = !fast
    $('fast').ariaPressed = fast
  }
  $('re').onclick = $('play').onclick = $('play2').onclick = match
  $('toBuild').onclick = $('fix').onclick = () => toBuild()
  $('back').onclick = toTitle

  /* ---------- 入力 ---------- */
  const ray = new T.Raycaster(),
    PL = new T.Plane(new T.Vector3(0, 1, 0), -0.6),
    hitp = new T.Vector3()
  function ground(e) {
    const b = $('cv').getBoundingClientRect()
    ray.setFromCamera(
      { x: ((e.clientX - b.left) / b.width) * 2 - 1, y: 1 - ((e.clientY - b.top) / b.height) * 2 },
      cam,
    )
    return ray.ray.intersectPlane(PL, hitp) ? { x: hitp.x, z: hitp.z } : null
  }
  /* 描画の遅れに左右されないよう、押した時刻はイベント自身の時刻で測る */
  const press = (e) => {
    const err = ((e.timeStamp || performance.now()) - t0) / 1000
    if (err > -0.6) shoot(err)
  }
  $('cv').addEventListener('pointerdown', (e) => {
    if (state === 'count') return press(e)
    if (state !== 'aim') return
    try {
      $('cv').setPointerCapture(e.pointerId)
    } catch (_) {}
    const p = ground(e)
    if (p) {
      aim.on = true
      aim.s = p
    }
  })
  $('cv').addEventListener('pointermove', (e) => {
    if (state !== 'aim' || !aim.on) return
    const p = ground(e)
    if (!p) return
    const dx = aim.s.x - p.x,
      dz = aim.s.z - p.z,
      d = Math.hypot(dx, dz)
    if (d > 0.4) {
      aim.x = dx / d
      aim.z = dz / d
      aim.p = clamp(d / 5, 0.25, 1)
    }
  })
  $('cv').addEventListener('pointerup', () => {
    if (state === 'aim' && aim.on) ready()
    aim.on = false
  })
  $('cv').addEventListener('pointercancel', () => {
    aim.on = false
  })
  addEventListener('keydown', (e) => {
    if (e.code === 'Space' && (state === 'aim' || state === 'count')) {
      e.preventDefault()
      if (!e.repeat) state === 'aim' ? ready() : press(e)
    } else if (state === 'aim' && /^(Key[WASD]|Arrow)/.test(e.code)) {
      e.preventDefault()
      keys[e.code] = 1
    }
  })
  addEventListener('keyup', (e) => {
    keys[e.code] = 0
  })
  addEventListener('blur', () => {
    keys = {}
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'count') {
      $('ringui').toggleAttribute('hidden', true)
      set('aim')
      say('', '引っぱって狙い、放すと構える')
    }
  })
  const ax = (a, b, c, d) => (keys[b] || keys[d] ? 1 : 0) - (keys[a] || keys[c] ? 1 : 0)

  /* ---------- 組み立て ---------- */
  const yard = BB_YARD.make({ W3, view: views[0], SV, save, tone, audio, active: () => state === 'build' })
  function toBuild() {
    set('build')
    rec = P = sim = null
    stamp('')
    dark = 0
    resetDish()
    parts.length = 0
    views[1].show(false)
    views[0].show(true)
    yard.open()
  }

  /* ---------- 再生と演出 ---------- */
  const burst = (x, y, z, n) => {
    for (let i = 0; i < n; i++) {
      const a = rnd(TAU)
      puff(
        x,
        y,
        z,
        rnd(0.2, 0.08),
        i % 2 ? '#fff' : '#ffe14d',
        [Math.cos(a) * rnd(8, 3), rnd(6, 1), Math.sin(a) * rnd(8, 3)],
        rnd(0.5, 0.2),
        0,
      )
    }
  }
  /* 決着を知っているので、当たる前からスローに入れる */
  const BT = {
    ippon: { pre: 0.16, post: 0.2, rate: 0.1 },
    yuko: { pre: 0.09, post: 0.1, rate: 0.13 },
    end: { pre: 0.25, post: 0.5, rate: 0.35 },
  }
  function bullet(t) {
    for (const k of rec.keys) {
      const b = BT[k.type]
      if (t >= k.time - b.pre && t <= k.time + b.post) return k
    }
    return null
  }
  function fire(e) {
    const q = P.demo,
      bt = !q && bullet(e.time)
    if (e.k === 'hit') {
      if (!q) clang(e.p, bt)
      burst(e.x, bowl(Math.hypot(e.x, e.z)) + 0.34 + (e.lv + 0.5) * S, e.z, Math.min(26, 5 + e.p * 3) | 0)
      if (e.p > 2.5 && !calm && !q) shake = Math.min(0.4, e.p * 0.06)
      kids.forEach((k) => (k.userData.b = Math.max(k.userData.b, Math.min(1, e.p * 0.2))))
      if (e.yuko >= 0) {
        P.yuko[e.yuko]++
        if (!q) {
          hud()
          if (bt && bt.type === 'yuko') {
            stamp('有効', e.yuko ? 'foe' : 'me')
            P.stampAt = 1.1
          }
        }
      }
      if (bt && bt.type === 'ippon' && bt.hit === e) {
        stamp('一本！', bt.win ? 'foe' : 'me')
        P.stampAt = 2.2
      }
    }
    if (e.k === 'break') {
      if (!q) tone(700, 0.09, 0.12, 'square', 200)
      const co = Math.cos(e.a),
        si = Math.sin(e.a)
      for (const [i, m] of e.lost) {
        P.c[e.id][i] = 0
        const x = ((i % 9) - 4) * S,
          z = ((((i / 9) | 0) % 9) - 4) * S,
          wx = x * co - z * si,
          wz = x * si + z * co,
          d = rec.shots[e.id].dir || 1
        // もげたブロックは、回っていた向きに飛ぶ
        puff(
          e.x + wx,
          e.y + 0.6 + ((i / 81) | 0) * S,
          e.z + wz,
          S * 0.9,
          m === 1 ? cols[e.id] : MAT[m].c,
          [wx * 3 - wz * 3 * d + rnd(1, -1), rnd(8, 4), wz * 3 + wx * 3 * d + rnd(1, -1)],
          2.6,
          1,
        )
      }
      views[e.id].build(P.c[e.id], cols[e.id])
    }
    if (e.k === 'shrink') {
      P.R = e.R
      P.stage = e.stage
      P.warned = false
      for (const c of dish) if (c.d > e.R + 0.1 && c.f < 0) c.f = rnd(0.35)
      if (!q) tone(120, 0.5, 0.3, 'sawtooth', 40)
      if (!calm && !q) shake = 0.3
    }
    if (e.k === 'out') {
      kids.forEach((k) => (k.userData.b = 1.6))
      if (!q) {
        tone(900, 0.7, 0.2, 'triangle', 120)
        if (e.time === rec.over.time && !P.stampAt) {
          stamp('一本！', rec.over.win ? 'foe' : 'me')
          P.stampAt = 2
        }
      }
    }
    if (e.k === 'stop' && !q && e.time === rec.over.time) {
      tone(300, 0.5, 0.15, 'triangle', 80)
      stamp('決着', rec.over.win ? 'foe' : 'me')
      P.stampAt = 1.6
    }
  }
  function playback(raw) {
    const k = P.demo || P.over ? null : bullet(P.t)
    let rate = 1
    if (k) rate = calm ? 0.5 : BT[k.type].rate
    else if (fast && !P.demo) rate = 4
    // 早送りでもスローの入り口を飛び越えない
    let nt = P.t + raw * rate
    if (!k && !P.demo)
      for (const q of rec.keys) {
        const s = q.time - BT[q.type].pre
        if (P.t < s && nt > s) nt = s
      }
    P.t = Math.min(nt, rec.end)
    P.real += raw
    P.key = k
    if (P.stampAt > 0 && (P.stampAt -= raw) <= 0) {
      P.stampAt = 0
      stamp('')
    }
    while (P.ei < rec.ev.length && rec.ev[P.ei].time <= P.t) fire(rec.ev[P.ei++])
    for (const i of [0, 1]) {
      sample(rec, P.t, i, pose[i])
      views[i].pose(pose[i])
      if (!P.demo)
        $('w' + i).style.width = clamp(pose[i].out ? 0 : (pose[i].w / rec.w0[i]) * 100, 0, 100) + '%'
    }
    let warn = 0
    const next = CFG.shrinkAt + P.stage * CFG.shrinkEvery
    if (P.t < rec.over.time && P.stage < CFG.ring.length - 1 && P.t > next - 1.6) {
      if (!P.warned) {
        P.warned = true
        if (!P.demo) say('', '床の外側が崩れる！', 1.4)
      }
      if (((P.t * 6) | 0) % 2) warn = CFG.ring[P.stage + 1] + 0.1
    }
    drawDish(raw * rate, false, warn)
    if (AC) {
      const w = P.demo || pose[0].out ? 0 : clamp(pose[0].w / 60, 0, 1.5)
      humG.gain.setTargetAtTime(w * 0.05 * (k ? 0.5 : 1), AC.currentTime, 0.05)
      hum.frequency.setTargetAtTime((70 + w * 110) * (k ? 0.5 : 1), AC.currentTime, 0.05)
    }
    if (P.t >= rec.end) {
      if (P.demo) {
        if ((demoT += raw) > 0.4) demo()
      } else if (state === 'fight') finish()
    }
    return raw * rate
  }

  /* 手を離れてから着地まで。裏で少しずつ計算し、終わらなければ落下を引き延ばす */
  const DROP = 1.7
  function falling(raw) {
    const s = performance.now(),
      done = sim.done || sim.advance(7)
    if (!lastCalc.done) {
      lastCalc.ms += performance.now() - s
      if (done) {
        lastCalc.done = true
      }
    }
    dropT += raw * (done || dropT < DROP * 0.7 ? 1 : 0.08)
    const u = clamp(dropT / DROP, 0, 1)
    for (const i of [0, 1]) {
      const h = shots[i],
        o = 1 - u,
        side = i ? -1 : 1
      if (dropT < raw * 1.5 || !h.view) {
        h.view = 1
        h.a0 = sim.buf[i * 9 + 4]
        h.ph0 = sim.buf[i * 9 + 6]
        h.th0 = sim.buf[i * 9 + 5]
        h.rad = sim.buf[i * 9 + 8]
        h.w0 = sim.buf[i * 9 + 3]
      }
      Object.assign(pose[i], {
        x: h.x,
        z: h.z + side * o * 3.2,
        y: bowl(CFG.startRadius) + 6.5 * (1 - u * u),
        out: u < 0.6,
        a: h.a0 - h.dir * h.w0 * o * DROP,
        th: h.th0 * (0.4 + 0.6 * u),
        ph: h.ph0 - h.dir * o * 3,
        w: h.w0,
        rad: h.rad,
      })
      views[i].pose(pose[i])
    }
    if (u >= 1 && done) land()
  }

  /* 目押しの輪 */
  function counting(now) {
    const t = (now - t0) / 1000,
      B = 0.8,
      b = Math.floor(t / B + 0.001)
    if (b !== beat) {
      beat = b
      if (b >= -3 && b < 0) {
        say(String(-b), '輪が重なった瞬間に押す')
        tone(440, 0.12, 0.2, 'square')
      }
      if (b === 0) {
        say('シュート！')
        tone(880, 0.3, 0.2, 'square')
      }
    }
    const r = clamp(1 - t / 0.8, 0.55, 4.2)
    $('ring').setAttribute('r', (34 * r).toFixed(1))
    $('ring').style.opacity = t < -2.5 ? 0 : 1
    $('tgt').style.strokeWidth = Math.abs(t) < CFG.timing.just ? 14 : 7
    for (const i of [0, 1]) {
      // 手に持って構えている
      const z = (i ? -1 : 1) * (CFG.startRadius + 3.2)
      Object.assign(pose[i], {
        x: 0,
        z,
        y: bowl(CFG.startRadius) + 6.5 + Math.sin(now * 0.004 + i) * 0.06,
        a: 0,
        th: 0.02,
        ph: 0,
        out: true,
        rad: 1,
      })
      views[i].pose(pose[i])
    }
    if (t > 0.42) shoot(0.42)
  }

  /* ---------- 描画ループ ---------- */
  const cp = new T.Vector3(0, 16, 14),
    ct = new T.Vector3(),
    np = new T.Vector3(),
    nt = new T.Vector3()
  let vx = 0,
    vy = 0,
    last = 0,
    W = 0,
    H = 0,
    wasKey = null,
    orbit = 0,
    first = true,
    wasBuild = false
  function camera(now, raw) {
    const asp = W / H,
      bl = state === 'build',
      wide = asp > 1
    let D = Math.max(23, 21.5 / asp),
      tx = 0,
      ty = 0,
      k = 1 - Math.exp(-raw * 4.5),
      cut = first || (bl && !wasBuild)
    first = false
    wasBuild = bl
    const key = state === 'fight' && P && !calm ? P.key : null
    if (bl) {
      const o = yard.camera(np, nt, W, H)
      tx = o.tx
      ty = o.ty
    } else if (key) {
      // バレットタイム: 接触点を横から低く回り込む
      const [A, B] = pose,
        l = key.type === 'end' ? pose[1 - rec.over.win] : null
      const cx = l ? l.x : (A.x + B.x) / 2,
        cz = l ? l.z : (A.z + B.z) / 2,
        cy = bowl(Math.hypot(cx, cz)) + 0.85
      if (key !== wasKey) {
        cut = true
        orbit = Math.atan2(B.z - A.z, B.x - A.x) + Math.PI / 2
        // 床の中心側ではなく外側の空いた方から見る
        if (Math.sin(orbit) < 0) orbit += Math.PI
      }
      orbit += raw * 0.35
      const r = (key.type === 'end' ? 7.5 : 6) * Math.max(1, 0.9 / asp)
      np.set(cx + Math.cos(orbit) * r, cy + r * 0.42, cz + Math.sin(orbit) * r)
      nt.set(cx, cy, cz)
    } else if (state === 'drop' || state === 'count') {
      const u = state === 'drop' ? clamp(dropT / DROP, 0, 1) : 0,
        f = Math.max(1, 1 / asp)
      np.set(3.5 * (1 - u), 9 + u * 8, (17.5 - u * 3) * f)
      nt.set(0, 5.2 * (1 - u) - 0.7 * u, 0)
    } else {
      const sway = state === 'title' && !calm ? Math.sin(now * 0.00025) * 0.25 : 0
      np.set(Math.sin(sway) * D * 0.62, D * 0.79, Math.cos(sway) * D * 0.62)
      nt.set(0, -0.7, 0)
      if (state === 'title') ty = wide ? -0.02 : 0.02
      if (P && !P.demo) {
        const o = P.t > rec.over.time ? pose[1 - rec.over.win] : null
        if (o) {
          nt.set(o.x * 0.35, -0.7, o.z * 0.35)
          np.multiplyScalar(0.86)
        } else {
          nt.set((pose[0].x + pose[1].x) * 0.12, -0.7, (pose[0].z + pose[1].z) * 0.12)
          np.multiplyScalar(0.92)
        }
      }
      if (wasKey) cut = !(P && P.t > rec.over.time - 0.2)
    }
    wasKey = key
    if (cut) k = 1
    else if (key || bl) k = 1 - Math.exp(-raw * 14)
    cp.lerp(np, k)
    ct.lerp(nt, k)
    vx += (tx - vx) * k
    vy += (ty - vy) * k
    shake *= 1 - Math.min(1, raw * 9)
    cam.position.copy(cp)
    if (shake > 0.01) {
      cam.position.x += rnd(shake, -shake)
      cam.position.y += rnd(shake, -shake)
    }
    cam.lookAt(ct)
    cam.setViewOffset(W, H, vx * W, vy * H, W, H)
    // スロー中は路地を暗く落として、コマだけを立たせる
    dark += ((key ? 1 : 0) - dark) * (1 - Math.exp(-raw * 16))
    hemi.intensity = 1.9 - 1.4 * dark
    sun.intensity = 2.5 - 0.5 * dark
    sc.background.copy(BG).lerp(key && key.type === 'yuko' ? DARK2 : DARK, dark)
    document.body.classList.toggle('bt', !!key)
  }
  function frame(now) {
    requestAnimationFrame(frame)
    const raw = Math.min(0.05, (now - last) / 1000 || 0)
    last = now
    const w = innerWidth,
      h = innerHeight
    if (w !== W || h !== H) {
      W = w
      H = h
      gl.setSize(w, h, false)
      cam.aspect = w / h
    }
    if (sayUntil && now > sayUntil) say()
    let dt = raw
    if (state === 'aim') {
      const k = ax('KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'),
        f = ax('KeyS', 'KeyW', 'ArrowDown', 'ArrowUp')
      if (k) {
        const a = Math.atan2(aim.x, -aim.z) + k * raw * 1.6
        aim.x = Math.sin(a)
        aim.z = -Math.cos(a)
      }
      if (f) aim.p = clamp(aim.p + f * raw * 0.8, 0.25, 1)
      for (const i of [0, 1]) {
        const z = (i ? -1 : 1) * CFG.startRadius
        views[i].pose({
          x: 0,
          z,
          y: bowl(z),
          a: (now * 0.0006 * (i ? FOES[foe].dir || 1 : SV.dir)) % TAU,
          th: 0,
          ph: 0,
          rad: 1.1,
        })
      }
      arrow.visible = true
      arrow.position.set(0, bowl(CFG.startRadius), CFG.startRadius)
      arrow.rotation.y = Math.atan2(-aim.x, -aim.z)
      arrow.scale.z = 0.6 + aim.p * 0.8
    } else if (state === 'count') counting(now)
    else if (state === 'drop') falling(raw)
    else if (P) dt = playback(raw)
    else if (state === 'build') {
      yard.frame(raw)
      if (humG) humG.gain.value = 0
    }
    if (state !== 'aim') arrow.visible = false
    if (!P) drawDish(raw, false, 0)
    drawParts(dt, P ? P.R : R0)
    kids.forEach((k) => {
      const u = k.userData
      u.b *= 1 - dt * 1.8
      k.position.y =
        -5.6 +
        (calm ? 0 : Math.abs(Math.sin(now * 0.009 + u.p)) * u.b * 1.1 + Math.sin(now * 0.002 + u.p) * 0.06)
    })
    camera(now, raw)
    gl.render(sc, cam)
  }
  toTitle()
  requestAnimationFrame(frame)
  // 調整・検証用
  window.BAYBOX = {
    get state() {
      return state
    },
    get rec() {
      return rec
    },
    get P() {
      return P
    },
    get calc() {
      return lastCalc
    },
    get t0() {
      return t0
    },
    get score() {
      return score
    },
    get key() {
      return P && P.key
    },
    SV,
    /* ブロックの座標(段は下から0)を画面の位置にする */
    project(x, y, z) {
      const v = new T.Vector3(x * S, 0.07 + BB_TOPS.LIFT_OFF + (y + 0.5) * S, z * S).project(cam)
      return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight }
    },
    get yard() {
      return yard.debug
    },
    seek(t) {
      P.t = t
    },
  }
})()
