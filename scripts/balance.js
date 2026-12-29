/* 総当たりで勝率・決着の内訳・計算時間を出す。使い方: node scripts/balance.js [試合数] [設定=値 ...]
   例: node scripts/balance.js 100 kick=3 timing.spinLoss=0.2 */
const { Sim, soloLife, launchOmega, critical, rng } = require('../src/sim.js')
const { DES, FOES, stats, within, mk } = require('../src/tops.js')
const CFG = require('../src/config.js')
for (const kv of process.argv.slice(3)) {
  const [k, v] = kv.split('='),
    p = k.split('.'),
    l = p.pop()
  p.reduce((o, i) => o[i], CFG)[l] = +v
}
const N = +process.argv[2] || 60,
  r = rng(7)
const heavy = mk((x, y, z, d) => (y === 1 && d < 3.2 ? 2 : 0))
const all = { ...DES, 全部鉄: heavy }
FOES.forEach((f) => (all[f.n] = f.d))
const names = Object.keys(all)
const shot = (d, side, err) => {
  const a = (r() - 0.5) * 0.6
  return {
    d,
    dir: r() < 0.5 ? 1 : -1,
    x: 0,
    z: side * CFG.startRadius,
    dx: Math.sin(a),
    dz: -side * Math.cos(a),
    power: 0.45 + r() * 0.5,
    err,
  }
}
const play = (a, b, ea, eb) => {
  const t = performance.now(),
    s = new Sim([shot(a, 1, ea), shot(b, -1, eb)], (r() * 1e9) | 0).run()
  s.ms = performance.now() - t
  return s
}
console.log('設計         重さ 個数 初速 限界 持ち 上限内')
for (const n of names) {
  const s = stats(all[n])
  console.log(
    n.padEnd(8, '　'),
    s.W,
    s.n,
    launchOmega(s).toFixed(0),
    critical(s).toFixed(0),
    soloLife(s).toFixed(1),
    within(s),
  )
}
const TN = Math.max(5, Math.ceil(300 / N))
const why = {},
  ms = [],
  len = [],
  yk = []
console.log('\n勝率(行の側)', names.join(' '))
for (const a of names) {
  let row = [],
    sum = 0
  for (const b of names) {
    let w = 0
    for (let i = 0; i < N; i++) {
      const s = play(all[a], all[b], (r() - 0.5) * 0.14, (r() - 0.5) * 0.14)
      w += s.over.win === 0
      why[s.over.why] = (why[s.over.why] || 0) + 1
      ms.push(s.ms)
      len.push(s.over.time)
      yk.push(s.yuko[0] + s.yuko[1])
    }
    row.push(((w / N) * 100).toFixed(0).padStart(4))
    sum += w / N
  }
  console.log(a.padEnd(8, '　'), row.join(''), '  平均', ((sum / names.length) * 100).toFixed(0))
}
const q = (a, p) => a.sort((x, y) => x - y)[(a.length * p) | 0].toFixed(1)
console.log(
  '\n決着',
  why,
  '\n計算ms 中央/99%',
  q(ms, 0.5),
  q(ms, 0.99),
  '\n長さ 10/50/90%',
  q(len, 0.1),
  q(len, 0.5),
  q(len, 0.9),
  '\n有効/試合',
  q(yk, 0.1),
  q(yk, 0.5),
  q(yk, 0.9),
)
for (const e of [0, 0.09, 0.18, 0.33]) {
  let w = 0
  for (let i = 0; i < N * TN; i++) w += play(DES.maru, DES.maru, e * (i & 1 ? 1 : -1), 0.06).over.win === 0
  console.log(`同じコマで目押しが${e}秒ずれ(相手は0.06秒) 勝率`, ((w / N / TN) * 100).toFixed(0))
}
