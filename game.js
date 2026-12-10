'use strict';

/* =====================================================================
   猜拳对决 —— 单页人机对战
   规则补全说明见游戏内「规则」弹窗（RULES_HTML）。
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

const WIN_TARGET = 3;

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

  <h3>整场胜负</h3>
  <p>先赢 3 局的人赢下整场比赛。</p>

  <p class="muted">说明：原规则没有写明辅助卡池、惩罚所得卡的来源和整场胜负条件，这里按「公共辅助牌堆」处理并补全，方便直接游玩。</p>
</div>`;

/* ===================== DOM ===================== */

const $ = (id) => document.getElementById(id);
const UI = {
  scoreYou: $('score-you'),
  scoreAi: $('score-ai'),
  roundTitle: $('round-title'),
  roundScore: $('round-score'),
  poolTag: $('pool-tag'),
  youSupportTag: $('you-support-tag'),
  aiSupportTag: $('ai-support-tag'),
  youHand: $('you-hand'),
  aiHand: $('ai-hand'),
  supportRow: $('support-row'),
  slots: $('slots'),
  banner: $('banner'),
  hint: $('hint'),
  log: $('log'),
  toasts: $('toasts'),
  modalRoot: $('modal-root'),
  rulesBtn: $('btn-rules'),
  restartBtn: $('btn-restart'),
};

/* ===================== 状态 ===================== */

let GEN = 0; // 重开时自增，旧的异步流程会自行退出

const S = {
  human: { hand: [], support: [], wins: 0 },
  ai:    { hand: [], support: [], wins: 0 },
  supportPool: [],
  pool: [],
  phase: 'idle',          // idle | main | sudden | punish | over
  roundNo: 1,
  roundSize: 3,
  suddenAttempt: 1,
  matchupIndex: 0,
  matchups: [],
  score: { h: 0, a: 0 },
  pendingH: null,
  pendingA: null,
  committedA: null,
  forbiddenH: null,
  earExclude: null,
  aiLeast: null,
  aiKnownPool: [],
  aiHiddenOut: [],
  publicOut: [],
  busy: false,
  turn: 'human',          // human | ai | none
  over: false,
};

/* ===================== 小工具 ===================== */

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

function compare(h, a) {
  if (h === a) return 't';
  return BEATS[h] === a ? 'h' : 'a';
}

function leastType(hand) {
  const c = { rock: 0, scissors: 0, paper: 0 };
  for (const t of hand) c[t]++;
  const m = Math.min(c.rock, c.scissors, c.paper);
  return pick(ORDER.filter((t) => c[t] === m));
}

const nm = (t) => `<b class="c-${t}">${RPS[t].name}</b>`;
const cardHTML = (t) =>
  `<div class="card ${t}"><span class="ico">${RPS[t].icon}</span><span class="nm">${RPS[t].name}</span></div>`;

function closeModals() {
  UI.modalRoot.innerHTML = '';
}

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

function isLive() {
  return S.phase === 'main' || S.phase === 'sudden';
}

function canPlay() {
  return isLive() && !S.over && !S.busy && S.turn === 'human' && !S.pendingH;
}

function supportNeed(type) {
  if (type === 'eye') return 2;
  if (type === 'left') return 1;
  if (type === 'right') return 2;
  return 0;
}

function humanCanUse(type) {
  return canPlay() && S.pool.length >= supportNeed(type);
}

function aiCanUse(type) {
  return S.pool.length >= supportNeed(type);
}

function render() {
  // 极端情况：声明不出的牌型恰好是手里仅剩的牌型时，声明自动作废
  if (S.forbiddenH && S.human.hand.length && S.human.hand.every((t) => t === S.forbiddenH)) {
    S.forbiddenH = null;
    S.earExclude = null;
  }

  UI.scoreYou.textContent = String(S.human.wins);
  UI.scoreAi.textContent = String(S.ai.wins);

  let title = `第 ${S.roundNo} 局`;
  if (S.phase === 'sudden') {
    title += ` · 加赛${S.suddenAttempt > 1 ? ' ' + S.suddenAttempt : ''}`;
  }
  UI.roundTitle.textContent = title;
  UI.roundScore.textContent = `${S.score.h} : ${S.score.a}`;
  UI.poolTag.textContent = `猜拳牌堆 ${S.pool.length}`;
  UI.youSupportTag.textContent = `辅助 ${S.human.support.length}`;
  UI.aiSupportTag.textContent = `辅助 ${S.ai.support.length}`;

  renderHands();
  renderSupports();
  renderSlots();
  updateHint();
}

function renderHands() {
  UI.youHand.innerHTML = '';
  S.human.hand.forEach((type, i) => {
    const card = makeCard(type);
    if (S.forbiddenH === type) {
      card.classList.add('forbidden');
      card.title = '你已声明本回合不出它';
    } else if (canPlay()) {
      card.classList.add('playable');
      card.addEventListener('click', () => onHumanPlay(i));
    }
    UI.youHand.appendChild(card);
  });

  UI.aiHand.innerHTML = '';
  for (let i = 0; i < S.ai.hand.length; i++) {
    UI.aiHand.appendChild(makeCard(null, { back: true, small: true }));
  }
}

function renderSupports() {
  UI.supportRow.innerHTML = '';
  if (!S.human.support.length) {
    const d = document.createElement('div');
    d.className = 'no-support';
    d.textContent = '没有辅助卡了';
    UI.supportRow.appendChild(d);
    return;
  }
  S.human.support.forEach((type, i) => {
    const usable = humanCanUse(type);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'support' + (usable ? '' : ' disabled');
    btn.title = SUPPORT[type].desc;
    btn.innerHTML =
      `<span class="s-ico">${SUPPORT[type].icon}</span>` +
      `<span class="s-nm">${SUPPORT[type].name}</span>`;
    if (usable) btn.addEventListener('click', () => useHumanSupport(i));
    UI.supportRow.appendChild(btn);
  });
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

    let aiEl;
    let youEl;
    let badgeText = '·';
    let badgeCls = '';

    if (m) {
      slot.classList.add('done');
      aiEl = makeCard(m.a, { small: true });
      youEl = makeCard(m.h, { small: true });
      badgeText = m.res === 'h' ? '胜' : m.res === 'a' ? '负' : '平';
      badgeCls = m.res === 'h' ? 'win' : m.res === 'a' ? 'lose' : 'tie';
    } else if (i === S.matchupIndex && isLive()) {
      slot.classList.add('active');
      // 电脑的牌永远盖着，直到结算
      aiEl = makeCard(null, { back: true, small: true });
      youEl = S.pendingH
        ? makeCard(S.pendingH, { small: true })
        : makeCard(null, { back: true, small: true, dim: true });
      badgeText = '?';
      badgeCls = 'question';
    } else {
      aiEl = makeCard(null, { back: true, small: true, dim: true });
      youEl = makeCard(null, { back: true, small: true, dim: true });
    }

    const badge = document.createElement('span');
    badge.className = 'badge ' + badgeCls;
    badge.textContent = badgeText;

    stack.appendChild(aiEl);
    stack.appendChild(badge);
    stack.appendChild(youEl);
    slot.appendChild(label);
    slot.appendChild(stack);
    UI.slots.appendChild(slot);
  }
}

function updateHint() {
  let text;
  if (S.over) {
    text = '比赛结束';
  } else if (S.phase === 'punish') {
    text = '本局结算中…';
  } else if (S.busy) {
    text = S.turn === 'ai' ? '电脑正在准备…' : '…';
  } else if (S.forbiddenH) {
    text = `本回合你已声明不出【${RPS[S.forbiddenH].name}】，选一张手牌`;
  } else if (isLive()) {
    text = '轮到你出牌 —— 点一张手牌，或先用辅助卡';
  } else {
    text = '';
  }
  UI.hint.textContent = text;
}

/* ===================== 战报 / 提示 ===================== */

function addLog(html, kind) {
  const li = document.createElement('li');
  li.className = 'log-item ' + (kind || 'sys');
  li.innerHTML = html;
  UI.log.appendChild(li);
  UI.log.scrollTop = UI.log.scrollHeight;
}

let bannerTimer = null;
function showBanner(text, tone) {
  UI.banner.textContent = text;
  UI.banner.className = 'banner show ' + (tone || '');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => UI.banner.classList.remove('show'), 1300);
}

function toast(text) {
  const d = document.createElement('div');
  d.className = 'toast';
  d.textContent = text;
  UI.toasts.appendChild(d);
  requestAnimationFrame(() => d.classList.add('in'));
  setTimeout(() => {
    d.classList.remove('in');
    setTimeout(() => d.remove(), 300);
  }, 2400);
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
      btn.addEventListener('click', () => {
        overlay.remove();
        resolve(b.value);
      });
      actions.appendChild(btn);
    });

    overlay.appendChild(box);
    UI.modalRoot.appendChild(overlay);
  });
}

function chooseDiscard(title, text) {
  const buttons = S.human.hand.map((t, i) => ({
    label: RPS[t].name,
    value: i,
    card: t,
  }));
  return modal({ title, html: `<p>${text}</p>`, buttons });
}

/* ===================== 牌堆 ===================== */

function dealRps(size) {
  const deck = shuffle([...RPS_DECK]);
  S.human.hand = deck.splice(0, size);
  S.ai.hand = deck.splice(0, size);
  S.pool = deck;
}

function humanDrawFromPool() {
  if (!S.pool.length) return null;
  const card = S.pool.splice(randInt(S.pool.length), 1)[0];
  S.aiKnownPool = []; // 牌堆里少了一张，电脑无法再确定之前看到的牌都在牌堆
  return card;
}

function aiDrawFromPool() {
  if (!S.pool.length) return null;
  const card = S.pool.splice(randInt(S.pool.length), 1)[0];
  const i = S.aiKnownPool.indexOf(card);
  if (i >= 0) S.aiKnownPool.splice(i, 1);
  return card;
}

function drawSupportPool() {
  if (!S.supportPool.length) return null;
  return S.supportPool.splice(randInt(S.supportPool.length), 1)[0];
}

/* ===================== 流程 ===================== */

async function startMatch() {
  GEN++;
  closeModals();

  S.human = { hand: [], support: [], wins: 0 };
  S.ai = { hand: [], support: [], wins: 0 };
  S.supportPool = shuffle([...SUPPORT_DECK]);
  S.human.support = S.supportPool.splice(0, 3);
  S.ai.support = S.supportPool.splice(0, 3);
  S.roundNo = 1;
  S.over = false;
  S.phase = 'main';
  S.busy = true;
  S.turn = 'ai';
  S.matchups = [];
  S.pendingH = null;
  S.pendingA = null;
  S.committedA = null;
  S.score = { h: 0, a: 0 };

  UI.log.innerHTML = '';
  addLog(`比赛开始：先赢 ${WIN_TARGET} 局者获胜。`, 'sys');
  addLog(`你的辅助卡：${S.human.support.map((t) => SUPPORT[t].name).join('、')}。`, 'you');
  addLog(`电脑拿到了 ${S.ai.support.length} 张辅助卡。`, 'ai');

  render();
  await sleep(280);
  startRound(3);
}

function startRound(size) {
  S.roundSize = size;
  S.suddenAttempt = 1;
  S.matchupIndex = 0;
  S.matchups = [];
  S.score = { h: 0, a: 0 };
  S.pendingH = null;
  S.pendingA = null;
  S.committedA = null;
  S.forbiddenH = null;
  S.earExclude = null;
  S.aiLeast = null;
  S.aiKnownPool = [];
  S.aiHiddenOut = [];
  S.publicOut = [];
  S.phase = size === 3 ? 'main' : 'sudden';
  S.over = false;

  dealRps(size);
  addLog(`—— 第 ${S.roundNo} 局：双方各抽 ${size} 张 ——`, 'round');
  render();
  showBanner(`第 ${S.roundNo} 局`);
  nextMatchupFlow();
}

async function nextMatchupFlow() {
  const gen = GEN;

  S.pendingH = null;
  S.pendingA = null;
  S.committedA = null;
  S.forbiddenH = null;
  S.earExclude = null;
  S.aiLeast = null;
  S.turn = 'ai';
  S.busy = true;
  render();

  await sleep(380);
  if (gen !== GEN) return;

  await aiMaybeUseSupport();
  if (gen !== GEN) return;

  await sleep(180);
  if (gen !== GEN) return;

  S.turn = 'human';
  S.busy = false;
  render();
}

function onHumanPlay(index) {
  if (!canPlay()) return;
  const type = S.human.hand[index];
  if (!type || type === S.forbiddenH) return;

  S.human.hand.splice(index, 1);
  S.pendingH = type;
  S.turn = 'ai';
  S.busy = true;
  render();
  aiCommit();
}

function commitAiCard(card) {
  if (!card) card = 'rock';
  const i = S.ai.hand.indexOf(card);
  if (i >= 0) S.ai.hand.splice(i, 1);
  S.committedA = card;
  S.pendingA = card;
}

async function aiCommit() {
  const gen = GEN;

  await sleep(360);
  if (gen !== GEN) return;

  if (!S.committedA) commitAiCard(aiChooseCard());
  S.pendingA = S.committedA;
  render();

  await sleep(420);
  if (gen !== GEN) return;

  resolveMatchup();
}

async function resolveMatchup() {
  const gen = GEN;
  const h = S.pendingH;
  const a = S.pendingA;
  if (!h || !a) return;

  const res = compare(h, a);
  S.matchups.push({ h, a, res });
  S.publicOut.push(h, a);
  if (res === 'h') S.score.h++;
  else if (res === 'a') S.score.a++;
  S.pendingH = null;
  S.pendingA = null;

  render();

  const idx = S.matchupIndex + 1;
  const tail = res === 'h' ? '你胜' : res === 'a' ? '电脑胜' : '平局';
  addLog(`第 ${idx} 回合：你 ${nm(h)} · 电脑 ${nm(a)} → ${tail}`,
    res === 'h' ? 'win' : res === 'a' ? 'lose' : 'tie');
  showBanner(
    res === 'h' ? '这回合你赢了' : res === 'a' ? '这回合电脑赢了' : '平局',
    res === 'h' ? 'good' : res === 'a' ? 'bad' : ''
  );

  await sleep(1050);
  if (gen !== GEN) return;

  S.matchupIndex++;

  if (S.phase === 'sudden') {
    if (res !== 't') {
      finishRound(res === 'h' ? 'human' : 'ai');
      return;
    }
    if (S.matchupIndex >= S.roundSize) {
      S.suddenAttempt++;
      addLog('加赛两回合都平，重新洗牌、各抽两张。', 'sys');
      await sleep(700);
      if (gen !== GEN) return;
      startSuddenAttempt();
      return;
    }
    nextMatchupFlow();
    return;
  }

  if (S.matchupIndex >= 3) {
    if (S.score.h === S.score.a) {
      enterSudden();
      return;
    }
    finishRound(S.score.h > S.score.a ? 'human' : 'ai');
    return;
  }
  nextMatchupFlow();
}

async function enterSudden() {
  const gen = GEN;
  addLog('三回合打平，进入加赛：全部洗牌，各抽 2 张，先赢一回合者胜。', 'sys');
  showBanner('平局 · 加赛');
  await sleep(1200);
  if (gen !== GEN) return;
  S.suddenAttempt = 1;
  startSuddenAttempt();
}

function startSuddenAttempt() {
  S.roundSize = 2;
  S.matchupIndex = 0;
  S.matchups = [];
  S.score = { h: 0, a: 0 };
  S.pendingH = null;
  S.pendingA = null;
  S.committedA = null;
  S.forbiddenH = null;
  S.earExclude = null;
  S.aiLeast = null;
  S.aiKnownPool = [];
  S.aiHiddenOut = [];
  S.publicOut = [];
  S.phase = 'sudden';

  dealRps(2);
  addLog(`—— 加赛第 ${S.suddenAttempt} 次：双方各抽 2 张 ——`, 'round');
  render();
  showBanner(`加赛 · 第 ${S.suddenAttempt} 次`);
  nextMatchupFlow();
}

async function finishRound(winner) {
  const gen = GEN;

  S.phase = 'punish';
  S.busy = true;
  S.turn = 'none';

  if (winner === 'human') {
    S.human.wins++;
    addLog(`★ 你赢下了第 ${S.roundNo} 局！`, 'win');
  } else {
    S.ai.wins++;
    addLog(`★ 电脑赢下了第 ${S.roundNo} 局。`, 'lose');
  }
  render();
  showBanner(
    winner === 'human' ? `你赢下第 ${S.roundNo} 局` : `电脑赢下第 ${S.roundNo} 局`,
    winner === 'human' ? 'good' : 'bad'
  );

  await sleep(1300);
  if (gen !== GEN) return;

  if (S.human.wins >= WIN_TARGET || S.ai.wins >= WIN_TARGET) {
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
    addLog('公共辅助牌堆已经空了，本局没有惩罚结算。', 'sys');
    return;
  }

  if (winner === 'human') {
    const choice = await modal({
      title: `第 ${S.roundNo} 局 · 你赢了`,
      html:
        `<p>要求电脑接受惩罚吗？</p>` +
        `<p class="muted">电脑接受：它做惩罚，并从公共牌堆拿 1 张辅助卡。<br>` +
        `电脑拒绝：你从公共牌堆拿 1 张辅助卡。</p>`,
      buttons: [
        { label: '算了', value: 'skip' },
        { label: '要求惩罚', value: 'demand', primary: true },
      ],
    });
    if (gen !== GEN) return;

    if (choice === 'skip') {
      addLog('你放过了电脑，没有要求惩罚。', 'sys');
      return;
    }

    if (Math.random() < 0.7) {
      const card = drawSupportPool();
      if (card) S.ai.support.push(card);
      const task = pick(PUNISHMENTS);
      addLog(`电脑接受了惩罚：${task} 它从公共牌堆拿走 1 张辅助卡。`, 'ai');
      await modal({
        title: '电脑接受惩罚',
        html:
          `<p>电脑：「行吧……」</p>` +
          `<p>惩罚：<b>${task}</b></p>` +
          `<p class="muted">它从公共牌堆拿走 1 张辅助卡。</p>`,
        buttons: [{ label: '继续', value: 1, primary: true }],
      });
    } else {
      const card = drawSupportPool();
      if (card) S.human.support.push(card);
      addLog(
        `电脑拒绝了惩罚，你从公共牌堆拿走 1 张辅助卡` +
        (card ? `（${SUPPORT[card].name}）` : '') + '。',
        'win'
      );
      await modal({
        title: '电脑拒绝惩罚',
        html:
          `<p>电脑：「不要。」</p>` +
          `<p>你从公共牌堆拿走了一张辅助卡` +
          (card ? `：<b>${SUPPORT[card].name}</b>` : '') + `。</p>`,
        buttons: [{ label: '继续', value: 1, primary: true }],
      });
    }
    render();
    return;
  }

  // 电脑赢了
  if (Math.random() < 0.35) {
    addLog('电脑没有要求惩罚。', 'sys');
    return;
  }

  const choice = await modal({
    title: '电脑要求惩罚',
    html:
      `<p>电脑赢下了这一局，要求你接受惩罚。</p>` +
      `<p class="muted">接受：你执行惩罚，并从公共牌堆拿 1 张辅助卡。<br>` +
      `拒绝：电脑从公共牌堆拿 1 张辅助卡。</p>`,
    buttons: [
      { label: '接受惩罚', value: 'accept', primary: true },
      { label: '拒绝', value: 'refuse' },
    ],
  });
  if (gen !== GEN) return;

  if (choice === 'accept') {
    const card = drawSupportPool();
    if (card) S.human.support.push(card);
    const task = pick(PUNISHMENTS);
    addLog(`你接受了惩罚：${task}`, 'you');
    await modal({
      title: '惩罚',
      html:
        `<p>惩罚内容：<b>${task}</b></p>` +
        (card
          ? `<p class="muted">你从公共牌堆拿到一张辅助卡：<b>${SUPPORT[card].name}</b>。</p>`
          : `<p class="muted">公共牌堆已经空了，没有卡可拿。</p>`),
      buttons: [{ label: '我认了', value: 1, primary: true }],
    });
  } else {
    const card = drawSupportPool();
    if (card) S.ai.support.push(card);
    addLog(
      `你拒绝了惩罚，电脑从公共牌堆拿走 1 张辅助卡` +
      (card ? `（${SUPPORT[card].name}）` : '') + '。',
      'ai'
    );
    await modal({
      title: '拒绝惩罚',
      html: `<p>电脑耸耸肩，从公共牌堆拿走了一张辅助卡。</p>`,
      buttons: [{ label: '继续', value: 1, primary: true }],
    });
  }
  render();
}

async function gameOver() {
  const gen = GEN;

  S.over = true;
  S.phase = 'over';
  S.busy = true;
  render();

  const win = S.human.wins > S.ai.wins;
  addLog(win ? '🎉 你赢下了整场比赛！' : '电脑赢下了整场比赛。', win ? 'win' : 'lose');

  await sleep(900);
  if (gen !== GEN) return;

  const v = await modal({
    title: win ? '胜利' : '惜败',
    html:
      `<p class="final-score">${S.human.wins} : ${S.ai.wins}</p>` +
      `<p class="muted">${win ? '你把电脑按在了牌桌上。' : '再来一局，找回场子。'}</p>`,
    buttons: [{ label: '再来一局', value: 'again', primary: true }],
  });
  if (v === 'again') startMatch();
}

/* ===================== 辅助卡：人类 ===================== */

async function useHumanSupport(index) {
  if (!canPlay()) return;
  const type = S.human.support[index];
  if (!type || !humanCanUse(type)) return;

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

  const idx = S.human.support.indexOf(type);
  if (idx < 0) return;

  S.human.support.splice(idx, 1);
  S.busy = true;
  render();
  addLog(`你使用了【${SUPPORT[type].name}】。`, 'you');

  await runSupport(type, 'human');
  if (gen !== GEN) return;

  S.busy = false;
  render();
}

function runSupport(type, who) {
  const human = who === 'human';
  if (type === 'eye') return human ? humanEye() : aiEye();
  if (type === 'left') return human ? humanLeft() : aiLeft();
  if (type === 'right') return human ? humanRight() : aiRight();
  if (type === 'mouth') return human ? humanMouth() : aiMouth();
  if (type === 'ear') return human ? humanEar() : aiEar();
  return Promise.resolve();
}

async function humanEye() {
  const seen = shuffle([...S.pool]).slice(0, 2);
  addLog(
    `你看到本局未抽到的牌：${seen.map((t) => `【${RPS[t].name}】`).join('、')}。`,
    'you'
  );
  await modal({
    title: '眼睛',
    html:
      `<p>本局没有被抽到的牌中，你看到了这两张：</p>` +
      `<div class="reveal-row">${seen.map(cardHTML).join('')}</div>`,
    buttons: [{ label: '记住了', value: 1, primary: true }],
  });
}

async function humanLeft() {
  const gen = GEN;
  const drawn = humanDrawFromPool();
  if (drawn) S.human.hand.push(drawn);
  S.aiLeast = null;
  render();
  addLog('你摸了一张牌。', 'you');

  const idx = await chooseDiscard('左手', '多摸了一张。选择一张弃置（会展示给电脑）：');
  if (gen !== GEN) return;

  const card = S.human.hand.splice(idx, 1)[0];
  if (!card) return;
  S.publicOut.push(card);
  render();
  addLog(`你弃置了 ${nm(card)}，并展示给电脑。`, 'you');
}

async function humanRight() {
  const gen = GEN;

  const hDrawn = humanDrawFromPool();
  if (hDrawn) S.human.hand.push(hDrawn);
  const aDrawn = aiDrawFromPool();
  if (aDrawn) S.ai.hand.push(aDrawn);
  S.aiLeast = null;
  render();
  addLog('双方各摸了一张牌。', 'you');

  const idx = await chooseDiscard('右手', '选择你弃置的一张（不会展示给电脑）：');
  if (gen !== GEN) return;

  const hCard = S.human.hand.splice(idx, 1)[0];
  const aIdx = randInt(S.ai.hand.length);
  const aCard = S.ai.hand.splice(aIdx, 1)[0];
  if (!hCard || !aCard) return;
  S.publicOut.push(aCard);
  render();
  addLog(
    `你弃置了 ${nm(hCard)}（未展示），电脑弃置了 ${nm(aCard)} 展示给你。`,
    'you'
  );
}

async function humanMouth() {
  const t = leastType(S.ai.hand);
  addLog(`电脑说：它手里数量最少的是 ${nm(t)}。`, 'you');
  await modal({
    title: '嘴巴',
    html:
      `<p>电脑说：「我手里数量最少的是 ${RPS[t].icon} <b>${RPS[t].name}</b>。」</p>`,
    buttons: [{ label: '知道了', value: 1, primary: true }],
  });
}

async function humanEar() {
  if (!S.committedA) commitAiCard(aiChooseCard());
  const answer = pick(ORDER.filter((t) => t !== S.committedA));
  addLog(`电脑说：它下一张一定不是 ${nm(answer)}。`, 'you');
  await modal({
    title: '耳朵',
    html:
      `<p>电脑说：「我下一张<b>一定不是</b> ${RPS[answer].icon} <b>${RPS[answer].name}</b>。」</p>`,
    buttons: [{ label: '收到', value: 1, primary: true }],
  });
}

/* ===================== 辅助卡：电脑 ===================== */

async function aiEye() {
  const seen = shuffle([...S.pool]).slice(0, 2);
  // 两次「眼睛」可能看到同一张牌，按牌堆实际数量去重，避免重复扣减
  for (const c of seen) {
    const known = S.aiKnownPool.filter((t) => t === c).length;
    const inPool = S.pool.filter((t) => t === c).length;
    if (known < inPool) S.aiKnownPool.push(c);
  }
  addLog('电脑查看了本局未抽到的两张牌。', 'ai');
  toast('电脑用【眼睛】看了牌堆');
}

async function aiLeft() {
  const drawn = aiDrawFromPool();
  if (drawn) S.ai.hand.push(drawn);
  const idx = randInt(S.ai.hand.length);
  const card = S.ai.hand.splice(idx, 1)[0];
  if (!card) return;
  S.publicOut.push(card);
  addLog(`电脑摸了一张牌，弃置 ${nm(card)} 展示给你。`, 'ai');
  toast('电脑用【左手】换了一张牌');
  render();
}

async function aiRight() {
  const gen = GEN;

  const aDrawn = aiDrawFromPool();
  if (aDrawn) S.ai.hand.push(aDrawn);
  const hDrawn = humanDrawFromPool();
  if (hDrawn) S.human.hand.push(hDrawn);
  S.aiLeast = null;
  render();
  addLog('电脑发动右手：双方各摸一张牌。', 'ai');

  const idx = await chooseDiscard('电脑使用【右手】', '你摸了一张牌。选择一张弃置（会展示给电脑）：');
  if (gen !== GEN) return;

  const hCard = S.human.hand.splice(idx, 1)[0];
  const aIdx = randInt(S.ai.hand.length);
  const aCard = S.ai.hand.splice(aIdx, 1)[0];
  if (!hCard || !aCard) return;

  S.publicOut.push(hCard);
  S.aiHiddenOut.push(aCard);
  render();
  addLog(`你弃置了 ${nm(hCard)}（展示给电脑），电脑弃置一张牌（未展示）。`, 'ai');
  toast('电脑用【右手】逼你亮了一张牌');
}

async function aiMouth() {
  const t = leastType(S.human.hand);
  S.aiLeast = t;
  addLog(`电脑得知你手中最少的是 ${nm(t)}。`, 'ai');
  toast('电脑用【嘴巴】打听了你的手牌');
}

async function aiEar() {
  const gen = GEN;
  const answer = await modal({
    title: '电脑使用【耳朵】',
    html:
      `<p>电脑问：「你下一张一定不会出哪一种？」</p>` +
      `<p class="muted">选一种你这回合不会出的牌型。声明之后，本回合不能出它。</p>` +
      `<p class="muted">你的手牌：${S.human.hand.map((t) => RPS[t].icon).join(' ')}</p>`,
    buttons: ORDER.map((t) => ({ label: RPS[t].name, value: t, card: t })),
  });
  if (gen !== GEN) return;

  if (S.human.hand.every((t) => t === answer)) {
    addLog(`你声明不出 ${nm(answer)}，但那样就无牌可出了——声明作废。`, 'sys');
    return;
  }

  S.forbiddenH = answer;
  S.earExclude = answer;
  addLog(`你回答：「我下一张不是 ${nm(answer)}。」`, 'ai');
  toast('电脑用【耳朵】排除了你的一种牌');
  render();
}

/* ===================== 电脑出牌决策 ===================== */

function unseenCounts() {
  const c = { rock: 4, scissors: 4, paper: 2 };
  const sub = (arr) => {
    for (const t of arr) if (c[t] > 0) c[t]--;
  };
  sub(S.ai.hand);
  sub(S.publicOut);
  sub(S.aiHiddenOut);
  sub(S.aiKnownPool);
  return c;
}

function sampleHand(counts, n) {
  const bag = [];
  for (const t of ORDER) {
    for (let i = 0; i < counts[t]; i++) bag.push(t);
  }
  if (bag.length < n) n = bag.length;
  for (let i = 0; i < n; i++) {
    const j = i + randInt(bag.length - i);
    const tmp = bag[i];
    bag[i] = bag[j];
    bag[j] = tmp;
  }
  return bag.slice(0, n);
}

function handConsistent(hand, least) {
  const c = { rock: 0, scissors: 0, paper: 0 };
  for (const t of hand) c[t]++;
  const m = Math.min(c.rock, c.scissors, c.paper);
  return c[least] === m;
}

function aiChooseCard() {
  if (S.committedA) return S.committedA;
  if (!S.ai.hand.length) return null;

  const counts = unseenCounts();
  // 电脑不知道人类这回合出了什么，所以要把「已扣在桌上」的那张也算进手牌
  const size = S.human.hand.length + (S.pendingH ? 1 : 0);
  const N = 300;
  const samples = [];
  let tries = 0;

  while (samples.length < N && tries < N * 25) {
    tries++;
    const hand = sampleHand(counts, size);
    if (S.aiLeast && !handConsistent(hand, S.aiLeast)) continue;

    let choices = hand;
    if (S.earExclude) {
      const filtered = hand.filter((t) => t !== S.earExclude);
      if (filtered.length) choices = filtered;
    }
    if (!choices.length) continue;
    samples.push(choices[randInt(choices.length)]);
  }
  if (!samples.length) samples.push(pick(ORDER));

  const candidates = [...new Set(S.ai.hand)];
  const jitter = samples.length * 0.09;
  let best = [];
  let bestScore = -Infinity;

  for (const cand of candidates) {
    let score = 0;
    for (const p of samples) {
      const r = compare(cand, p);
      score += r === 'h' ? 1 : r === 't' ? 0 : -1;
    }
    score += (Math.random() - 0.5) * jitter;

    if (score > bestScore + 1e-9) {
      bestScore = score;
      best = [cand];
    } else if (Math.abs(score - bestScore) <= 1e-9) {
      best.push(cand);
    }
  }
  // 偶尔走一步「随手棋」，别让电脑显得太无情
  if (Math.random() < 0.12) return pick(S.ai.hand);
  return pick(best);
}

async function aiMaybeUseSupport() {
  if (S.committedA) return;
  const usable = S.ai.support.filter((t) => aiCanUse(t));
  if (!usable.length) return;
  if (Math.random() > 0.62) return;

  const order =
    S.matchupIndex === 0
      ? ['eye', 'mouth', 'right', 'left', 'ear']
      : ['ear', 'mouth', 'right', 'left', 'eye'];
  const type = order.find((t) => usable.includes(t));
  if (!type) return;

  S.ai.support.splice(S.ai.support.indexOf(type), 1);
  addLog(`电脑使用了【${SUPPORT[type].name}】。`, 'ai');
  render();

  await sleep(420);
  await runSupport(type, 'ai');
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
    title: '猜拳对决',
    html:
      `<p>你和电脑各抽 3 张猜拳牌，分 3 个回合同时出牌，赢下回合多的人拿下本局。</p>` +
      `<p>辅助卡可以窥牌、换牌、逼问对手；输掉一局的人还要面对惩罚。</p>` +
      `<p class="muted">先赢 3 局的人赢下整场比赛。</p>` +
      `<p class="muted">想和朋友同屏玩？点右上角「双人」。</p>`,
    buttons: [
      { label: '先看规则', value: 'rules' },
      { label: '开始游戏', value: 'start', primary: true },
    ],
  });
  if (v === 'rules') await rulesModal();
  startMatch();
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
  if (ok) startMatch();
}

function init() {
  UI.rulesBtn.addEventListener('click', rulesModal);
  UI.restartBtn.addEventListener('click', onRestart);
  window.addEventListener('unhandledrejection', (e) => {
    // 重开导致的悬挂流程不算错误
    console.error(e.reason);
  });
  render();
  intro();
}

window.addEventListener('DOMContentLoaded', init);
