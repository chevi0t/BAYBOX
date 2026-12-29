/* 接触の多さを測る。使い方: node scripts/contact.js [試合数] [設定=値 ...] */
const CFG = require('../src/config.js')
for (const kv of process.argv.slice(3)) {
  const [k, v] = kv.split('=')
  CFG[k] = v.includes(',') ? v.split(',').map(Number) : +v
}
const { Sim, rng } = require('../src/sim.js')
const { DES, FOES } = require('../src/tops.js')
const r = rng(11),
  N = +process.argv[2] || 200
const all = [...Object.values(DES), ...FOES.map((f) => f.d)]
const shot = (d, dir, side) => {
  const a = (r() - 0.5) * 0.6
  return {
    d,
    dir,
    x: 0,
    z: side * CFG.startRadius,
    dx: Math.sin(a),
    dz: -side * Math.cos(a),
    power: 0.45 + r() * 0.5,
    err: (r() - 0.5) * 0.14,
  }
}
const q = (a, p) => a.sort((x, y) => x - y)[(a.length * p) | 0].toFixed(1)
for (const same of [true, false]) {
  const first = [],
    rate = [],
    gap = [],
    len = [],
    yuko = [],
    why = {}
  for (let i = 0; i < N; i++) {
    const dir = r() < 0.5 ? 1 : -1
    const s = new Sim(
      [shot(all[(r() * all.length) | 0], dir, 1), shot(all[(r() * all.length) | 0], same ? dir : -dir, -1)],
      (r() * 1e9) | 0,
    ).run()
    const h = s.ev.filter((e) => e.k === 'hit' && e.time <= s.over.time).map((e) => e.time),
      T = s.over.time
    first.push(h[0] ?? T)
    rate.push((h.length / T) * 10)
    len.push(T)
    yuko.push(s.yuko[0] + s.yuko[1])
    gap.push(Math.max(...[0, ...h].map((t, j, a) => (a[j + 1] ?? T) - t)))
    why[s.over.why] = (why[s.over.why] || 0) + 1
  }
  const f = (a) => [0.1, 0.5, 0.9].map((p) => q(a, p)).join(' / ')
  console.log(
    `${same ? '同じ向き' : '逆向き　'} 10秒あたり接触 ${f(rate)} | 最長の空白秒 ${f(gap)} | 初接触 ${f(first)} | 長さ ${f(len)} | 有効 ${f(yuko)}`,
    why,
  )
}
