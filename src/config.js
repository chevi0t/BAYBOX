/* 調整用の数値はすべてここ。物理の案は仮仕様なので、変えるときはこのファイルだけ触れば済むようにしてある。
   長さ1 = 床の1単位(床の半径が7)、質量は「重さ / 50」、角度はラジアン、時間は秒。 */
;(function (root) {
  const CFG = {
    // 組み立ての上限(軸の3個も含む)
    limit: { weight: 120, count: 72, radius: 4.2 },
    zone: { inner: 1.9, middle: 2.95 }, // 内周 / 中周 / 外周 の境目(ボクセル単位の距離)

    // 世界
    gravity: 20,
    bowl: 0.024, // 床のくぼみ。高さ = bowl * r^2
    airDensity: 0.04, // ボクセル1個分の空気の重さ。木は重さ1なので4%だけ軽くなる(浮力)
    ring: [7, 6.2, 5.4, 4.6, 3.8], // 床の半径。外側から崩れていく
    shrinkAt: 12,
    shrinkEvery: 5,
    timeLimit: 50,

    // 発射。エネルギーを全員同じにするので、重いほど回転が遅い
    launchEnergy: 960,
    omegaMax: 95,
    pushSpeed: 5.6, // 質量1.4のコマを全力で押したときの速さ
    startRadius: 4.34,

    // 目押し
    timing: {
      just: 0.035, // この秒数以内ならジャスト
      good: 0.09,
      fair: 0.18,
      worst: 0.33, // これ以上ずれたら最低の回し
      spinLoss: 0.17, // 最低の回しで失う回転の割合
      tilt: 0.3, // 最低の回しでの傾き
      angle: 0.45, // 最低の回しでの方向ずれ
    },

    // 回転が減る理由
    tipFriction: 0.25,
    tipRadius: 0.08, // 質量1.4のときの軸先の接地半径。荷重の1/3乗で広がる
    spinDrag: 1.6e-5, // 風の抵抗(回転)
    lift: 2.4e-4, // 羽の揚力
    liftMax: 0.8, // 重さの何割まで浮けるか

    // 移動
    rollDrag: 0.4,
    moveDrag: 0.03, // 風の抵抗(移動)
    swirl: 0.55,
    wander: 0.3, // 傾いた軸先が床を蹴る強さ

    // 衝突
    bounce: 0.55,
    kickBase: 0.6, // 回転が落ちても残る弾きの割合
    kickSpread: 0.6, // 当たり所による弾きの強弱
    kick: 3.8, // 縁の速さが弾く力に変わる割合
    rimFriction: 0.12,
    hitTilt: 1.2,
    chip: 0.42, // ブロックの削れやすさ
    centrifugal: 0.00005, // 遠心力で外側の重いブロックがもげやすくなる割合
    hitGap: 0.16,

    // 有効: 1回の接触で失った回転(発射時比)と欠けたブロック数で判定
    yuko: { spin: 0.04, blocks: 3, gap: 2.5 },
  }
  if (typeof module === 'object' && module.exports) module.exports = CFG
  else root.BB_CFG = CFG
})(typeof self === 'undefined' ? globalThis : self)
