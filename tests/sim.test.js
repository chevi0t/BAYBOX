const test = require('node:test')
const assert = require('node:assert')
const { Sim, sample, judge, soloLife, launchOmega, critical } = require('../src/sim.js')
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

test('パーツ: どれも支えがあれば外れず、重心は真ん中で、取り外すと元に戻る', () => {
  for (const p of PARTS.LIST) {
    const z = p.zones[0]
    const list = [0, 1, 2].flatMap((y) => (z ? [[y, 'in-wood']] : y ? [] : [[y, 'in-wood']]))
    if (z === 2) list.push([1, 'mid-wood'])
    const d = PARTS.build(...list),
      e = PARTS.mount(d, p, 1),
      ok = linked(e)
    assert.ok(
      [...e].every((c, i) => c === '0' || ok[i]),
      p.n + ' が外れる',
    )
    assert.ok(stats(e).e < 1e-9, p.n)
    assert.ok(PARTS.has(e, p, 1), p.n)
    assert.equal(clip(e), e)
    if (z === 2) assert.equal(PARTS.unmount(e, p, 1), d, p.n)
  }
})

test('パーツ: 隣の区分にまたがる相手を外すと、内側は木で埋まる', () => {
  const d = PARTS.build([0, 'in-wood'], [0, 'mo-star'])
  const e = PARTS.mount(d, PARTS.BY['out-blade'], 0)
  assert.deepEqual(
    PARTS.find(e)[0].map((q) => q.p.id),
    ['in-wood', 'mid-wood', 'out-blade'],
  )
})

test('段: 入れ替えと空にする操作、3段だった頃の保存データの読み込み', () => {
  const d = PARTS.build([0, 'in-wood'], [1, 'in-iron'], [1, 'mid-wood'])
  assert.equal(PARTS.swapLevels(PARTS.swapLevels(d, 0, 1), 0, 1), d)
  assert.equal(PARTS.clearLevel(d, 1), PARTS.build([0, 'in-wood']))
  assert.equal(clip(d.slice(0, 243)), d)
})

test('高さ: 背が高いほど倒れやすく、張り出しは低い相手の上にかぶさる', () => {
  const disc = (y) => mk((x, Y, z, d) => (Y === y && d < 3.7 ? 1 : Y <= y && d < 1.5 ? 1 : 0))
  assert.ok(critical(stats(disc(4))) > critical(stats(disc(1))))
  const contact = (a, b) => {
    const s = new Sim(
      [
        { ...shots()[0], d: a },
        { ...shots()[1], d: b },
      ],
      1,
    )
    let near = 9
    while (!s.done && s.time < 1.2) {
      s.step()
      near = Math.min(near, Math.hypot(s.t[0].x - s.t[1].x, s.t[0].z - s.t[1].z))
    }
    return near
  }
  assert.ok(contact(disc(3), disc(0)) < contact(disc(1), disc(1)) - 0.3)
})
