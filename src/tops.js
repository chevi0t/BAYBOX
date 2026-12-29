/* コマの設計。9x9マスを下から5段、405文字。0なし 1木 2鉄 3ゴム 4刃 5羽 */
;(function (root) {
  const CFG = typeof require === 'function' ? require('./config.js') : root.BB_CFG
  const S = 0.34 // ボクセル1辺
  const LIFT_OFF = 0.34 // 床から下の段までの高さ
  const ix = (x, y, z) => y * 81 + z * 9 + x
  const LV = 5 // 段数
  const NV = 81 * LV
  const isAxis = (i) => i % 81 === 40
  const MAT = [
    null,
    { n: '木', c: '#ff6a3d', w: 1, hp: 1.0 },
    { n: '鉄', c: '#93a2b8', w: 3, hp: 2.6 },
    { n: 'ゴム', c: '#3a3350', w: 1.5, hp: 2.2 },
    { n: '刃', c: '#f3fbff', w: 2, hp: 1.9 },
    { n: '羽', c: '#5fd3e0', w: 0.5, hp: 0.7 },
  ]

  /* 中心からの距離で、内周・中周・外周に分ける。はみ出しは -1 */
  const ZONES = ['内周', '中周', '外周']
  const distOf = (i) => Math.hypot((i % 9) - 4, (((i / 9) | 0) % 9) - 4)
  const zoneOf = (i) => {
    const d = distOf(i)
    return d > CFG.limit.radius ? -1 : d < CFG.zone.inner ? 0 : d < CFG.zone.middle ? 1 : 2
  }
  /* はみ出しを消し、軸をいちばん上の段まで通す。3段だった頃の設計は上に空の段を足す */
  const clip = (d) => {
    const c = [...d.padEnd(NV, '0')].map((v, i) => (zoneOf(i) < 0 || isAxis(i) ? '0' : v))
    let top = 0
    c.forEach((v, i) => +v && (top = (i / 81) | 0))
    for (let y = 0; y <= top; y++) c[y * 81 + 40] = '2'
    return c.join('')
  }
  const mk = (f) => {
    let s = ''
    for (let y = 0; y < LV; y++)
      for (let z = -4; z < 5; z++) for (let x = -4; x < 5; x++) s += f(x, y, z, Math.hypot(x, z)) || 0
    return clip(s)
  }

  const cross = (x, z) => !x || !z
  /* 段ごとに書けるようにする。rows[0] がいちばん下 */
  const tower = (...rows) => mk((x, y, z, d) => (rows[y] ? rows[y](d, x, z) : 0))
  const core = (d) => (d < 1.5 ? 1 : 0)
  const iron = (d) => (d < 1.5 ? 2 : 0)

  const DES = {
    maru: tower(core, (d) => (d < 3.5 ? 1 : d < 3.7 ? 2 : 0), core),
    toge: tower(
      core,
      (d, x, z) => (d < 2.3 ? 1 : d < 2.9 ? 2 : cross(x, z) ? (d > 3.5 ? 4 : 2) : 0),
      (d, x, z) => (d < 1.5 || (cross(x, z) && d < 3.5) ? 1 : 0),
    ),
    omo: tower(iron, (d) => (d < 1.5 ? 1 : d < 3.2 ? 2 : 0)),
    hane: tower(
      core,
      (d, x, z) => (d < 1.5 || (cross(x, z) && d < 3.5) ? 1 : d < 3.7 ? 5 : 0),
      (d, x, z) => (d < 1.5 ? 1 : cross(x, z) && d < 3.5 ? 5 : 0),
    ),
    tou: tower(
      core,
      core,
      (d) => (d < 2.9 ? 1 : 0),
      (d) => (d < 2.9 ? 1 : d < 3.7 ? 2 : 0),
    ),
  }

  const FOES = [
    {
      n: 'まるたん',
      t: '木だけの入門者',
      col: '#ffffff',
      sk: 0.15,
      d: tower(core, (d) => (d < 2.9 ? 1 : 0)),
    },
    {
      n: 'カドまる',
      dir: -1,
      t: '角で弾く四角いやつ',
      col: '#ff8fc4',
      sk: 0.35,
      d: tower(core, (d, x, z) => (Math.max(Math.abs(x), Math.abs(z)) < 3 ? (d > 2.7 ? 2 : 1) : 0), core),
    },
    {
      n: 'ゴムすけ',
      t: '二段のゴムで受け止める',
      col: '#35c08a',
      sk: 0.5,
      d: tower(
        iron,
        (d) => (d < 2.9 ? 1 : d < 3.7 ? 3 : 0),
        (d) => (d < 1.5 ? 1 : 0),
      ),
    },
    {
      n: 'ドスコイ',
      dir: -1,
      t: '低くて重い山',
      col: '#ffd23d',
      sk: 0.6,
      d: tower(
        (d) => (d < 2.9 ? 2 : 0),
        (d) => (d < 1.5 ? 2 : d < 3.2 ? 1 : 0),
        core,
      ),
    },
    {
      n: 'かざぐるま',
      dir: -1,
      t: '羽で浮き、上から叩く',
      col: '#8d6bff',
      sk: 0.8,
      d: tower(
        core,
        (d) => (d < 2.9 ? 1 : 0),
        (d, x, z) => (d < 1.5 ? 1 : cross(x, z) && d <= 4 ? 4 : d < 3.7 ? 5 : 0),
      ),
    },
    {
      n: 'くろがね大将',
      t: '路地裏の王者',
      col: '#c22a2a',
      sk: 1,
      d: tower(
        iron,
        (d) => (d < 1.5 ? 1 : d < 2.9 ? 2 : d < 3.7 ? 1 : 0),
        (d, x, z) => (d < 2.3 ? 1 : cross(x, z) && d <= 4 ? 4 : 0),
        core,
      ),
    },
  ]

  /* 対称配置。1マス置くと、写る先のマスすべてを返す */
  const SYMS = {
    none: { n: 'なし', f: (x, z) => [[x, z]] },
    mirror: {
      n: '左右',
      f: (x, z) => [
        [x, z],
        [-x, z],
      ],
    },
    point: {
      n: '点対称',
      f: (x, z) => [
        [x, z],
        [-x, -z],
      ],
    },
    quarter: {
      n: '1/4回転',
      f: (x, z) => [
        [x, z],
        [-z, x],
        [-x, -z],
        [z, -x],
      ],
    },
    eighth: {
      n: '1/8鏡',
      f: (x, z) => [
        [x, z],
        [-z, x],
        [-x, -z],
        [z, -x],
        [-x, z],
        [z, x],
        [x, -z],
        [-z, -x],
      ],
    },
  }

  /* 軸とつながっていないブロックは支えがない */
  function linked(c) {
    const ok = new Uint8Array(NV),
      q = [...Array(LV)].map((_, y) => y * 81 + 40).filter((i) => +c[i])
    q.forEach((i) => (ok[i] = 1))
    while (q.length) {
      const i = q.pop(),
        x = i % 9,
        z = ((i / 9) | 0) % 9,
        y = (i / 81) | 0
      for (const [a, b, e] of [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ]) {
        const X = x + a,
          Y = y + b,
          Z = z + e
        if (X < 0 || X > 8 || Z < 0 || Z > 8 || Y < 0 || Y >= LV) continue
        const j = ix(X, Y, Z)
        if (+c[j] && !ok[j]) {
          ok[j] = 1
          q.push(j)
        }
      }
    }
    return ok
  }

  const SPOKE = [...Array(24)].map((_, i) => [Math.cos((i * Math.PI) / 12), Math.sin((i * Math.PI) / 12)])

  /* ボクセルの並びから、質量・慣性モーメント・重心・風を受ける面などを求める */
  function stats(c) {
    let W = 0,
      I = 0,
      mx = 0,
      mz = 0,
      my = 0,
      yy = 0,
      n = 0,
      drag = 0,
      wing = 0,
      tiltMax = 1.2
    // 段ごとの輪郭。中心から24方向の、いちばん外の素材と距離
    const lv = [...Array(LV)].map((_, y) => ({
      on: !!+c[y * 81 + 40],
      far: new Float32Array(24).fill(0.5),
      fm: new Uint8Array(24).fill(2),
    }))
    for (let i = 0; i < NV; i++) {
      const m = +c[i]
      if (!m) continue
      const x = (i % 9) - 4,
        z = (((i / 9) | 0) % 9) - 4,
        y = (i / 81) | 0
      const w = MAT[m].w,
        d2 = x * x + z * z,
        d = Math.sqrt(d2),
        hy = LIFT_OFF + (y + 0.5) * S
      n++
      W += w
      I += w * (d2 + 1 / 6)
      mx += w * x
      mz += w * z
      my += w * hy
      yy += w * hy * hy
      if (m === 5) wing += d2 * S * S
      if (d) {
        tiltMax = Math.min(tiltMax, Math.atan2(LIFT_OFF + y * S, (d + 0.5) * S))
        // 横に開いた面が、回る向きに風を切る
        for (const [a, b] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const X = x + a,
            Z = z + b
          if (Math.abs(X) < 5 && Math.abs(Z) < 5 && +c[ix(X + 4, y, Z + 4)]) continue
          const nt = Math.abs(-a * z + b * x) / d
          drag += nt * nt * (d * S) ** 3 * S * S * (m === 5 ? 1.6 : 1)
        }
        for (let k = 0; k < 24; k++) {
          const p = x * SPOKE[k][0] + z * SPOKE[k][1],
            q = Math.abs(x * SPOKE[k][1] - z * SPOKE[k][0])
          if (q < 0.62 && p + 0.5 > lv[y].far[k]) {
            lv[y].far[k] = p + 0.5
            lv[y].fm[k] = m
          }
        }
      }
    }
    const rims = lv.map(({ on, far, fm }, y) => {
      let me = 0,
        mxr = 0,
        bl = 0,
        ru = 0
      for (let k = 0; k < 24; k++) {
        me += far[k] / 24
        mxr = Math.max(mxr, far[k])
        bl += (fm[k] === 4) / 24
        ru += (fm[k] === 3) / 24
      }
      return {
        y: LIFT_OFF + (y + 0.5) * S,
        rad: on ? (me * 0.4 + mxr * 0.6) * S : 0, // 0 はその段が無い
        ru,
        atk: 0.65 + 0.75 * Math.min((mxr - me) / me, 1) + 1.1 * bl - 0.25 * ru,
      }
    })
    const main = rims.reduce((a, b) => (b.rad > a.rad ? b : a)) // いちばん張り出した段
    const m = W / 50,
      I3 = (I * S * S) / 50,
      h = my / W
    return {
      n,
      W,
      m,
      I3,
      h,
      drag,
      wing,
      tiltMax,
      rims,
      ru: main.ru,
      I1: I3 / 2 + yy / 50, // 軸先まわりに倒れる向きの慣性
      mx: mx / W,
      mz: mz / W,
      e: Math.hypot(mx, mz) / W,
      rad: main.rad,
      atk: main.atk,
    }
  }

  const within = (s) => s.W <= CFG.limit.weight && s.n <= CFG.limit.count
  const api = {
    S,
    LV,
    NV,
    LIFT_OFF,
    MAT,
    DES,
    FOES,
    mk,
    ix,
    isAxis,
    linked,
    stats,
    within,
    ZONES,
    zoneOf,
    clip,
    SYMS,
  }
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.BB_TOPS = api
})(typeof self === 'undefined' ? globalThis : self)
