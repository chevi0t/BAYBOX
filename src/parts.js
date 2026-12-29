/* パーツ。内周・中周・外周の区分と段を単位に置く。隣の区分や上の段にまたがるものもある。
   中身はボクセルなので、重さ・慣性・風・当たりは、1個ずつ組んだコマとまったく同じ計算になる。
   f(x, y, z, d) は中心からの位置と距離を受けて素材番号を返す。y はパーツの下端を0とする段 */
;(function (root) {
  const T = typeof require === 'function' ? require('./tops.js') : root.BB_TOPS
  const { zoneOf, isAxis, clip, LV, NV } = T
  const cross = (x, z) => !x || !z
  const ring = (d) => d < 3.7
  // 4方向の腕を基準の向きに揃える。u は中心からの距離、v は回る向きのずれ
  const arm = (x, z) => (Math.abs(x) >= Math.abs(z) ? (x > 0 ? [x, z] : [-x, -z]) : z > 0 ? [z, -x] : [-z, x])

  // prettier-ignore
  const LIST = [
    // 内周
    { id: 'in-wood', zones: [0], n: '木の芯', f: () => 1 },
    { id: 'in-iron', zones: [0], n: '鉄の芯', f: () => 2 },
    { id: 'in-light', zones: [0], n: '十字の芯', f: (x, y, z) => (cross(x, z) ? 1 : 0) },
    { id: 'in-tall', zones: [0], h: 3, n: '高い芯', f: (x, y, z) => (y === 1 ? (cross(x, z) ? 1 : 0) : 1) },
    // 中周
    { id: 'mid-wood', zones: [1], n: '木の輪', f: () => 1 },
    { id: 'mid-iron', zones: [1], n: '鉄の輪', f: () => 2 },
    { id: 'mid-arm', zones: [1], n: '木の腕', f: (x, y, z, d) => (d < 2.5 ? 1 : 0) },
    { id: 'mid-wing', zones: [1], n: '羽の輪', f: (x, y, z) => (cross(x, z) ? 1 : 5) },
    // 外周
    { id: 'out-wood', zones: [2], n: '木の輪', f: (x, y, z, d) => (ring(d) ? 1 : 0) },
    { id: 'out-stud', zones: [2], n: '鉄びょう', f: (x, y, z, d) => (ring(d) ? (d > 3.5 ? 2 : 1) : 0) },
    { id: 'out-iron', zones: [2], n: '鉄の輪', f: (x, y, z, d) => (ring(d) ? (d < 3.1 ? 1 : 2) : 0) },
    { id: 'out-rubber', zones: [2], n: 'ゴムの輪', f: (x, y, z, d) => (ring(d) ? 3 : 0) },
    { id: 'out-blade', zones: [2], n: '四枚刃', f: (x, y, z, d) => (d > 3.9 ? 4 : d < 3.2 ? 1 : 0) },
    { id: 'out-claw', zones: [2], n: 'ねじれ爪', f: (x, y, z) => { const v = arm(x, z)[1]; return v === 0 ? 2 : v === 1 ? 4 : 0 } },
    { id: 'out-fin', zones: [2], h: 2, n: '縦羽', f: (x, y, z) => (cross(x, z) ? (y ? 5 : 1) : 0) },
    { id: 'out-helix', zones: [2], h: 3, n: 'らせん刃', f: (x, y, z) => { const v = arm(x, z)[1]; return v === y - 1 ? 4 : v === y - 2 || (!y && !v) ? 1 : 0 } },
    // 内周 + 中周
    { id: 'im-cross', zones: [0, 1], n: '鉄の十字', f: (x, y, z, d) => (cross(x, z) ? 2 : d < 2.5 ? 1 : 0) },
    { id: 'im-dome', zones: [0, 1], h: 2, n: '山型', f: (x, y, z, d) => (y ? (d < 1.5 ? 2 : 0) : 1) },
    { id: 'im-funnel', zones: [0, 1], h: 2, n: '漏斗型', f: (x, y, z, d) => (y || d < 1.5 ? 1 : 0) },
    // 中周 + 外周
    { id: 'mo-wing', zones: [1, 2], n: '大羽根', f: (x, y, z, d) => (ring(d) ? (d > 3.5 ? 2 : cross(x, z) ? 1 : 5) : 0) },
    { id: 'mo-star', zones: [1, 2], n: '手裏剣', f: (x, y, z, d) => { const v = arm(x, z)[1]; return v === 0 ? (d > 3.5 ? 4 : 2) : v === 1 && d < 3.5 ? 4 : 0 } },
    { id: 'mo-hammer', zones: [1, 2], n: '四つ槌', f: (x, y, z, d) => (d > 3.9 ? (cross(x, z) ? 2 : 1) : d < 3.2 && Math.abs(x) !== Math.abs(z) ? 1 : 0) },
    { id: 'mo-hat', zones: [1, 2], h: 2, n: 'かさ', f: (x, y, z, d) => (y ? (d < 3.2 ? 1 : 0) : d > 2.95 && ring(d) ? 1 : 0) },
    // 内周 + 中周 + 外周
    { id: 'all-cone', zones: [0, 1, 2], h: 3, n: '円すい', f: (x, y, z, d) => (d < [3.7, 2.9, 1.5][y] ? 1 : 0) },
    { id: 'all-cup', zones: [0, 1, 2], h: 3, n: 'さかずき', f: (x, y, z, d) => (y === 2 ? (d > 1.9 && ring(d) ? 1 : 0) : d < [1.5, 2.9][y] ? 1 : 0) },
  ]
  for (const p of LIST) {
    p.h = p.h || 1
    p.v = [] // [下端の段を0とした番号, 素材]
    const own = new Set()
    for (let i = 0; i < 81 * p.h; i++) {
      if (isAxis(i) || !p.zones.includes(zoneOf(i))) continue
      const x = (i % 9) - 4,
        y = (i / 81) | 0,
        z = (((i / 9) | 0) % 9) - 4
      const m = p.f(x, y, z, Math.hypot(x, z))
      if (m) {
        p.v.push([i, m])
        own.add(y * 3 + zoneOf(i))
      }
    }
    p.slots = [...own].map((k) => [(k / 3) | 0, k % 3]) // 実際に占める [段, 区分]
    p.m = Object.fromEntries(p.v)
  }
  const BY = Object.fromEntries(LIST.map((p) => [p.id, p]))
  const CELLS = [0, 1, 2].map((z) => [...Array(81).keys()].filter((i) => !isAxis(i) && zoneOf(i) === z))
  // 同じ形に見えるものは、1段のパーツの組み合わせとして読む
  const ORDER = [...LIST].sort((a, b) => a.h - b.h || b.slots.length - a.slots.length)

  /* 各段・各区分に入っているもの。{p, y} はパーツと下端の段、null は空、false は崩れた形(ボクセル編集) */
  function find(d) {
    const out = [...Array(LV)].map((_, y) => CELLS.map((l) => (l.some((i) => +d[y * 81 + i]) ? false : null)))
    for (const p of ORDER)
      for (let y = 0; y + p.h <= LV; y++)
        if (p.slots.every(([k, z]) => out[y + k][z] === false) && same(d, p, y))
          for (const [k, z] of p.slots) out[y + k][z] = { p, y }
    return out
  }
  const base = (p, y) => Math.min(y, LV - p.h)
  const same = (d, p, b) =>
    p.slots.every(([k, z]) => CELLS[z].every((i) => +d[(b + k) * 81 + i] === (p.m[k * 81 + i] || 0)))
  const has = (d, p, y) => same(d, p, base(p, y))

  /* y段目を下端にして取り付ける。同じ段で隣の区分にまたがっていた相手は外し、内側だけ木で埋めて支えを残す */
  function mount(d, p, y) {
    const now = find(d),
      c = [...d],
      b = base(p, y)
    const fill = (l, z, m) => CELLS[z].forEach((i) => (c[l * 81 + i] = String(m(i))))
    const mine = (l, z) => p.slots.some(([k, w]) => b + k === l && w === z)
    for (const [k, z] of p.slots) {
      const l = b + k,
        q = now[l][z]
      if (q)
        for (const [j, w] of q.p.slots) if (q.y + j === l && !mine(l, w)) fill(l, w, () => (w < z ? 1 : 0))
    }
    for (const [k, z] of p.slots) fill(b + k, z, (i) => p.m[k * 81 + i] || 0)
    return clip(c.join(''))
  }
  function unmount(d, p, y) {
    const c = [...d],
      b = base(p, y)
    for (const [k, z] of p.slots) for (const i of CELLS[z]) c[(b + k) * 81 + i] = '0'
    return clip(c.join(''))
  }
  /* 段どうしを入れ替える / 空にする */
  function swapLevels(d, a, b) {
    const l = [...Array(LV)].map((_, y) => d.slice(y * 81, y * 81 + 81))
    ;[l[a], l[b]] = [l[b], l[a]]
    return clip(l.join(''))
  }
  const clearLevel = (d, y) => clip(d.slice(0, y * 81) + '0'.repeat(81) + d.slice(y * 81 + 81))
  /* build([段, id], ...) */
  const build = (...list) => list.reduce((d, [y, id]) => mount(d, BY[id], y), clip('0'.repeat(NV)))

  const api = { LIST, BY, find, has, mount, unmount, swapLevels, clearLevel, build }
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.BB_PARTS = api
})(typeof self === 'undefined' ? globalThis : self)
