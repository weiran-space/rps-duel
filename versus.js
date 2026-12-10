'use strict';

/* =====================================================================
   猜拳对决 · 双人同屏对战
   ---------------------------------------------------------------------
   同一台设备轮流操作：每次换人都会出现「请把设备交给 …」的遮罩，
   另一位玩家请先回避。手牌、眼睛看到的信息、右手中自己弃掉的牌是
   私密的；出牌、公开弃牌、嘴巴/耳朵的回答是公开的。
   ===================================================================== */

/* ===================== 常量 ===================== */

const RPS = {
  rock:     { name: '石头', icon: '✊',  color: '#e8590c' },
  scissors: { name: '剪刀', icon: '✌️', color: '#1c7ed6' },
  paper:    { name: '布',   icon: '✋',  color: '#2f9e44' },
};
const ORDER = ['rock', 'scissors', 'paper'];
const BEATS = { rock: 'scissors', scissors: 'paper', paper: 'rock' };
const RPS_DECK = [
  'rock', 'rock', 'rock', 'rock',
  'scissors', 'scissors', 'scissors', 'scissors',
  'paper', 'paper',
];

const SUPPORT = {
  eye:   { name: '眼睛', icon: '👁️', desc: '查看本局未抽到的猜拳牌中的两张' },
  left:  { name: '左手', icon: '👈', desc: '自己多摸一张，再弃一张并展示给对手' },
  right: { name: '右手', icon: '👉', desc: '双方各摸一张并弃一张；对手的弃牌展示给你' },
  mouth: { name: '嘴巴', icon: '👄', desc: '让对手报出他手中数量最少的一种牌' },
  ear:   { name: '耳朵', icon: '👂', desc: '让对手告知你他下一张一定不是哪种牌' },
};
const SUPPORT_DECK = ['eye', 'eye', 'left', 'left', 'right', 'right', 'mouth', 'mouth', 'ear', 'ear'];

const PUNISHMENTS = [
  '学三声猫叫。',
  '用方言说一句「我输了」。',
  '做五个深蹲。',
  '对空气表白十秒钟。',
  '讲一个最近遇到的尴尬事。',
  '让对手弹一下额头。',
  '模仿一位明星说话，让对手猜是谁。',
  '原地转三圈。',
  '唱一句你最喜欢的歌。',
  '说三件今天做过的事，其中一件是假的。',
];

const RULES_HTML = `
<div class="rules">
  <h3>双人操作</h3>
  <p>两人共用一台设备：每次轮到谁，屏幕都会提示「请把设备交给 …」，另一位请先回避。</p>
  <p><b>私密</b>：自己的手牌、眼睛看到的牌、右手时自己弃掉的牌。<br><b>公开</b>：出牌结果、公开弃牌、嘴巴/耳朵的回答、战报里的事件。</p>

  <h3>猜拳牌</h3>
  <p>共 10 张：✊ 石头 ×4、✌️ 剪刀 ×4、✋ 布 ×2。每局双方各抽 3 张，分 3 个回合同时出牌，赢下回合多的人获得本局。</p>
  <p class="muted">石头胜剪刀，剪刀胜布，布胜石头；双方出同一种牌则本回合平局。</p>

  <h3>平局加赛</h3>
  <p>3 个回合打平后，全部洗牌，双方各抽 2 张，先赢下一个回合的人胜出；若两回合都平，再洗牌各抽 2 张，直到分出胜负。</p>

  <h3>辅助卡</h3>
  <p>共 10 张（每种 2 张），双方开局各随机拿 3 张，余下 4 张留在公共牌堆。辅助卡在出牌前使用，用掉即弃。</p>
  <ul>
    <li><b>👁️ 眼睛</b>：查看本局未抽到的猜拳牌中的 2 张。</li>
    <li><b>👈 左手</b>：自己多摸 1 张，然后弃 1 张并展示给对手。</li>
    <li><b>👉 右手</b>：双方各摸 1 张并各弃 1 张；对手弃的牌展示给你，你弃的牌不必展示。</li>
    <li><b>👄 嘴巴</b>：让对手报出他手中数量最少的一种牌型。</li>
    <li><b>👂 耳朵</b>：让对手告诉你，他下一张一定不是哪种牌型。</li>
  </ul>

  <h3>惩罚</h3>
  <p>每局结束后，胜方可以要求败方接受惩罚：</p>
  <ul>
    <li>败方<b>接受</b>：执行惩罚，并从公共牌堆拿 1 张辅助卡；</li>
    <li>败方<b>拒绝</b>：胜方从公共牌堆拿 1 张辅助卡。</li>
  </ul>
  <p class="muted">公共牌堆空了就没有牌可拿。</p>

  <h3>赛制</h3>
  <p>开局可选「三局两胜（先胜 2 局）」或「五局三胜（先胜 3 局）」。</p>
</div>`;

/* ===================== DOM ===================== */

const $ = (id) => document.getElementById(id);
const UI = {
  scoreP1: $('score-p1'),
  scoreP2: $('score-p2'),
  roundTitle: $('round-title'),
  roundScore: $('round-score'),
  poolTag: $('pool-tag'),
  oppName: $('opp-name'),
  oppSupport: $('opp-support'),
  oppHand: $('opp-hand'),
  oppDot: $('opp-dot'),
  meName: $('me-name'),
  meSupport: $('me-support'),
  meDot: $('me-dot'),
  notes: $('notes'),
  youHand: $('you-hand'),
  supportRow: $('support-row'),
  slots: $('slots'),
  hint: $('hint'),
  log: $('log'),
  handoffRoot: $('handoff-root'),
  modalRoot: $('modal-root'),
  rulesBtn: $('btn-rules'),
  restartBtn: $('btn-restart'),
};

/* ===================== 状态 ===================== */

let GEN = 0;

const S = {
  players: [
    { name: '玩家1', hand: [], support: [], wins: 0, notes: [] },
    { name: '玩家2', hand: [], support: [], wins: 0, notes: [] },
  ],
  active: 0,
  phase: 'idle',       // idle | prep | sub | lock | reveal | punish | over
  roundNo: 1,
  roundSize: 3,
  matchupIndex: 0,
  matchups: [],
  score: [0, 0],
  committed: [null, null],   // [玩家1, 玩家2] 本回合已扣下的牌
  forbidden: [null, null],   // 耳朵造成的禁用牌型
  pool: [],
  supportPool: [],
  sudden: false,
  suddenAttempt: 1,
  target: 2,
  busy: false,
  over: false,
  pickCard: null,
};

/* ===================== 工具 ===================== */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const randInt = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[randInt(arr.length)];

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    const t = arr[i];
    arr[i] = arr[j];
    arr[j] = t;
  }
  return arr;
}

function compare(a, b) {
  if (a === b) return 't';
  return BEATS[a] === b ? 'p1' : 'p2';
}

function leastType(hand) {
  const c = { rock: 0, scissors: 0, paper: 0 };
  for (const t of hand) c[t]++;
  const m = Math.min(c.rock, c.scissors, c.paper);
  return pick(ORDER.filter((t) => c[t] === m));
}

const nm = (t) => `<b class="c-${t}">${RPS[t].name}</b>`;
const npc = (i) => (i === 0 ? 'p1' : 'p2');
const cardHTML = (t) =>
  `<div class="card ${t}"><span class="ico">${RPS[t].icon}</span><span class="nm">${RPS[t].name}</span></div>`;

/* ===================== 渲染 ===================== */

function makeCard(type, opts) {
  opts = opts || {};
  const el = document.createElement('div');
  el.className = 'card';
  if (opts.small) el.classList.add('small');
  if (opts.dim) el.classList.add('dim');
  if (opts.back) {
    el.classList.add('back');
    el.innerHTML = '<span class="back-mark">猜</span>';
  } else {
    el.classList.add(type);
    el.innerHTML =
      `<span class="ico">${RPS[type].icon}</span>` +
      `<span class="nm">${RPS[type].name}</span>`;
  }
  return el;
}

function render() {
  const me = S.players[S.active];
  const opp = S.players[1 - S.active];

  UI.scoreP1.textContent = String(S.players[0].wins);
  UI.scoreP2.textContent = String(S.players[1].wins);

  UI.meName.textContent = me.name;
  UI.meSupport.textContent = `辅助 ${me.support.length}`;
  UI.oppName.textContent = opp.name;
  UI.oppSupport.textContent = `辅助 ${opp.support.length}`;
  UI.meDot.className = 'dot ' + (S.active === 0 ? 'p1' : 'p2');
  UI.oppDot.className = 'dot ' + (S.active === 0 ? 'p2' : 'p1');

  let title = `第 ${S.roundNo} 局`;
  if (S.sudden) title += ` · 加赛${S.suddenAttempt > 1 ? ' ' + S.suddenAttempt : ''}`;
  UI.roundTitle.textContent = title;
  UI.roundScore.textContent = `${S.score[0]} : ${S.score[1]}`;
  UI.poolTag.textContent = `猜拳牌堆 ${S.pool.length}`;

  renderHands();
  renderSupports();
  renderNotes();
  renderSlots();
  updateHint();
}

function renderHands() {
  const me = S.players[S.active];
  const opp = S.players[1 - S.active];

  UI.youHand.innerHTML = '';
  me.hand.forEach((type, i) => {
    const card = makeCard(type);
    if (type === S.forbidden[S.active]) {
      card.classList.add('forbidden');
      card.title = '本回合不能出它';
    } else if (canPlayCard()) {
      card.classList.add('playable');
      card.addEventListener('click', () => commitCard(i));
    }
    UI.youHand.appendChild(card);
  });

  UI.oppHand.innerHTML = '';
  for (let i = 0; i < opp.hand.length; i++) {
    UI.oppHand.appendChild(makeCard(null, { back: true, small: true }));
  }
}

function renderSupports() {
  const me = S.players[S.active];
  UI.supportRow.innerHTML = '';

  if (!me.support.length) {
    const d = document.createElement('div');
    d.className = 'no-support';
    d.textContent = '没有辅助卡了';
    UI.supportRow.appendChild(d);
    return;
  }

  me.support.forEach((type, i) => {
    const usable = supportUsable(type);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'support' + (usable ? '' : ' disabled');
    btn.title = SUPPORT[type].desc;
    btn.innerHTML =
      `<span class="s-ico">${SUPPORT[type].icon}</span>` +
      `<span class="s-nm">${SUPPORT[type].name}</span>`;
    if (usable) btn.addEventListener('click', () => useSupport(i));
    UI.supportRow.appendChild(btn);
  });
}

function renderNotes() {
  const me = S.players[S.active];
  const show = S.phase === 'prep' && me.notes.length > 0;
  UI.notes.classList.toggle('hidden', !show);
  if (!show) {
    UI.notes.innerHTML = '';
    return;
  }
  UI.notes.innerHTML =
    `<div class="notes-title">你的私密情报</div>` +
    me.notes.map((n) => `<div class="note">${n}</div>`).join('');
}

function renderSlots() {
  UI.slots.innerHTML = '';
  for (let i = 0; i < S.roundSize; i++) {
    const m = S.matchups[i];
    const slot = document.createElement('div');
    slot.className = 'slot';

    const label = document.createElement('div');
    label.className = 'slot-label';
    label.textContent = `第 ${i + 1} 回合`;

    const stack = document.createElement('div');
    stack.className = 'slot-stack';

    let topEl;
    let bottomEl;
    let badgeText = '·';
    let badgeCls = '';

    if (m) {
      // 以当前行动玩家的视角展示：上方对手，下方自己
      const activeIsP1 = S.active === 0;
      const topCard = activeIsP1 ? m.p2 : m.p1;
      const bottomCard = activeIsP1 ? m.p1 : m.p2;
      const won = m.res === (activeIsP1 ? 'p1' : 'p2');
      const lost = m.res === (activeIsP1 ? 'p2' : 'p1');
      slot.classList.add('done');
      topEl = makeCard(topCard, { small: true });
      bottomEl = makeCard(bottomCard, { small: true });
      badgeText = m.res === 't' ? '平' : won ? '胜' : '负';
      badgeCls = m.res === 't' ? 'tie' : won ? 'win' : 'lose';
    } else if (i === S.matchupIndex && isLive()) {
      slot.classList.add('active');
      const oppCommitted = S.committed[1 - S.active];
      const myCommitted = S.committed[S.active];
      topEl = makeCard(null, { back: true, small: true, dim: !oppCommitted });
      bottomEl = myCommitted
        ? makeCard(myCommitted, { small: true })
        : makeCard(null, { back: true, small: true, dim: true });
      badgeText = '?';
      badgeCls = 'question';
    } else {
      topEl = makeCard(null, { back: true, small: true, dim: true });
      bottomEl = makeCard(null, { back: true, small: true, dim: true });
    }

    const badge = document.createElement('span');
    badge.className = 'badge ' + badgeCls;
    badge.textContent = badgeText;

    stack.appendChild(topEl);
    stack.appendChild(badge);
    stack.appendChild(bottomEl);
    slot.appendChild(label);
    slot.appendChild(stack);
    UI.slots.appendChild(slot);
  }
}

function updateHint() {
  const me = S.players[S.active];
  let text = '';
  if (S.over) {
    text = '比赛结束';
  } else if (S.phase === 'punish') {
    text = '本局结算中…';
  } else if (S.phase === 'reveal') {
    text = '揭晓中…';
  } else if (S.phase === 'lock') {
    text = `${me.name} 已出牌，等待交接…`;
  } else if (S.phase === 'sub') {
    text = `${me.name}，请按弹窗提示操作`;
  } else if (S.phase === 'prep') {
    if (S.forbidden[S.active]) {
      text = `${me.name}：本回合不能出【${RPS[S.forbidden[S.active]].name}】，选一张手牌`;
    } else {
      text = `${me.name}：选一张手牌出牌（可先用辅助卡）`;
    }
  }
  UI.hint.textContent = text;
}

function isLive() {
  return S.phase === 'prep' || S.phase === 'sub' || S.phase === 'lock' || S.phase === 'reveal';
}

function canPlayCard() {
  return S.phase === 'prep' && !S.busy && !S.over && S.pickCard !== null;
}

function supportNeed(type) {
  if (type === 'eye') return 2;
  if (type === 'left') return 1;
  if (type === 'right') return 2;
  return 0;
}

function supportUsable(type) {
  return S.phase === 'prep' && !S.busy && !S.over && S.pool.length >= supportNeed(type);
}

/* ===================== 战报 ===================== */

function logPublic(html, kind) {
  const li = document.createElement('li');
  li.className = 'log-item ' + (kind || 'sys');
  li.innerHTML = html;
  UI.log.appendChild(li);
  UI.log.scrollTop = UI.log.scrollHeight;
}

/* ===================== 弹窗 ===================== */

function modal(opts) {
  const title = opts.title;
  const html = opts.html || '';
  const buttons = opts.buttons || [{ label: '确定', value: true }];

  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'overlay';

    const box = document.createElement('div');
    box.className = 'modal';
    box.innerHTML =
      `<h2>${title}</h2>` +
      `<div class="modal-body">${html}</div>` +
      `<div class="modal-actions"></div>`;

    const actions = box.querySelector('.modal-actions');
    buttons.forEach((b) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mbtn' + (b.primary ? ' primary' : '') + (b.card ? ' card-choice' : '');
      if (b.card) {
        btn.innerHTML =
          `<span class="mc-ico">${RPS[b.card].icon}</span>` +
          `<span class="mc-nm">${RPS[b.card].name}</span>`;
      } else {
        btn.textContent = b.label;
      }
      if (b.disabled) btn.disabled = true;
      btn.addEventListener('click', () => {
        if (b.disabled) return;
        overlay.remove();
        resolve(b.value);
      });
      actions.appendChild(btn);
    });

    overlay.appendChild(box);
    UI.modalRoot.appendChild(overlay);
  });
}

/* ===================== 换人遮罩 ===================== */

function handoff(playerIndex, kicker, note) {
  return new Promise((resolve) => {
    const p = S.players[playerIndex];
    const root = UI.handoffRoot;
    root.innerHTML =
      `<div class="handoff">` +
      `<div class="handoff-card ${playerIndex === 0 ? 'p1' : 'p2'}">` +
      `<div class="handoff-kicker">${kicker || ''}</div>` +
      `<h2>请把设备交给 <span>${p.name}</span></h2>` +
      `<p>另一位玩家请先回避</p>` +
      (note ? `<p class="muted">${note}</p>` : '') +
      `<button class="mbtn primary" type="button" id="handoff-go">我是${p.name}，开始</button>` +
      `</div></div>`;
    const btn = root.querySelector('#handoff-go');
    btn.addEventListener('click', () => {
      root.innerHTML = '';
      resolve();
    });
  });
}

/* ===================== 流程 ===================== */

async function startMatch(target) {
  GEN++;
  S.target = target;
  S.players = [
    { name: '玩家1', hand: [], support: [], wins: 0, notes: [] },
    { name: '玩家2', hand: [], support: [], wins: 0, notes: [] },
  ];
  S.supportPool = shuffle([...SUPPORT_DECK]);
  S.players[0].support = S.supportPool.splice(0, 3);
  S.players[1].support = S.supportPool.splice(0, 3);
  S.roundNo = 1;
  S.over = false;
  S.phase = 'main';
  S.active = 0;
  S.matchups = [];
  S.committed = [null, null];
  S.score = [0, 0];

  UI.log.innerHTML = '';
  logPublic(`比赛开始：先赢 ${target} 局者获胜。`, 'sys');
  logPublic('双方各拿到 3 张辅助卡；手牌互相保密。', 'sys');
  render();

  await sleep(300);
  startRound(3);
}

function startRound(size) {
  S.roundSize = size;
  S.sudden = size !== 3;
  S.suddenAttempt = 1;
  S.matchupIndex = 0;
  S.matchups = [];
  S.score = [0, 0];
  S.committed = [null, null];
  S.forbidden = [null, null];
  S.players.forEach((p) => { p.notes = []; });

  const deck = shuffle([...RPS_DECK]);
  S.players[0].hand = deck.splice(0, size);
  S.players[1].hand = deck.splice(0, size);
  S.pool = deck;

  S.active = 0;
  logPublic(`—— 第 ${S.roundNo} 局：双方各抽 ${size} 张 ——`, 'round');
  render();
  startMatchup();
}

async function startMatchup() {
  const gen = GEN;
  S.committed = [null, null];
  S.forbidden = [null, null];

  await handoff(0, `第 ${S.roundNo} 局 · 第 ${S.matchupIndex + 1} 回合`, '');
  if (gen !== GEN) return;

  await takeTurn(0);
  if (gen !== GEN) return;

  await handoff(1, `第 ${S.roundNo} 局 · 第 ${S.matchupIndex + 1} 回合`, `${S.players[0].name} 已出牌。`);
  if (gen !== GEN) return;

  await takeTurn(1);
  if (gen !== GEN) return;

  reveal();
}

async function takeTurn(i) {
  S.active = i;
  S.phase = 'prep';
  S.busy = false;
  render();

  const idx = await waitForCard();
  if (idx === null || idx === undefined) return;

  const me = S.players[i];
  const type = me.hand[idx];
  if (!type) return;
  me.hand.splice(idx, 1);
  S.committed[i] = type;
  S.phase = 'lock';
  render();
  await sleep(450);
}

function waitForCard() {
  return new Promise((resolve) => { S.pickCard = resolve; });
}

function commitCard(idx) {
  if (!canPlayCard()) return;
  const me = S.players[S.active];
  const type = me.hand[idx];
  if (!type || type === S.forbidden[S.active]) return;
  const resolve = S.pickCard;
  S.pickCard = null;
  resolve(idx);
}

async function reveal() {
  const gen = GEN;
  const p1 = S.committed[0];
  const p2 = S.committed[1];
  if (!p1 || !p2) return;

  const res = compare(p1, p2);
  S.matchups.push({ p1, p2, res });
  if (res === 'p1') S.score[0]++;
  else if (res === 'p2') S.score[1]++;

  S.phase = 'reveal';
  S.committed = [null, null];
  render();

  const tail = res === 'p1' ? `${S.players[0].name} 胜` : res === 'p2' ? `${S.players[1].name} 胜` : '平局';
  logPublic(
    `第 ${S.matchupIndex + 1} 回合：${S.players[0].name} ${nm(p1)} · ${S.players[1].name} ${nm(p2)} → ${tail}`,
    res === 't' ? 'tie' : 'sys'
  );

  await sleep(1650);
  if (gen !== GEN) return;

  S.matchupIndex++;

  if (S.sudden) {
    if (res !== 't') {
      finishRound(res === 'p1' ? 0 : 1);
      return;
    }
    if (S.matchupIndex >= S.roundSize) {
      S.suddenAttempt++;
      logPublic('加赛两回合都平，重新洗牌、各抽两张。', 'sys');
      await sleep(900);
      if (gen !== GEN) return;
      startSuddenAttempt();
      return;
    }
    startMatchup();
    return;
  }

  if (S.matchupIndex >= 3) {
    if (S.score[0] === S.score[1]) {
      enterSudden();
      return;
    }
    finishRound(S.score[0] > S.score[1] ? 0 : 1);
    return;
  }
  startMatchup();
}

async function enterSudden() {
  const gen = GEN;
  logPublic('三回合打平，进入加赛：全部洗牌，各抽 2 张，先赢一回合者胜。', 'sys');
  await sleep(1500);
  if (gen !== GEN) return;
  S.suddenAttempt = 1;
  startSuddenAttempt();
}

function startSuddenAttempt() {
  S.roundSize = 2;
  S.sudden = true;
  S.matchupIndex = 0;
  S.matchups = [];
  S.score = [0, 0];
  S.committed = [null, null];
  S.forbidden = [null, null];
  S.players.forEach((p) => { p.notes = []; });

  const deck = shuffle([...RPS_DECK]);
  S.players[0].hand = deck.splice(0, 2);
  S.players[1].hand = deck.splice(0, 2);
  S.pool = deck;

  S.active = 0;
  logPublic(`—— 加赛第 ${S.suddenAttempt} 次：双方各抽 2 张 ——`, 'round');
  render();
  startMatchup();
}

async function finishRound(winner) {
  const gen = GEN;
  S.phase = 'punish';
  S.busy = true;
  S.players[winner].wins++;
  logPublic(`★ ${S.players[winner].name} 赢下第 ${S.roundNo} 局！`, 'win');
  render();

  await sleep(1500);
  if (gen !== GEN) return;

  if (S.players[0].wins >= S.target || S.players[1].wins >= S.target) {
    gameOver();
    return;
  }

  await punishmentPhase(winner);
  if (gen !== GEN) return;

  S.roundNo++;
  startRound(3);
}

async function punishmentPhase(winner) {
  const gen = GEN;
  if (!S.supportPool.length) {
    logPublic('公共辅助牌堆已经空了，本局没有惩罚结算。', 'sys');
    return;
  }

  const loser = 1 - winner;
  const demand = await modal({
    title: `${S.players[winner].name} 赢下第 ${S.roundNo} 局`,
    html:
      `<p>要求对方接受惩罚吗？</p>` +
      `<p class="muted">对方接受：对方做惩罚，并从公共牌堆拿 1 张辅助卡。<br>` +
      `对方拒绝：你从公共牌堆拿 1 张辅助卡。</p>`,
    buttons: [
      { label: '算了', value: 0 },
      { label: '要求惩罚', value: 1, primary: true },
    ],
  });
  if (gen !== GEN) return;

  if (!demand) {
    logPublic(`${S.players[winner].name} 放过了对方，没有要求惩罚。`, 'sys');
    return;
  }

  const accept = await modal({
    title: `${S.players[loser].name}：接受惩罚？`,
    html:
      `<p>${S.players[winner].name} 要求你接受惩罚。</p>` +
      `<p class="muted">接受：执行惩罚，并从公共牌堆拿 1 张辅助卡。<br>` +
      `拒绝：对方从公共牌堆拿 1 张辅助卡。</p>`,
    buttons: [
      { label: '拒绝', value: 0 },
      { label: '接受惩罚', value: 1, primary: true },
    ],
  });
  if (gen !== GEN) return;

  if (accept) {
    const card = drawSupportPool();
    if (card) S.players[loser].support.push(card);
    const task = pick(PUNISHMENTS);
    logPublic(`${S.players[loser].name} 接受了惩罚：${task}`, 'sys');
    await modal({
      title: '惩罚',
      html:
        `<p>惩罚内容：<b>${task}</b></p>` +
        (card
          ? `<p class="muted">${S.players[loser].name} 从公共牌堆拿到一张辅助卡：<b>${SUPPORT[card].name}</b>。</p>`
          : `<p class="muted">公共牌堆已经空了，没有卡可拿。</p>`),
      buttons: [{ label: '继续', value: 1, primary: true }],
    });
  } else {
    const card = drawSupportPool();
    if (card) S.players[winner].support.push(card);
    logPublic(
      `${S.players[loser].name} 拒绝了惩罚，${S.players[winner].name} 从公共牌堆拿走一张辅助卡` +
      (card ? `（${SUPPORT[card].name}）` : '') + '。',
      'sys'
    );
    await modal({
      title: '拒绝惩罚',
      html: `<p>${S.players[winner].name} 从公共牌堆拿走了一张辅助卡。</p>`,
      buttons: [{ label: '继续', value: 1, primary: true }],
    });
  }
  render();
}

async function gameOver() {
  const gen = GEN;
  S.over = true;
  S.phase = 'over';
  const w = S.players[0].wins > S.players[1].wins ? 0 : 1;
  logPublic(`${S.players[w].name} 赢下整场比赛！`, 'win');
  render();

  await sleep(900);
  if (gen !== GEN) return;

  const v = await modal({
    title: `${S.players[w].name} 获胜！`,
    html:
      `<p class="final-score">${S.players[0].wins} : ${S.players[1].wins}</p>` +
      `<p class="muted">再来一局，交换运气。</p>`,
    buttons: [{ label: '再来一局', value: 'again', primary: true }],
  });
  if (v === 'again') startMatch(S.target);
}

/* ===================== 辅助卡 ===================== */

async function useSupport(index) {
  if (!supportUsable(S.players[S.active].support[index])) return;
  const i = S.active;
  const type = S.players[i].support[index];
  if (!type) return;

  const gen = GEN;
  const ok = await modal({
    title: `使用【${SUPPORT[type].name}】？`,
    html: `<p>${SUPPORT[type].desc}。</p>`,
    buttons: [
      { label: '取消', value: 0 },
      { label: '使用', value: 1, primary: true },
    ],
  });
  if (!ok || gen !== GEN) return;

  const idx = S.players[i].support.indexOf(type);
  if (idx < 0) return;

  S.players[i].support.splice(idx, 1);
  S.busy = true;
  render();
  logPublic(`${S.players[i].name} 使用了【${SUPPORT[type].name}】。`, npc(i));

  await runSupport(type, i);
  if (gen !== GEN) return;

  S.busy = false;
  render();
}

function runSupport(type, i) {
  if (type === 'eye') return supportEye(i);
  if (type === 'left') return supportLeft(i);
  if (type === 'right') return supportRight(i);
  if (type === 'mouth') return supportMouth(i);
  if (type === 'ear') return supportEar(i);
  return Promise.resolve();
}

function drawFromPool() {
  if (!S.pool.length) return null;
  return S.pool.splice(randInt(S.pool.length), 1)[0];
}

function drawSupportPool() {
  if (!S.supportPool.length) return null;
  return S.supportPool.splice(randInt(S.supportPool.length), 1)[0];
}

async function supportEye(i) {
  const seen = shuffle([...S.pool]).slice(0, 2);
  S.players[i].notes.push(
    `眼睛：牌堆里看到 ${seen.map((t) => `【${RPS[t].name}】`).join('、')}`
  );
  await modal({
    title: '眼睛',
    html:
      `<p>本局没有被抽到的牌里，你看到了这两张：</p>` +
      `<div class="reveal-row">${seen.map(cardHTML).join('')}</div>`,
    buttons: [{ label: '记住了', value: 1, primary: true }],
  });
}

async function supportLeft(i) {
  const gen = GEN;
  const drawn = drawFromPool();
  if (drawn) S.players[i].hand.push(drawn);
  render();
  logPublic(`${S.players[i].name} 摸了一张牌。`, npc(i));

  const idx = await chooseDiscard(i, '选择一张弃置（会展示给对方）：');
  if (gen !== GEN) return;

  const card = S.players[i].hand.splice(idx, 1)[0];
  if (!card) return;
  render();
  logPublic(`${S.players[i].name} 弃置了 ${nm(card)}（展示给对方）。`, npc(i));
}

async function supportRight(i) {
  const gen = GEN;
  const j = 1 - i;

  const mine = drawFromPool();
  if (mine) S.players[i].hand.push(mine);
  render();
  logPublic(`${S.players[i].name} 摸了一张牌。`, npc(i));

  const myIdx = await chooseDiscard(i, '选择你弃置的一张（不会展示给对方）：');
  if (gen !== GEN) return;
  const myCard = S.players[i].hand.splice(myIdx, 1)[0];
  if (!myCard) return;
  S.players[i].notes.push(`右手：你弃置了【${RPS[myCard].name}】（未展示）`);
  logPublic(`${S.players[i].name} 弃置了一张牌（未展示）。`, npc(i));
  render();

  await handoff(j, `${S.players[i].name} 使用了【右手】`, '你需要摸一张牌并弃一张，弃的牌会展示给对方。');
  if (gen !== GEN) return;
  S.active = j;
  S.phase = 'sub';
  render();

  const forJ = drawFromPool();
  if (forJ) S.players[j].hand.push(forJ);
  render();

  const jIdx = await chooseDiscard(j, '选择一张弃置（会展示给对方）：');
  if (gen !== GEN) return;
  const jCard = S.players[j].hand.splice(jIdx, 1)[0];
  if (!jCard) return;
  logPublic(`${S.players[j].name} 弃置了 ${nm(jCard)}（展示给对方）。`, npc(j));
  render();

  await handoff(i, '回到你的回合', `${S.players[j].name} 已经弃牌完毕。`);
  if (gen !== GEN) return;
  S.active = i;
  S.phase = 'prep';
  render();

  await modal({
    title: '右手',
    html: `<p>${S.players[j].name} 弃置了 ${RPS[jCard].icon} <b>${RPS[jCard].name}</b>。</p>`,
    buttons: [{ label: '收到', value: 1, primary: true }],
  });
}

async function supportMouth(i) {
  const j = 1 - i;
  const t = leastType(S.players[j].hand);
  logPublic(`${S.players[j].name} 报出：我手中数量最少的是 ${nm(t)}。`, npc(j));
  await modal({
    title: '嘴巴',
    html: `<p>${S.players[j].name} 说：「我手里数量最少的是 ${RPS[t].icon} <b>${RPS[t].name}</b>。」</p>`,
    buttons: [{ label: '知道了', value: 1, primary: true }],
  });
}

async function supportEar(i) {
  const gen = GEN;
  const j = 1 - i;

  // 对方已经扣下本回合的牌：直接针对那张牌给出一个排除项
  if (S.committed[j]) {
    const answer = pick(ORDER.filter((t) => t !== S.committed[j]));
    logPublic(`${S.players[j].name} 说：我这张牌一定不是 ${nm(answer)}。`, npc(j));
    await modal({
      title: '耳朵',
      html: `<p>${S.players[j].name} 说：「我这回合的牌<b>一定不是</b> ${RPS[answer].icon} <b>${RPS[answer].name}</b>。」</p>`,
      buttons: [{ label: '收到', value: 1, primary: true }],
    });
    return;
  }

  // 对方还没出牌：请对方声明一种本回合不会出的牌型
  await handoff(j, `${S.players[i].name} 使用了【耳朵】`, '请声明一种你这回合不会出的牌型。');
  if (gen !== GEN) return;

  S.active = j;
  S.phase = 'sub';
  render();

  const type = await chooseForbidden(j);
  if (gen !== GEN) return;

  S.forbidden[j] = type;
  logPublic(`${S.players[j].name} 声明：本回合不出 ${nm(type)}。`, npc(j));

  await handoff(i, '回到你的回合', `${S.players[j].name} 已经回答。`);
  if (gen !== GEN) return;

  S.active = i;
  S.phase = 'prep';
  render();

  await modal({
    title: '耳朵',
    html: `<p>${S.players[j].name} 说：「我下一张<b>一定不是</b> ${RPS[type].icon} <b>${RPS[type].name}</b>。」</p>`,
    buttons: [{ label: '收到', value: 1, primary: true }],
  });
}

function chooseDiscard(i, text) {
  const buttons = S.players[i].hand.map((t, idx) => ({
    label: RPS[t].name,
    value: idx,
    card: t,
  }));
  return modal({
    title: `${S.players[i].name}：弃一张牌`,
    html: `<p>${text}</p>`,
    buttons,
  });
}

function chooseForbidden(j) {
  const hand = S.players[j].hand;
  const buttons = ORDER.map((t) => ({
    label: RPS[t].name,
    value: t,
    card: t,
    disabled: hand.every((x) => x === t),
  }));
  return modal({
    title: `${S.players[j].name}：声明一种不会出的牌型`,
    html: `<p>本回合不能出它。至少要留下一张能出的牌。</p>`,
    buttons,
  });
}

/* ===================== 入口 ===================== */

function rulesModal() {
  return modal({
    title: '规则',
    html: RULES_HTML,
    buttons: [{ label: '知道了', value: 1, primary: true }],
  });
}

async function intro() {
  const v = await modal({
    title: '双人对战',
    html:
      `<p>两人共用一台设备，轮流在私密状态下操作。</p>` +
      `<p>每次换人，屏幕会提示「请把设备交给 …」，另一位请先回避。</p>` +
      `<p class="muted">手牌、眼睛看到的信息、右手时自己弃的牌是私密的；出牌与公开弃牌是公开的。</p>` +
      `<p>选择赛制：</p>`,
    buttons: [
      { label: '三局两胜', value: 2, primary: true },
      { label: '五局三胜', value: 3 },
    ],
  });
  startMatch(v === 3 ? 3 : 2);
}

async function onRestart() {
  const ok = await modal({
    title: '重新开始',
    html: '<p>当前对局进度会丢失。</p>',
    buttons: [
      { label: '取消', value: 0 },
      { label: '重开', value: 1, primary: true },
    ],
  });
  if (ok) startMatch(S.target);
}

function init() {
  UI.rulesBtn.addEventListener('click', rulesModal);
  UI.restartBtn.addEventListener('click', onRestart);
  window.addEventListener('unhandledrejection', (e) => {
    console.error(e.reason);
  });
  render();
  intro();
}

window.addEventListener('DOMContentLoaded', init);
