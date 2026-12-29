/* 上限内のパーツの組み合わせを無作為に戦わせ、パーツごとの勝率を出す。使い方: node scripts/parts.js [秒] */
const { LIST, build } = require('../src/parts.js')
const { stats, within } = require('../src/tops.js')
const { Sim, rng } = require('../src/sim.js')
const CFG = require('../src/config.js')
const r = rng(3)
const at = (...z) => LIST.filter((p) => p.zones.join() === z.join())
const sets = []
for (const a of at(0)) for (const b of at(1)) for (const c of at(2)) sets.push([a, b, c])
for (const a of at(0, 1)) for (const c of at(2)) sets.push([a, c])
for (const a of at(0)) for (const b of at(1, 2)) sets.push([a, b])
const all = sets
  .map((s) => ({ s, d: build(s.map((p) => p.id)), w: 0, n: 0 }))
  .filter((o) => within(stats(o.d)))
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
console.log(`組み合わせ ${sets.length} / 上限内 ${all.length} / 試合 ${all.reduce((a, o) => a + o.n, 0) / 2}`)
for (const p of LIST) {
  const l = all.filter((o) => o.s.includes(p))
  console.log(p.zones.join('+').padEnd(4), l.length ? pct(l) : '上限超え', p.n)
}
all.sort((a, b) => b.w / b.n - a.w / a.n)
for (const o of [...all.slice(0, 12), ...all.slice(-4)])
  console.log(pct([o]), stats(o.d).W, o.s.map((p) => p.n).join(' '))
