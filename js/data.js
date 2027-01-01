// Chapters, waves, fold cards, workshop, heroes.
export const HEROES = {
  swallow: { name: '紙燕', title: '剪尾', desc: '尾似雙剪，攻守均衡。', hp: 3, range: 1, cd: 1, width: 1, focus: 1, ult: 1, cost: 0, perk: '連斬 10 以上時，刀路加寬' },
  crane: { name: '紙鶴', title: '長吻', desc: '一劃千里，收勢較慢。', hp: 3, range: 1.38, cd: 1.35, width: 1.15, focus: 1, ult: 1, cost: 600, perk: '斬擊終點迴旋，裁開四周' },
  bat: { name: '紙蝠', title: '夜食', desc: '紙薄命薄，刀刀續命。', hp: 2, range: 0.9, cd: 0.6, width: 0.95, focus: 0.8, ult: 1.1, cost: 1200, perk: '每裁 22 隻妖，補回一顆紙心' },
  owl: { name: '紙鴞', title: '靜觀', desc: '看得愈準，下手愈重。', hp: 3, range: 0.92, cd: 1.1, width: 1, focus: 1.9, ult: 1.25, cost: 1800, perk: '「見切」判定放寬，傷害再加倍' },
};
export const SHOP = [
  { id: 'heart', name: '補紙心', desc: '紙心上限 +1', max: 3, cost: [150, 450, 1100] },
  { id: 'range', name: '修長羽', desc: '斬擊距離 +5%', max: 4, cost: [80, 180, 360, 640] },
  { id: 'ult', name: '磨剪尾', desc: '燕返蓄力 +12%', max: 4, cost: [100, 220, 420, 760] },
  { id: 'focus', name: '定神香', desc: '凝神時間 +20%', max: 3, cost: [90, 240, 520] },
  { id: 'luck', name: '聚燈盞', desc: '燈火獲得 +12%', max: 5, cost: [60, 140, 300, 560, 900] },
  { id: 'start', name: '袖中摺', desc: '開局先選一張摺法', max: 1, cost: [700] },
  { id: 'revive', name: '重摺', desc: '每局倒下可重摺一次', max: 1, cost: [900] },
];
export const CARDS = [
  { id: 'echo', name: '雙燕', desc: '斬後 0.3 秒，殘影沿原路再裁一次', max: 2, more: '殘影傷害提升', ico: 'echo' },
  { id: 'whirl', name: '迴尾', desc: '斬擊終點迴旋一圈，裁開近身之敵', max: 3, more: '迴旋範圍擴大', ico: 'whirl' },
  { id: 'ember', name: '火紙', desc: '被裁開的妖怪燃起，灼傷四周', max: 3, more: '火勢擴大', ico: 'flame' },
  { id: 'long', name: '長翼', desc: '斬擊距離 +20%', max: 3, more: '再 +20%', ico: 'long' },
  { id: 'wide', name: '寬刃', desc: '刀路寬度 +35%', max: 2, more: '再 +35%', ico: 'wide' },
  { id: 'star', name: '飛鏢紙', desc: '裁妖時 30% 射出追蹤紙鏢', max: 3, more: '機率再 +25%', ico: 'star' },
  { id: 'gale', name: '風刃', desc: '斬擊向前方送出一道風刃', max: 2, more: '風刃更大、更遠', ico: 'gale' },
  { id: 'shield', name: '護身符', desc: '每 16 秒生成一層護紙，抵一次傷', max: 2, more: '生成縮短為 10 秒', ico: 'shield' },
  { id: 'crease', name: '裁線眼', desc: '虛線判定放寬，沿線傷害 +2', max: 2, more: '再放寬、再 +2', ico: 'crease' },
  { id: 'frost', name: '凍墨', desc: '見切時，全場定身 1.1 秒。同一次出招只觸發一次', max: 2, more: '定身延長', ico: 'frost' },
  { id: 'quick', name: '疾羽', desc: '落空後的硬直 −40%', max: 2, more: '再 −40%', ico: 'quick' },
  { id: 'return', name: '燕返', desc: '燕返蓄力 +35%', max: 3, more: '再 +35%', ico: 'ult' },
  { id: 'calm', name: '凝神', desc: '凝神更久，凝神斬傷害再 +1', max: 2, more: '再延長、再 +1', ico: 'focus' },
  { id: 'greed', name: '貪燈', desc: '燈火 +40%', max: 3, more: '再 +40%', ico: 'lamp' },
  { id: 'revenge', name: '逆羽', desc: '受傷時震開四周並清除彈幕', max: 1, ico: 'burst' },
  { id: 'mend', name: '補紙', desc: '立即補回 2 顆紙心', max: 9, more: '立即補回 2 顆紙心', ico: 'heart' },
];
const size = (n) => ['小', '中', '大'][n - 1];
/** what a card does right now, at level n (pause screen) */
export const CARD_NOW = {
  echo: (n) => `殘影再裁一次，傷害 ${n}`, whirl: (n) => `終點迴旋，範圍${size(n)}`, ember: (n) => `裁妖後延燒，範圍${size(n)}`, long: (n) => `斬擊距離 +${20 * n}%`, wide: (n) => `刀路寬度 +${35 * n}%`, star: (n) => `${5 + 25 * n}% 射出追蹤紙鏢`, gale: (n) => `斬後送出風刃，${n > 1 ? '大' : '小'}`, shield: (n) => `每 ${n > 1 ? 10 : 16} 秒一層護紙`,
  crease: (n) => `沿虛線傷害 +${2 * n}`, frost: (n) => `見切後定身 ${(0.6 + 0.5 * n).toFixed(1)} 秒`, quick: (n) => `落空硬直 −${Math.round((1 - 0.6 ** n) * 100)}%`, return: (n) => `燕返蓄力 +${35 * n}%`, calm: (n) => `凝神更久，傷害共 +${n + 1}`, greed: (n) => `燈火 +${40 * n}%`, revenge: () => '受傷時震開並清彈幕',
};
// wave = [ [type,count,interval,delay], ... ]
export const CHAPTERS = [
  { id: 1, theme: 'alley', song: 'alley', name: '燈籠巷', sub: '巷子的燈，一盞一盞被摺進夜裡', boss: 'toad', bossName: '千摺蟾', bossSub: '吞燈的老妖',
    waves: [[["frog", 8, 1, 0]], [["frog", 9, 0.8, 0], ["moth", 8, 0.35, 5]], [["lantern", 3, 1.2, 0], ["frog", 11, 0.8, 1.5], ["moth", 6, 0.3, 8]], [["moth", 12, 0.25, 0], ["lantern", 4, 1.4, 3], ["frog", 10, 0.7, 5]], [["pouch", 3, 0.8, 0], ["frog", 14, 0.55, 1], ["moth", 10, 0.3, 7], ["lantern", 5, 1, 9]]] },
  { id: 2, theme: 'bamboo', song: 'bamboo', name: '折竹林', sub: '風一吹，整座林子都在對摺', boss: 'dragon', bossName: '百節竹龍', bossSub: '一節一節，裁到見首',
    waves: [[["spinner", 4, 1.1, 0], ["frog", 9, 0.8, 1]], [["box", 3, 2, 0], ["moth", 14, 0.3, 2], ["frog", 5, 0.8, 7]], [["spinner", 7, 0.9, 0], ["lantern", 4, 1.2, 2], ["frog", 9, 0.7, 5]], [["box", 4, 1.6, 0], ["pouch", 5, 1, 2], ["frog", 10, 0.6, 4], ["moth", 8, 0.25, 9]], [["spinner", 9, 0.7, 0], ["box", 4, 2, 3], ["moth", 16, 0.2, 6], ["lantern", 5, 1, 9]]] },
  { id: 3, theme: 'pond', song: 'pond', name: '洗墨池', sub: '墨未乾，影子先游了起來', boss: 'koi', bossName: '陰陽雙鯉', bossSub: '一明一暗，只有一尾是真',
    waves: [[["pouch", 6, 0.9, 0], ["frog", 11, 0.7, 1]], [["brolly", 3, 1.8, 0], ["moth", 16, 0.25, 2], ["frog", 6, 0.7, 7]], [["brolly", 3, 1.5, 0], ["spinner", 8, 0.8, 2], ["pouch", 5, 1, 5]], [["box", 4, 1.4, 0], ["lantern", 7, 0.8, 1], ["frog", 12, 0.5, 5]], [["brolly", 5, 1.3, 0], ["pouch", 7, 0.7, 3], ["spinner", 8, 0.7, 6], ["moth", 18, 0.18, 10]]] },
  { id: 4, theme: 'sky', song: 'sky', name: '斷線天', sub: '風箏飛得太高，忘了線在誰手裡', boss: 'kiteking', bossName: '赤鳶王', bossSub: '先斷線，後落地', wind: 1,
    waves: [[["kite", 3, 2, 0], ["moth", 14, 0.25, 2]], [["kite", 3, 1.6, 0], ["spinner", 9, 0.6, 2], ["lantern", 4, 1, 5]], [["shade", 3, 1.8, 0], ["frog", 14, 0.45, 2], ["brolly", 3, 1.4, 6]], [["kite", 4, 1.6, 0], ["box", 4, 1.4, 3], ["moth", 20, 0.16, 6]], [["shade", 4, 1.4, 0], ["kite", 3, 1.8, 3], ["spinner", 9, 0.5, 6], ["lantern", 7, 0.7, 9]]] },
  { id: 5, theme: 'palace', song: 'palace', name: '摺夜宮', sub: '整個夜晚，原來是一張紙', boss: 'folder', bossName: '夜匠', bossSub: '把天光摺起來的人',
    waves: [[["shade", 4, 1.2, 0], ["frog", 14, 0.45, 1]], [["brolly", 5, 1.1, 0], ["kite", 3, 1.6, 2], ["moth", 18, 0.16, 5]], [["box", 6, 1, 0], ["pouch", 8, 0.6, 2], ["spinner", 9, 0.5, 6]], [["shade", 6, 1, 0], ["lantern", 8, 0.6, 3], ["brolly", 4, 1, 7]], [["kite", 4, 1.2, 0], ["shade", 5, 1.1, 3], ["box", 5, 1, 6], ["spinner", 10, 0.45, 9], ["moth", 20, 0.13, 13]]] },
];
export const DIFFS = {
  soft: { name: '棉紙', desc: '預警更長，紙心 +1', wind: 1.28, tok: 2, spd: 0.88, hp: 1, bhp: 0.85, light: 0.8, heart: 1 },
  norm: { name: '宣紙', desc: '標準的夜', wind: 1, tok: 3, spd: 1, hp: 1, bhp: 1, light: 1, heart: 0 },
  hard: { name: '砂紙', desc: '更快、更密、精英成群', wind: 0.78, tok: 5, spd: 1.16, hp: 1, bhp: 1.3, light: 1.5, heart: 0, elite: 0.16 },
};
// endless: unlock wave, budget cost, weight
export const ENDLESS = [['frog', 1, 1, 5], ['moth', 1, 0.6, 4], ['lantern', 2, 1.6, 3], ['pouch', 3, 1.4, 2.4], ['spinner', 4, 1.6, 3], ['box', 6, 2.4, 2], ['brolly', 8, 2.6, 2], ['kite', 10, 3.6, 1.5], ['shade', 12, 3, 2]];
// shown once, the first time each creature appears: [name, how to deal with it]
export const TIPS = {
  frog: ['紙蛙', '起跳前會蹲下。趁白圈亮起時出刀'], moth: ['紙蛾', '成群而來，一刀串起最划算'], lantern: ['燈籠妖', '會吐火。火球也裁得開'], pouch: ['墨囊', '裁開後會爆，可以拿來炸其他妖怪'],
  spinner: ['風車妖', '沿紅線直衝，撞牆會反彈'], box: ['紙箱兵', '順著虛線才裁得開，燕返也是'], brolly: ['傘妖', '傘面連燕返也擋。從背後裁，或等它收傘'], kite: ['雙生鳶', '從兩隻中間穿過去，裁斷那條線'], shade: ['影燕', '和你一樣快。見切能重創它'],
  toad: ['千摺蟾', '別一直猛砍，牠會鼓氣反擊。舌頭伸出來時橫切斬斷'], dragon: ['百節竹龍', '渾身帶刺，別停在牠身邊。斷節後，龍首只怕見切'], koi: ['陰陽雙鯉', '滑動凝神，才看得見命鱗。只有裁中命鱗才有效'], kiteking: ['赤鳶王', '裁斷風箏線拉牠下來。紙槍迎面斬，可以打回去'], folder: ['夜匠', '先裁雙手，再裁面具。他會用上前面所有魔王的本事'],
};
