/* パーツ。内周・中周・外周の3区分のどれか、または隣り合う2区分にまたがる。中身はボクセルなので、
   重さ・個数・慣性・風は、ボクセルから組んだコマとまったく同じ計算になる。
   f(x, y, z, d) は中心からの位置と距離を受けて素材番号を返す。y は 0 下 / 1 中 / 2 上 */
;(function (root) {
  const { mk, zoneOf, isAxis } = typeof require === 'function' ? require('./tops.js') : root.BB_TOPS
  const cross = (x, z) => !x || !z
  const diag = (x, z) => Math.abs(x) === Math.abs(z)
  // 1/4回転しても同じになる、片側にねじれた形
  const twist = (x, z) =>
    (x > 0 && z === -1) || (z > 0 && x === 1) || (x < 0 && z === 1) || (z < 0 && x === -1)

  const LIST = [
    // 内周
    { id: 'in-wood', zones: [0], n: '木の芯', f: (x, y) => (y < 2 ? 1 : 0) },
    { id: 'in-iron', zones: [0], n: '鉄の芯', f: (x, y) => (y === 1 ? 2 : 0) },
    { id: 'in-low', zones: [0], n: '低重心', f: (x, y) => (y === 0 ? 2 : y === 1 ? 1 : 0) },
    { id: 'in-light', zones: [0], n: '十字の芯', f: (x, y, z) => (y === 1 && cross(x, z) ? 1 : 0) },
    // 中周
    { id: 'mid-wood', zones: [1], n: '木の輪', f: (x, y) => (y === 1 ? 1 : 0) },
    { id: 'mid-iron', zones: [1], n: '鉄の輪', f: (x, y) => (y === 1 ? 2 : 0) },
    {
      id: 'mid-arm',
      zones: [1],
      n: '木の腕',
      f: (x, y, z, d) => (y === 1 && d < 2.5 ? 1 : 0),
    },
    { id: 'mid-wing', zones: [1], n: '羽の輪', f: (x, y, z) => (y === 1 ? (cross(x, z) ? 1 : 5) : 0) },
    // 外周
    { id: 'out-wood', zones: [2], n: '木の輪', f: (x, y, z, d) => (y === 1 && d < 3.7 ? 1 : 0) },
    {
      id: 'out-stud',
      zones: [2],
      n: '鉄びょう',
      f: (x, y, z, d) => (y === 1 && d < 3.7 ? (d > 3.5 ? 2 : 1) : 0),
    },
    {
      id: 'out-iron',
      zones: [2],
      n: '鉄の輪',
      f: (x, y, z, d) => (y === 1 && d < 3.7 ? (d < 3.1 ? 1 : 2) : 0),
    },
    { id: 'out-rubber', zones: [2], n: 'ゴムの輪', f: (x, y, z, d) => (y === 1 && d < 3.7 ? 3 : 0) },
    {
      id: 'out-blade',
      zones: [2],
      n: '四枚刃',
      f: (x, y, z, d) => (y === 1 ? (d > 3.9 ? 4 : d < 3.2 ? 1 : 0) : 0),
    },
    {
      id: 'out-claw',
      zones: [2],
      n: 'ねじれ爪',
      f: (x, y, z, d) => (y === 1 ? (cross(x, z) && d < 4.1 ? 2 : twist(x, z) ? 4 : 0) : 0),
    },
    // 内周 + 中周
    { id: 'im-disc', zones: [0, 1], n: '二枚皿', f: (x, y) => (y < 2 ? 1 : 0) },
    {
      id: 'im-cross',
      zones: [0, 1],
      n: '鉄の十字',
      f: (x, y, z, d) => (y === 1 ? (cross(x, z) ? 2 : d < 2.5 ? 1 : 0) : 0),
    },
    {
      id: 'im-dome',
      zones: [0, 1],
      n: '山型',
      f: (x, y, z, d) => (y === 1 ? 1 : y === 2 && d < 1.5 ? 2 : 0),
    },
    // 中周 + 外周
    {
      id: 'mo-wing',
      zones: [1, 2],
      n: '大羽根',
      f: (x, y, z, d) => (y === 1 && d < 3.7 ? (d > 3.5 ? 2 : cross(x, z) ? 1 : 5) : 0),
    },
    {
      id: 'mo-star',
      zones: [1, 2],
      n: '手裏剣',
      f: (x, y, z, d) => (y === 1 ? (cross(x, z) ? (d > 3.5 ? 4 : 2) : twist(x, z) && d < 3.5 ? 4 : 0) : 0),
    },
    {
      id: 'mo-hammer',
      zones: [1, 2],
      n: '四つ槌',
      f: (x, y, z, d) => (y === 1 ? (d > 3.9 ? (cross(x, z) ? 2 : 1) : d < 3.2 && !diag(x, z) ? 1 : 0) : 0),
    },
  ]
  for (const p of LIST) {
    const s = mk(p.f)
    p.d = [...s].map((c, i) => (!isAxis(i) && p.zones.includes(zoneOf(i)) ? c : '0')).join('')
  }
  const BY = Object.fromEntries(LIST.map((p) => [p.id, p]))
  const BASE = ['in-wood', 'mid-wood', 'out-wood'] // 片割れの区分を埋める標準品

  const inZones = (zones, i) => !isAxis(i) && zones.includes(zoneOf(i))
  /* 設計の中の区分を、パーツで差し替える */
  const put = (d, p) => [...d].map((c, i) => (inZones(p.zones, i) ? p.d[i] : c)).join('')
  const has = (d, p) => [...d].every((c, i) => !inZones(p.zones, i) || c === p.d[i])
  /* いま入っているパーツ。区分ごとに1つ、どれでもなければ null(ボクセル編集したもの) */
  function find(d) {
    const out = [null, null, null]
    for (const p of LIST) if (has(d, p)) p.zones.forEach((z) => (out[z] = p))
    return out
  }
  /* パーツを取り付ける。またがるパーツの片側だけを替えたら、残った側は標準品で埋める */
  function mount(d, p) {
    const now = find(d)
    let s = put(d, p)
    now.forEach((q, z) => {
      if (q && q.zones.length > 1 && !p.zones.includes(z) && q.zones.some((k) => p.zones.includes(k)))
        s = put(s, BY[BASE[z]])
    })
    return s
  }
  const build = (ids) =>
    ids.reduce(
      (d, id) => put(d, BY[id]),
      mk(() => 0),
    )

  const api = { LIST, BY, BASE, find, mount, build }
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.BB_PARTS = api
})(typeof self === 'undefined' ? globalThis : self)
