/* 着地から決着までを計算して、再生できる記録にする。画面にもDOMにも触らない。
   同じ seed と同じ発射なら、必ず同じ試合になる。 */
;(function (root) {
  const node = typeof require === 'function'
  const CFG = node ? require('./config.js') : root.BB_CFG
  const TOPS = node ? require('./tops.js') : root.BB_TOPS
  const { MAT, S, LV, NV, isAxis, linked, stats } = TOPS
  const DT = 1 / 240,
    REC = 2,
    FIELDS = 9,
    TAIL = 2.4
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
  const bowl = (r) =>
    CFG.bowl * r * r + CFG.funnel * (Math.sqrt(r * r + CFG.funnelCore ** 2) - CFG.funnelCore)

  function rng(seed) {
    let a = seed >>> 0
    return () => {
      a = (a + 0x6d2b79f5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  /* 目押しのずれ(秒、早いとマイナス) → 回しの出来 */
  function judge(err) {
    const T = CFG.timing,
      a = Math.abs(err)
    const bad = clamp((a - T.just) / (T.worst - T.just), 0, 1)
    return {
      err,
      bad,
      grade: a <= T.just ? 0 : a <= T.good ? 1 : a <= T.fair ? 2 : 3,
      spin: 1 - T.spinLoss * bad,
      tilt: 0.02 + T.tilt * bad,
      turn: Math.sign(err) * T.angle * bad,
    }
  }
  const launchOmega = (s) => Math.min(CFG.omegaMax, Math.sqrt((2 * CFG.launchEnergy) / s.I3))

  /* 重力 - 浮力 - 揚力 = 床を押す力 */
  function load(s, w) {
    const mg = s.m * CFG.gravity
    const lift = Math.min(CFG.lift * w * w * s.wing, CFG.liftMax * mg)
    return Math.max(0.1 * mg, mg - (CFG.airDensity * s.n * CFG.gravity) / 50 - lift)
  }
  function spinDecel(s, w, N) {
    const tip = CFG.tipRadius * Math.cbrt(N / (1.4 * CFG.gravity))
    return (CFG.tipFriction * N * tip + CFG.spinDrag * w * w * s.drag) / s.I3
  }
  /* 倒れずに回っていられる最低の回転 */
  const critical = (s) => Math.sqrt(4 * s.m * CFG.gravity * s.h * s.I1) / s.I3

  /* 傾きの変化。十分速ければ起き上がり、遅いと倒れていく */
  function lean(s, w, th) {
    const q = w / critical(s),
      eq = 0.015 + Math.min(0.3, s.e * 0.12)
    if (q > 1) return -1.1 * (th - eq) * (1 - 1 / (q * q))
    return Math.max(th, 0.02) * Math.sqrt((s.m * CFG.gravity * s.h) / s.I1) * 0.45 * Math.sqrt(1 - q * q)
  }

  /* 相手なしで何秒回っていられるか(組み立て画面の目安) */
  function soloLife(s) {
    let w = launchOmega(s),
      th = 0.02,
      t = 0
    const dt = 1 / 60
    while (t < 120 && th < s.tiltMax && w > 1) {
      w -= spinDecel(s, w, load(s, w)) * dt
      th += lean(s, w, th) * dt
      t += dt
    }
    return t
  }

  /* shot: {d 設計, dir 回転方向(1 時計回り / -1 反時計回り、上から見て), x, z 着地点, dx, dz 向き(単位ベクトル), power 0-1, err 目押しのずれ} */
  function makeTop(shot, id, rand) {
    const c = Uint8Array.from(shot.d, Number),
      ok = linked(c)
    for (let i = 0; i < NV; i++) if (!ok[i]) c[i] = 0
    const s = stats(c),
      j = judge(shot.err),
      cs = Math.cos(j.turn),
      sn = Math.sin(j.turn)
    const v = Math.min(9, CFG.pushSpeed * shot.power * Math.sqrt(1.4 / s.m)),
      w = launchOmega(s) * j.spin
    return {
      id,
      c,
      s,
      w,
      dir: shot.dir === -1 ? -1 : 1,
      w0: launchOmega(s),
      x: shot.x,
      z: shot.z,
      y: bowl(Math.hypot(shot.x, shot.z)),
      vy: 0,
      vx: (shot.dx * cs - shot.dz * sn) * v,
      vz: (shot.dx * sn + shot.dz * cs) * v,
      a: rand() * 6.283,
      ph: rand() * 6.283,
      th: Math.min(j.tilt, s.tiltMax * 0.75),
      hurt: new Float32Array(NV),
      out: false,
      stop: false,
      yuko: 0,
    }
  }

  class Sim {
    constructor(shots, seed) {
      this.rand = rng(seed)
      this.shots = shots
      this.seed = seed
      this.t = shots.map((s, i) => makeTop(s, i, this.rand))
      this.time = 0
      this.stage = 0
      this.R = CFG.ring[0]
      this.ev = []
      this.over = null
      this.cd = 0
      this.lastYuko = -9
      this.n = 0
      this.done = false
      this.buf = new Float32Array(FIELDS * 2 * (Math.ceil((CFG.timeLimit + TAIL) / DT / REC) + 4))
      this.frames = 0
      this.w0 = this.t.map((t) => t.w0)
      this.record()
    }
    record() {
      let o = this.frames++ * FIELDS * 2
      for (const t of this.t) {
        const b = this.buf
        b[o++] = t.x
        b[o++] = t.y
        b[o++] = t.z
        b[o++] = t.w
        b[o++] = t.a
        b[o++] = t.th
        b[o++] = t.ph
        b[o++] = t.out ? 2 : t.stop ? 1 : 0
        b[o++] = t.s.rad
      }
    }
    emit(k, o) {
      const e = { k, time: this.time, ...o }
      this.ev.push(e)
      return e
    }
    end(win, why) {
      if (this.over) return
      this.over = { win, why, time: this.time }
    }
    /* msだけ計算を進める。終わっていれば true */
    advance(ms) {
      const until = performance.now() + ms
      while (!this.done) {
        for (let i = 0; i < 240 && !this.done; i++) this.step()
        if (performance.now() > until) break
      }
      return this.done
    }
    run() {
      while (!this.done) this.step()
      return this.result()
    }

    move(t) {
      const s = t.s,
        dt = DT,
        g = CFG.gravity
      if (t.out) {
        t.a += t.dir * t.w * dt
        t.vy -= 16 * dt
        t.x += t.vx * dt
        t.z += t.vz * dt
        t.y += t.vy * dt
        t.th = Math.min(1.4, t.th + dt * 1.6)
        if (t.y < -5.2) {
          t.y = -5.2
          t.vy *= -0.35
          t.vx *= 0.7
          t.vz *= 0.7
          t.w *= 0.7
        }
        return
      }
      if (t.stop) {
        // 縁が床をこすって止まる
        t.w *= 1 - 3 * dt
        t.a += t.dir * t.w * dt
        t.ph += t.dir * t.w * 0.12 * dt
        t.vx *= 1 - 2 * dt
        t.vz *= 1 - 2 * dt
        t.x += t.vx * dt
        t.z += t.vz * dt
        t.y = bowl(Math.hypot(t.x, t.z))
        if (Math.hypot(t.x, t.z) > this.R) this.fall(t)
        return
      }
      const N = load(s, t.w),
        grip = N / (s.m * g),
        spin = t.w / 60
      const v = Math.hypot(t.vx, t.vz),
        k = g * (2 * CFG.bowl + CFG.funnel / Math.sqrt(t.x * t.x + t.z * t.z + CFG.funnelCore ** 2))
      const drag = CFG.rollDrag * grip * (1 + 0.5 * s.ru) + (CFG.moveDrag * v * s.rad) / s.m
      const push = g * grip * CFG.wander * Math.sin(t.th),
        sw = t.dir * CFG.swirl * Math.min(spin, 1.3) * grip
      t.vx += (-k * t.x - drag * t.vx - t.z * sw + Math.cos(t.ph) * push) * dt
      t.vz += (-k * t.z - drag * t.vz + t.x * sw + Math.sin(t.ph) * push) * dt
      t.x += t.vx * dt
      t.z += t.vz * dt
      t.y = bowl(Math.hypot(t.x, t.z))
      t.w = Math.max(0, t.w - spinDecel(s, t.w, N) * dt)
      t.a += t.dir * t.w * dt
      t.th = Math.max(0.004, t.th + lean(s, t.w, t.th) * dt)
      t.ph += t.dir * Math.min(14, (s.m * g * s.h) / (s.I3 * Math.max(t.w, 1))) * dt // 首振り
      if (Math.hypot(t.x, t.z) > this.R) this.fall(t)
      else if (t.th > s.tiltMax || t.w < 1) {
        t.stop = true
        t.th = Math.min(t.th, s.tiltMax)
        this.emit('stop', { id: t.id })
        this.end(1 - t.id, 'stop')
      }
    }
    fall(t) {
      t.out = true
      t.vy = 3
      const v = Math.hypot(t.vx, t.vz) || 1,
        f = Math.max(1, 4.5 / v)
      t.vx *= f
      t.vz *= f
      this.emit('out', { id: t.id })
      this.end(1 - t.id, 'out')
    }
    /* 当たった側のいちばん外のブロックが削れる。遠心力で引っぱられているほど取れやすい */
    chip(t, ang, p, lv) {
      const a = ang + t.a,
        cx = Math.cos(a),
        cz = Math.sin(a)
      let best = -1,
        bv = -9
      for (let i = lv * 81; i < (lv + 1) * 81; i++)
        if (t.c[i] && !isAxis(i)) {
          const x = (i % 9) - 4,
            z = (((i / 9) | 0) % 9) - 4,
            v = x * cx + z * cz - 0.5 * Math.abs(x * cz - z * cx)
          if (v > bv) {
            bv = v
            best = i
          }
        }
      if (best < 0) return 0
      t.hurt[best] += p
      const m = t.c[best],
        x = (best % 9) - 4,
        z = (((best / 9) | 0) % 9) - 4
      const pull = CFG.centrifugal * MAT[m].w * t.w * t.w * Math.hypot(x, z) * S
      if (t.hurt[best] <= MAT[m].hp * (1 - Math.min(0.6, pull))) return 0
      const lost = [[best, m]]
      t.c[best] = 0
      const ok = linked(t.c)
      for (let i = 0; i < NV; i++)
        if (t.c[i] && !ok[i]) {
          lost.push([i, t.c[i]])
          t.c[i] = 0
        }
      t.s = stats(t.c)
      this.emit('break', { id: t.id, lost, x: t.x, y: t.y, z: t.z, a: t.a })
      return lost.length
    }
    collide() {
      const [A, B] = this.t
      this.cd -= DT
      if (A.out || B.out) return
      const dx = B.x - A.x,
        dz = B.z - A.z,
        d = Math.hypot(dx, dz) || 0.01
      // 同じ高さの段どうしで、いちばん先に触れる段を探す。張り出した段は、低い相手の上にかぶさる
      let lv = 0,
        rr = 0
      for (let y = 0; y < LV; y++) {
        const p = A.s.rims[y].rad,
          q = B.s.rims[y].rad
        if (p && q && p + q > rr) {
          rr = p + q
          lv = y
        }
      }
      if (d >= rr) return
      const ra = A.s.rims[lv],
        rb = B.s.rims[lv],
        at = (t) => t.s.rims[lv]
      const nx = dx / d,
        nz = dz / d,
        ov = rr - d,
        ma = 1.4 * Math.pow(A.s.m / 1.4, CFG.massPow),
        mb = 1.4 * Math.pow(B.s.m / 1.4, CFG.massPow),
        mt = ma + mb,
        mu = (ma * mb) / mt
      A.x -= (nx * ov * mb) / mt
      A.z -= (nz * ov * mb) / mt
      B.x += (nx * ov * ma) / mt
      B.z += (nz * ov * ma) / mt
      const vn = (A.vx - B.vx) * nx + (A.vz - B.vz) * nz,
        fresh = this.cd <= 0
      if (vn <= 0 && !fresh) return
      const ru = (ra.ru + rb.ru) / 2,
        rim = (t) => (t.stop ? 0 : (t.w * at(t).rad) / 78)
      let kick = 0
      if (fresh) {
        this.cd = CFG.hitGap
        const pow = (t) => (t.stop ? 0 : (CFG.kickBase + (1 - CFG.kickBase) * rim(t)) * at(t).atk)
        const ramp = Math.min(1, CFG.kickStart + ((1 - CFG.kickStart) * this.time) / CFG.kickRamp)
        kick =
          CFG.kick * ramp * (pow(A) + pow(B)) * (1 - 0.35 * ru) * (1 + CFG.kickSpread * (2 * this.rand() - 1))
      }
      const j = ((1 + CFG.bounce * (1 - 0.6 * ru)) * Math.max(vn, 0) + kick) * mu
      const f = CFG.rimFriction * (1 + 0.9 * ru)
      // 触れた縁どうしの速さの差。同じ向きに回ると正面からこすれ、逆向きだと歯車のように噛み合う
      const slip = A.dir * rim(A) + B.dir * rim(B),
        tj = j * f * clamp(slip, -1, 1)
      const ke = () => 0.5 * (ma * (A.vx ** 2 + A.vz ** 2) + mb * (B.vx ** 2 + B.vz ** 2)),
        k0 = ke()
      const give = (t) => 1 + CFG.slack * Math.max(0, 1 - t.w / CFG.slackSpin) + CFG.slackTilt * t.th
      const ga = give(A) / ma,
        gb = give(B) / mb
      A.vx -= (nx * j + nz * tj) * ga
      A.vz -= (nz * j - nx * tj) * ga
      B.vx += (nx * j + nz * tj) * gb
      B.vz += (nz * j - nx * tj) * gb
      if (!fresh) return
      // 弾いて増えた勢いは、回転のエネルギーから支払う
      // 相手の攻めが強いほど、多く支払う
      const gain = Math.max(0, ke() - k0) * 1.3,
        bite = rim(A) * rb.atk + rim(B) * ra.atk,
        wa = A.w,
        wb = B.w
      for (const [t, o] of [
        [A, B],
        [B, A],
      ]) {
        if (t.stop) continue
        const pay = (gain * rim(t) * at(o).atk) / (bite || 1)
        t.w = Math.sqrt(Math.max(0, t.w * t.w - (2 * pay) / t.s.I3))
        t.w = clamp(t.w - (t.dir * tj * at(t).rad) / t.s.I3, 0, CFG.omegaMax)
        // 重心から離れた高さを打たれるほど、大きく傾く
        t.th += (CFG.hitTilt * j * (CFG.hitArm + Math.abs(at(t).y - t.s.h))) / (t.s.I3 * Math.max(t.w, 8))
      }
      const an = Math.atan2(nz, nx),
        sa = ra.atk,
        sb = rb.atk
      const hit = this.emit('hit', { p: j, x: A.x + nx * ra.rad, z: A.z + nz * ra.rad, nx, nz, lv, yuko: -1 })
      const lost = [
        this.chip(A, an, j * CFG.chip * sb, lv),
        this.chip(B, an + Math.PI, j * CFG.chip * sa, lv),
      ]
      if (this.over || this.time - this.lastYuko < CFG.yuko.gap) return
      const hurt = [(wa - A.w) / A.w0, (wb - B.w) / B.w0].map(
        (v, i) => v / CFG.yuko.spin + lost[i] / CFG.yuko.blocks,
      )
      const v = hurt[0] > hurt[1] ? 0 : 1
      if (hurt[v] >= 1 && hurt[v] > hurt[1 - v] * 1.15) {
        hit.yuko = 1 - v
        this.t[1 - v].yuko++
        this.lastYuko = this.time
      }
    }
    step() {
      this.time += DT
      if (!this.over) {
        const want = clamp(
          Math.floor((this.time - CFG.shrinkAt) / CFG.shrinkEvery) + 1,
          0,
          CFG.ring.length - 1,
        )
        if (want > this.stage) {
          this.stage = want
          this.R = CFG.ring[want]
          this.emit('shrink', { R: this.R, stage: want })
        }
      }
      // 同時に倒れたときに片方だけ有利にならないよう、毎回順番を入れ替える
      const o = this.n & 1
      this.move(this.t[o])
      this.move(this.t[1 - o])
      this.collide()
      if (!this.over && this.time > CFG.timeLimit) {
        const [A, B] = this.t,
          d = A.yuko - B.yuko || A.w / A.w0 - B.w / B.w0
        this.end(d >= 0 ? 0 : 1, 'time')
      }
      if (++this.n % REC === 0) this.record()
      if (this.over && this.time > this.over.time + TAIL) this.done = true
    }
    /* 記録と、演出のための見せ場リスト */
    result() {
      const o = this.over,
        keys = []
      for (const e of this.ev)
        if (e.k === 'hit' && e.yuko >= 0) keys.push({ type: 'yuko', time: e.time, win: e.yuko, hit: e })
      let last = null
      if (o.why === 'out')
        for (const e of this.ev) if (e.k === 'hit' && e.time <= o.time && e.time > o.time - 1.8) last = e
      const t0 = last ? last.time : o.time
      const fin = { type: o.why === 'out' ? 'ippon' : 'end', time: t0, win: o.win, hit: last }
      return {
        shots: this.shots,
        seed: this.seed,
        buf: this.buf,
        frames: this.frames,
        w0: this.w0,
        ev: this.ev,
        over: o,
        end: this.time,
        yuko: this.t.map((t) => t.yuko),
        keys: [...keys.filter((k) => Math.abs(k.time - t0) > 0.8), fin].sort((a, b) => a.time - b.time),
      }
    }
  }

  /* 記録の time 秒目のコマ i の姿勢を out に書く */
  function sample(rec, time, i, out) {
    const f = clamp(time / (DT * REC), 0, rec.frames - 1.001),
      k = f | 0,
      u = f - k
    const p = (k * 2 + i) * FIELDS,
      q = p + FIELDS * 2,
      b = rec.buf,
      l = (n) => b[p + n] + (b[q + n] - b[p + n]) * u
    out.x = l(0)
    out.y = l(1)
    out.z = l(2)
    out.w = l(3)
    out.a = l(4)
    out.th = l(5)
    out.ph = l(6)
    out.out = b[p + 7] === 2
    out.stop = b[p + 7] === 1
    out.rad = b[p + 8]
    return out
  }

  const api = { Sim, sample, judge, soloLife, launchOmega, critical, bowl, rng }
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.BB_SIM = api
})(typeof self === 'undefined' ? globalThis : self)
