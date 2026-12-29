/* 上限内のパーツの組み合わせを無作為に戦わせ、パーツごとの勝率を出す。使い方: node scripts/parts.js [秒] */
const { LIST, build, mount, has } = require('../src/parts.js')
const { stats, within, linked } = require('../src/tops.js')
const { Sim, rng } = require('../src/sim.js')
const CFG = require('../src/config.js')
const r = rng(3)
// 上限内に収まり、どこも外れない2〜4段のコマを無作為に組む
const all = []
while (all.length < 260) {
  let d = build([0, r() < 0.5 ? 'in-wood' : 'in-iron'])
  const s = []
  for (let y = 0; y < 4; y++) {
    if (y && r() < 0.35) break
    for (const zones of [[0], [1], [2]])
      if (r() < (zones[0] ? 0.55 : 0.9)) {
        const l = LIST.filter((p) => p.zones[0] === zones[0]),
          p = l[(r() * l.length) | 0]
        d = mount(d, p, y)
        s.push([p, y])
      }
  }
  const t = stats(d),
    ok = linked(d)
  if (!within(t) || t.rad < 0.9 || [...d].some((c, i) => +c && !ok[i])) continue
  all.push({ s: s.filter(([p, y]) => has(d, p, y)), d, w: 0, n: 0, t })
}
const shot = (d, side) => {
  const a = (r() - 0.5) * 0.6
  return {
    d,
    dir: r() < 0.5 ? 1 : -1,
    x: 0,
    z: side * CFG.startRadius,
    dx: Math.sin(a),
    dz: -side * Math.cos(a),
    power: 0.45 + r() * 0.5,
    err: (r() - 0.5) * 0.14,
  }
}
const until = Date.now() + (+process.argv[2] || 20) * 1000
while (Date.now() < until) {
  const a = all[(r() * all.length) | 0],
    b = all[(r() * all.length) | 0]
  const w = new Sim([shot(a.d, 1), shot(b.d, -1)], (r() * 1e9) | 0).run().over.win
  a.n++
  b.n++
  ;(w ? b : a).w++
}
const pct = (l) => ((l.reduce((a, o) => a + o.w, 0) / l.reduce((a, o) => a + o.n, 0)) * 100).toFixed(0) + '%'
console.log(`コマ ${all.length} / 試合 ${all.reduce((a, o) => a + o.n, 0) / 2}`)
const by = (n, f) =>
  console.log(
    n,
    [...new Set(all.map(f))]
      .sort((a, b) => a - b)
      .map((k) => `${k}: ${pct(all.filter((o) => f(o) === k))}`)
      .join('  '),
  )
by('重さ', (o) => Math.round(o.t.W / 25) * 25)
by('段数', (o) => o.t.rims.filter((q) => q.rad).length)
by('張り出した段', (o) => o.t.rims.reduce((m, q, i, l) => (q.rad > l[m].rad ? i : m), 0) + 1)
for (const p of LIST) {
  const l = all.filter((o) => o.s.some((q) => q[0] === p))
  console.log(p.zones.join('+').padEnd(4), l.length ? pct(l) : '-', p.n)
}
all.sort((a, b) => b.w / b.n - a.w / a.n)
for (const o of [...all.slice(0, 12), ...all.slice(-4)])
  console.log(pct([o]), o.t.W, o.s.map(([p, y]) => y + 1 + p.n).join(' '))
