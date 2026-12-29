const test = require('node:test')
const assert = require('node:assert')
const { Sim, sample, judge, soloLife, launchOmega } = require('../src/sim.js')
const { DES, FOES, SYMS, linked, stats, within, clip, mk } = require('../src/tops.js')
const PARTS = require('../src/parts.js')
const CFG = require('../src/config.js')

const shots = (o = {}, p = {}) => [
  { d: DES.maru, dir: 1, x: 0, z: 4.34, dx: 0, dz: -1, power: 0.7, err: 0, ...o },
  { d: DES.maru, dir: 1, x: 0, z: -4.34, dx: 0.1, dz: 0.99, power: 0.7, err: 0, ...p },
]

test('同じ条件なら同じ試合になり、分割して計算しても変わらない', () => {
  const a = new Sim(shots(), 5).run()
  const s = new Sim(shots(), 5)
  while (!s.advance(0)) {}
  const b = s.result()
  assert.deepEqual(a.over, b.over)
  assert.equal(a.frames, b.frames)
  assert.deepEqual(a.buf, b.buf)
})

test('どの試合も有限の値のまま必ず決着し、最後に見せ場がある', () => {
  const all = [...Object.values(DES), ...FOES.map((f) => f.d), mk(() => 0), clip(mk(() => 5))]
  let seed = 1
  for (const a of all)
    for (const b of all)
      for (const dir of [1, -1]) {
        const r = new Sim(shots({ d: a, dir, err: 0.4 }, { d: b, err: -0.4, power: 1 }), seed++).run()
        assert.ok(r.over && r.over.time <= CFG.timeLimit + 0.01)
        assert.ok(r.buf.subarray(0, r.frames * 18).every(Number.isFinite))
        assert.equal(r.keys.filter((k) => k.type !== 'yuko').length, 1)
        const loser = sample(r, r.over.time + 0.05, 1 - r.over.win, {})
        if (r.over.why === 'out') assert.ok(loser.out)
      }
})

test('見本と対戦相手はすべて上限内で、最外周の外にはみ出さない', () => {
  for (const d of [...Object.values(DES), ...FOES.map((f) => f.d)]) {
    assert.ok(within(stats(d)))
    assert.equal(d, clip(d))
  }
})

test('目押し: ずれるほど回転が落ちて傾き、早い・遅いで逆に曲がる', () => {
  assert.equal(judge(0).spin, 1)
  assert.ok(judge(0.1).spin > judge(0.3).spin)
  assert.ok(judge(0.3).tilt > judge(0.1).tilt)
  assert.ok(judge(0.2).turn > 0 && judge(-0.2).turn < 0)
})

test('同じ形なら、重い素材ほど初速が遅く、先に倒れる', () => {
  const shape = (m) => stats(mk((x, y, z, d) => (y === 1 && d < 3.2 ? m : 0)))
  assert.ok(launchOmega(shape(2)) < launchOmega(shape(1)))
  assert.ok(soloLife(shape(2)) < soloLife(shape(1)))
})

test('回転方向: 左右を裏返した試合は、鏡写しの同じ結果になる', () => {
  const run = (k) => {
    const s = new Sim(shots({ dir: k, dx: 0.2 * k, dz: -0.98 }, { dir: -k, dx: 0.1 * k }), 3)
    s.t.forEach((t) => ((t.a = 0), (t.ph = Math.PI / 2)))
    return s.run()
  }
  const a = run(1),
    b = run(-1)
  const p = sample(a, 2, 0, {}),
    q = sample(b, 2, 0, {})
  assert.ok(Math.abs(p.x + q.x) < 1e-3 && Math.abs(p.z - q.z) < 1e-3)
})

test('対称配置は写り先が揃う', () => {
  assert.equal(new Set(SYMS.eighth.f(1, 3).map(String)).size, 8)
  assert.deepEqual(SYMS.point.f(1, 3), [
    [1, 3],
    [-1, -3],
  ])
})

test('パーツ: 外周まで揃えた組み合わせは、すべて軸につながり重心も真ん中', () => {
  const at = (...z) => PARTS.LIST.filter((p) => p.zones.join() === z.join())
  const sets = []
  for (const a of at(0)) for (const b of at(1)) for (const c of at(2)) sets.push([a, b, c])
  for (const a of at(0, 1)) for (const c of at(2)) sets.push([a, c])
  for (const a of at(0)) for (const b of at(1, 2)) sets.push([a, b])
  for (const s of sets) {
    const d = PARTS.build(s.map((p) => p.id)),
      ok = linked(d),
      name = s.map((p) => p.n).join()
    assert.ok(
      [...d].every((c, i) => c === '0' || ok[i]),
      name + ' が外れる',
    )
    assert.ok(stats(d).e < 1e-9, name)
    assert.deepEqual([...new Set(PARTS.find(d))], s, name)
    assert.equal(clip(d), d)
  }
})

test('パーツ: またがるパーツの片側を替えると、残りは標準品で埋まる', () => {
  const d = PARTS.build(['in-wood', 'mo-wing'])
  const e = PARTS.mount(d, PARTS.BY['out-blade'])
  assert.deepEqual(
    PARTS.find(e).map((p) => p.id),
    ['in-wood', 'mid-wood', 'out-blade'],
  )
  assert.deepEqual(
    PARTS.find(PARTS.mount(e, PARTS.BY['im-disc'])).map((p) => p.id),
    ['im-disc', 'im-disc', 'out-blade'],
  )
  assert.equal(PARTS.build(['in-wood', 'mid-wood', 'out-stud']), DES.maru)
})
