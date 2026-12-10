'use strict';

/* =====================================================================
   猜拳对决 · 联机客户端（薄客户端）
   服务器跑完整规则，这里只负责渲染服务器发来的视图 + 发送操作。
   ===================================================================== */

const RPS = {
  rock:     { name: '石头', icon: '✊' },
  scissors: { name: '剪刀', icon: '✌️' },
  paper:    { name: '布',   icon: '✋' },
};
const ORDER = ['rock', 'scissors', 'paper'];
const SUPPORT = {
  eye:   { name: '眼睛', icon: '👁️', desc: '查看本局未抽到的猜拳牌中的两张' },
  left:  { name: '左手', icon: '👈', desc: '自己多摸一张，再弃一张并展示给对手' },
  right: { name: '右手', icon: '👉', desc: '双方各摸一张并弃一张；对手的弃牌展示给你' },
  mouth: { name: '嘴巴', icon: '👄', desc: '让对手报出他手中数量最少的一种牌' },
  ear:   { name: '耳朵', icon: '👂', desc: '让对手告知你他下一张一定不是哪种牌' },
};

const RULES_HTML = `
<div class="rules">
  <h3>双人联机</h3>
  <p>两人各用一台设备打开同一个网址：一个人创建房间，另一个人输入 4 位房间号加入。每台设备只显示自己的手牌，对手只显示数量。</p>

  <h3>辅助阶段（每回合都可以出，也可以不出）</h3>
  <p>每个石头剪刀布回合开始前，双方先按顺序进入辅助阶段，然后才出牌。这个回合可以出辅助卡，下个回合也可以选择一张都不出。</p>
  <p>辅助卡<b>可以不出</b>：直接点「结束辅助」即可进入出牌阶段。</p>
  <ul>
    <li>第 1 局：随机决定谁先出辅助卡（各 50%）；</li>
    <li>之后每局：由<strong>上一局胜者</strong>先出辅助卡（该局每个回合都是他先）。</li>
  </ul>

  <h3>猜拳牌</h3>
  <p>共 10 张：✊ 石头 ×4、✌️ 剪刀 ×4、✋ 布 ×2。每局双方各抽 3 张，分 3 个回合同时出牌，赢下回合多的人获得本局。</p>
  <p class="muted">石头胜剪刀，剪刀胜布，布胜石头；双方出同一种牌则本回合平局。</p>

  <h3>平局加赛</h3>
  <p>3 个回合打平后，全部洗牌，双方各抽 1 张，先赢下这一回合的人胜出；平局就再洗牌各抽 1 张，直到分出胜负。</p>

  <h3>辅助卡</h3>
  <p>共 10 张（每种 2 张），双方各随机 3 张，余下 4 张留在公共牌堆。出牌前使用，用掉即弃。</p>
  <ul>
    <li><b>👁️ 眼睛</b>：查看本局未抽到的 2 张牌。</li>
    <li><b>👈 左手</b>：自己多摸 1 张，再弃 1 张并展示给对手。</li>
    <li><b>👉 右手</b>：双方各摸 1 张并各弃 1 张；对手弃的牌展示给你。</li>
    <li><b>👄 嘴巴</b>：让对手<b>自己</b>报出一种数量最少的牌型；并列最少时由他选一种。</li>
    <li><b>👂 耳朵</b>：让对手告诉你，他第一回合一定不是哪种牌型。</li>
  </ul>

  <h3>惩罚（强制）</h3>
  <p>每局结束后，胜方<b>必须</b>要求败方接受惩罚：</p>
  <ul>
    <li>败方<b>接受</b>：执行惩罚，双方各从公共牌堆拿 1 张辅助卡；</li>
    <li>败方<b>拒绝</b>：胜方从公共牌堆拿 1 张，败方不拿。</li>
  </ul>
  <p class="muted">公共牌堆不够时，按实际剩余张数发放。</p>

  <h3>辅助卡上限</h3>
  <p>每回合辅助阶段结束时，手牌上限为 5 张；超过的退回公共牌堆。用过的辅助卡每局洗回公共堆。</p>

  <h3>最终惩罚</h3>
  <p>先赢 2 局的人获胜；败方<b>不能拒绝</b>最终惩罚，必须完成。</p>

  <h3>胜负</h3>
  <p>先赢 2 局的人赢下整场比赛（三局两胜）。</p>
</div>`;

const $ = (id) => document.getElementById(id);

let code = '';
let token = '';
let view = null;
let es = null;
let lastFlash = 0;
let lastLogLen = -1;
let lastSeq = -1;
let lastGameId = null;
let sending = false;
let rematchSent = false;

/* ===================== 大厅 ===================== */

function setMsg(text) {
  $('lobby-msg').textContent = text || '';
}

async function createRoom() {
  const name = ($('name').value || '').trim().slice(0, 8) || '玩家1';
  setMsg('创建中…');
  try {
    const r = await fetch('/api/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || '创建失败');
    code = d.code;
    token = d.token;
    enterGame();
  } catch (e) {
    setMsg(e.message || '创建失败');
  }
}

async function joinRoom() {
  const name = ($('name').value || '').trim().slice(0, 8) || '玩家2';
  const c = ($('code').value || '').trim();
  if (!/^\d{4}$/.test(c)) {
    setMsg('请输入 4 位数字房间号');
    return;
  }
  setMsg('加入中…');
  try {
    const r = await fetch('/api/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, code: c }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || '加入失败');
    code = c;
    token = d.token;
    enterGame();
  } catch (e) {
    setMsg(e.message || '加入失败');
  }
}

function enterGame() {
  $('lobby').classList.add('hidden');
  $('game').classList.remove('hidden');
  $('room-tag').textContent = `房间 ${code}`;
  try {
    history.replaceState(null, '', '/?room=' + code);
  } catch (e) { /* ignore */ }
  try {
    sessionStorage.setItem('rps-session', JSON.stringify({ code, token }));
  } catch (e) { /* ignore */ }
  connect();
  startPolling();
}

let lostRoom = false;

function startPolling() {
  setInterval(async () => {
    if (lostRoom) return;
    try {
      const r = await fetch(
        `/api/view?code=${encodeURIComponent(code)}&token=${encodeURIComponent(token)}`,
        { cache: 'no-store' }
      );
      if (r.status === 403) {
        lostRoom = true;
        try { sessionStorage.removeItem('rps-session'); } catch (e) { /* ignore */ }
        showModal('房间已失效', '<p>服务器重启或房间已过期。回到大厅重新创建房间即可。</p>',
          [{ label: '返回大厅', value: 1, primary: true }])
          .then(() => { location.href = '/'; });
        return;
      }
      if (!r.ok) return;
      const v = await r.json();
      if (v.waiting) return;
      setConn('已连接', true);
      render(v);
    } catch (e) { /* 下次再试 */ }
  }, 800);
}

/* ===================== 连接 ===================== */

function setConn(text, ok) {
  const el = $('conn');
  el.textContent = text;
  el.style.color = ok ? '#7ee2b8' : '#f0b35e';
}

function connect() {
  if (es) es.close();
  setConn('连接中…', false);
  es = new EventSource(
    '/api/events?code=' + encodeURIComponent(code) + '&token=' + encodeURIComponent(token)
  );
  es.onopen = () => setConn('已连接', true);
  es.onerror = () => setConn('连接中断，正在重连…', false);
  es.onmessage = (e) => {
    try {
      render(JSON.parse(e.data));
    } catch (err) {
      console.error(err);
    }
  };
}

/* ===================== 发送操作 ===================== */

async function send(action) {
  if (sending) return;
  sending = true;
  try {
    const r = await fetch('/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, token, action }),
    });
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      console.warn(d.error || '操作失败');
    }
  } catch (e) {
    console.warn(e);
  }
  setTimeout(() => { sending = false; }, 350);
}

/* ===================== 弹窗 ===================== */

function showModal(title, html, buttons, className) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'overlay';

    const box = document.createElement('div');
    box.className = 'modal' + (className ? ' ' + className : '');
    box.innerHTML =
      `<h2>${title}</h2>` +
      `<div class="modal-body">${html}</div>` +
      `<div class="modal-actions"></div>`;
    const actions = box.querySelector('.modal-actions');

    (buttons || [{ label: '确定', value: 1, primary: true }]).forEach((b) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mbtn' + (b.primary ? ' primary' : '');
      btn.textContent = b.label;
      btn.addEventListener('click', () => {
        overlay.remove();
        resolve(b.value);
      });
      actions.appendChild(btn);
    });

    overlay.appendChild(box);
    $('modal-root').appendChild(overlay);
  });
}

function showRules() {
  return showModal('规则', RULES_HTML, [{ label: '知道了', value: 1, primary: true }], 'rules-modal');
}

function toast(text) {
  const d = document.createElement('div');
  d.className = 'toast';
  d.textContent = text;
  $('toasts').appendChild(d);
  requestAnimationFrame(() => d.classList.add('in'));
  setTimeout(() => {
    d.classList.remove('in');
    setTimeout(() => d.remove(), 300);
  }, 2200);
}

/* ===================== 渲染 ===================== */

function cardEl(type, back, small) {
  const el = document.createElement('div');
  el.className = 'card' + (back ? ' back' : ' ' + type) + (small ? ' small' : '');
  if (back) {
    el.innerHTML = '<span class="back-mark">猜</span>';
  } else {
    el.innerHTML =
      `<span class="ico">${RPS[type].icon}</span>` +
      `<span class="nm">${RPS[type].name}</span>`;
  }
  return el;
}

function render(v) {
  if (v.gameId !== undefined && v.gameId !== lastGameId) {
    lastGameId = v.gameId;
    lastSeq = -1;
  }
  if (v.seq !== undefined && v.seq <= lastSeq) return;
  if (v.seq !== undefined) lastSeq = v.seq;
  view = v;
  const me = v.you;
  const opp = v.opp;

  $('who-p1').textContent = me.index === 0 ? me.name : opp.name;
  $('who-p2').textContent = me.index === 0 ? opp.name : me.name;
  $('score-p1').textContent = String(v.wins[0]);
  $('score-p2').textContent = String(v.wins[1]);

  $('me-name').textContent = me.name;
  $('me-support').textContent = `辅助 ${me.support.length}`;
  $('opp-name').textContent = opp.name;
  $('opp-support').textContent = `辅助 ${opp.supportCount}`;

  let title = `第 ${v.roundNo} 局`;
  if (v.sudden) title += ` · 加赛${v.suddenAttempt > 1 ? ' ' + v.suddenAttempt : ''}`;
  $('round-title').textContent = title;
  $('round-score').textContent = `${v.score[0]} : ${v.score[1]}`;
  $('pool-tag').textContent = `猜拳牌堆 ${v.poolCount}`;

  renderHands(v);
  renderSupports(v);
  renderNotes(v);
  renderSlots(v);
  renderPrompt(v);
  renderLog(v);

  if (v.flash && v.flash.id !== lastFlash) {
    lastFlash = v.flash.id;
    showModal(v.flash.title, v.flash.html, [{ label: '知道了', value: 1, primary: true }]);
  }

  if (!v.over) rematchSent = false;
}

function renderHands(v) {
  const me = v.you;
  const hand = $('you-hand');
  hand.innerHTML = '';
  const play = v.prompt.type === 'play';
  const discard = v.prompt.type === 'discard';

  me.hand.forEach((type, i) => {
    const c = cardEl(type);
    if (type === me.forbidden) {
      c.classList.add('forbidden');
      c.title = '本回合不能出它';
    } else if (play || discard) {
      c.classList.add('playable');
      c.addEventListener('click', () => onCardClick(i));
    }
    hand.appendChild(c);
  });

  const oppHand = $('opp-hand');
  oppHand.innerHTML = '';
  for (let i = 0; i < v.opp.handCount; i++) {
    oppHand.appendChild(cardEl(null, true, true));
  }
}

function onCardClick(index) {
  if (!view) return;
  const p = view.prompt;
  if (p.type === 'play') send({ type: 'play', index });
  else if (p.type === 'discard') send({ type: 'discard', index });
}

function supportNeed(type) {
  if (type === 'eye') return 2;
  if (type === 'left') return 1;
  if (type === 'right') return 2;
  return 0;
}

function renderSupports(v) {
  const me = v.you;
  const row = $('support-row');
  row.innerHTML = '';

  if (!me.support.length) {
    const d = document.createElement('div');
    d.className = 'no-support';
    d.textContent = '没有辅助卡了';
    row.appendChild(d);
    return;
  }

  const support = v.prompt.type === 'support';

  me.support.forEach((type, i) => {
    const usable = support && v.poolCount >= supportNeed(type);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'support' + (usable ? '' : ' disabled');
    btn.title = SUPPORT[type].desc;
    btn.innerHTML =
      `<span class="s-ico">${SUPPORT[type].icon}</span>` +
      `<span class="s-nm">${SUPPORT[type].name}</span>`;
    if (usable) btn.addEventListener('click', () => useSupport(type, i));
    row.appendChild(btn);
  });
}

async function useSupport(type, index) {
  if (!view || view.prompt.type !== 'support') return;
  const ok = await showModal(
    `使用【${SUPPORT[type].name}】？`,
    `<p>${SUPPORT[type].desc}。</p>`,
    [
      { label: '取消', value: 0 },
      { label: '使用', value: 1, primary: true },
    ]
  );
  if (ok) send({ type: 'support', index });
}

function renderNotes(v) {
  const notes = v.you.notes;
  const box = $('notes');
  if (!notes || !notes.length) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML =
    `<div class="notes-title">你的私密情报</div>` +
    notes.map((n) => `<div class="note">${n}</div>`).join('');
}

function renderSlots(v) {
  const slots = $('slots');
  slots.innerHTML = '';
  const meIsP1 = v.you.index === 0;

  for (let i = 0; i < v.roundSize; i++) {
    const m = v.matchups[i];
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
      const myCard = meIsP1 ? m.p1 : m.p2;
      const opCard = meIsP1 ? m.p2 : m.p1;
      const won = m.res === (meIsP1 ? 'p1' : 'p2');
      slot.classList.add('done');
      topEl = cardEl(opCard, false, true);
      bottomEl = cardEl(myCard, false, true);
      badgeText = m.res === 't' ? '平' : won ? '胜' : '负';
      badgeCls = m.res === 't' ? 'tie' : won ? 'win' : 'lose';
    } else if (i === v.matchupIndex && ((v.phase === 'support' || v.phase === 'play' || v.phase === 'discard') || v.phase === 'declare' || v.phase === 'reveal' || v.phase === 'wait')) {
      slot.classList.add('active');
      const topBack = cardEl(null, true, true);
      if (!v.opp.committed) topBack.classList.add('dim');
      topEl = topBack;
      bottomEl = v.committedSelf
        ? cardEl(v.committedSelf, false, true)
        : (() => { const b = cardEl(null, true, true); b.classList.add('dim'); return b; })();
      badgeText = '?';
      badgeCls = 'question';
    } else {
      topEl = cardEl(null, true, true);
      topEl.classList.add('dim');
      bottomEl = cardEl(null, true, true);
      bottomEl.classList.add('dim');
    }

    const badge = document.createElement('span');
    badge.className = 'badge ' + badgeCls;
    badge.textContent = badgeText;

    stack.appendChild(topEl);
    stack.appendChild(badge);
    stack.appendChild(bottomEl);
    slot.appendChild(label);
    slot.appendChild(stack);
    slots.appendChild(slot);
  }
}

function renderPrompt(v) {
  const bar = $('prompt-bar');
  bar.innerHTML = '';
  const p = v.prompt;

  const text = (s, muted) => {
    const el = document.createElement('span');
    el.className = 'prompt-text' + (muted ? ' muted' : '');
    el.textContent = s;
    bar.appendChild(el);
  };
  const button = (label, primary, fn, disabled) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mbtn' + (primary ? ' primary' : '');
    b.textContent = label;
    b.disabled = !!disabled;
    b.addEventListener('click', fn);
    bar.appendChild(b);
  };

  if (p.type === 'support') {
    text(
      v.you.index === v.supportFirst
        ? '辅助阶段（本回合你先手）：可以用辅助卡，也可以不出；完成后点「结束辅助」'
        : '辅助阶段：可以用辅助卡，也可以不出；完成后点「结束辅助」'
    );
    button('结束辅助', true, () => send({ type: 'supportDone' }));
  } else if (p.type === 'wait-support') {
    text('对方正在使用辅助卡…', true);
  } else if (p.type === 'play') {
    text('出牌阶段：点一张手牌');
  } else if (p.type === 'discard') {
    text(`请选择一张弃置（${p.public ? '会' : '不会'}展示给对方）`);
  } else if (p.type === 'mouth') {
    text('对手用【嘴巴】问你：报出一种你手里数量最少的牌型（并列最少时任选一种）：');
    p.options.forEach((t) => {
      button(RPS[t].name, false, () => send({ type: 'mouth', cardType: t }));
    });
  } else if (p.type === 'declare') {
    text('声明一种本回合不会出的牌型：');
    p.options.forEach((o) => {
      button(RPS[o.type].name, false, () => send({ type: 'declare', cardType: o.type }), o.disabled);
    });
  } else if (p.type === 'punish-loser') {
    text('对方要求你接受惩罚：');
    button('接受惩罚', true, () => send({ type: 'punish', accept: true }));
    button('拒绝', false, () => send({ type: 'punish', accept: false }));
  } else if (p.type === 'over') {
    text(v.winner === v.you.index ? '你赢了整场比赛！' : '对方赢了整场比赛。');
    if (v.finalPunishment) text(`最终惩罚（不能拒绝）：${v.finalPunishment}`);
    button('再来一局', true, () => {
      if (rematchSent) return;
      rematchSent = true;
      send({ type: 'rematch' });
    }, rematchSent);
  } else {
    text(v.phase === 'reveal' ? '揭晓中…' : '等待对方…', true);
  }

  $('hint').textContent = '';
}

function renderLog(v) {
  if (v.log.length === lastLogLen) return;
  lastLogLen = v.log.length;
  const el = $('log');
  el.innerHTML = v.log
    .map((l) => `<li class="log-item ${l.kind}">${l.html}</li>`)
    .join('');
  el.scrollTop = el.scrollHeight;
}

/* ===================== 房间 / 离开 ===================== */

async function showRoom() {
  const link = location.origin + '/?room=' + code;
  const r = await showModal(
    '邀请好友',
    `<p>房间号：<b style="font-size:22px;letter-spacing:.2em">${code}</b></p>` +
    `<p class="muted">同一 Wi-Fi 下，让朋友打开（若链接是 localhost，请换成这台电脑的局域网 IP）：</p>` +
    `<p class="link-line">${link}</p>`,
    [
      { label: '复制链接', value: 'copy' },
      { label: '关闭', value: 0, primary: true },
    ]
  );
  if (r === 'copy') {
    try {
      await navigator.clipboard.writeText(link);
      toast('链接已复制');
    } catch (e) {
      toast('复制失败，请手动复制');
    }
  }
}

function leave() {
  if (es) es.close();
  try { sessionStorage.removeItem('rps-session'); } catch (e) { /* ignore */ }
  location.href = location.pathname;
}

/* ===================== 入口 ===================== */

function init() {
  try {
    const saved = JSON.parse(sessionStorage.getItem('rps-session') || 'null');
    if (saved && saved.code && saved.token) {
      code = saved.code;
      token = saved.token;
      enterGame();
      return;
    }
  } catch (e) { /* ignore */ }

  let seenRules = false;
  try { seenRules = localStorage.getItem('rps-rules-seen') === '1'; } catch (e) { /* ignore */ }
  if (!seenRules) {
    try { localStorage.setItem('rps-rules-seen', '1'); } catch (e) { /* ignore */ }
    setTimeout(() => { showRules(); }, 350);
  }

  const params = new URLSearchParams(location.search);
  if (params.get('room')) $('code').value = params.get('room');
  if (params.get('name')) $('name').value = params.get('name');

  $('btn-create').addEventListener('click', createRoom);
  $('btn-join').addEventListener('click', joinRoom);
  $('btn-rules').addEventListener('click', showRules);
  $('btn-lobby-rules').addEventListener('click', showRules);
  $('btn-room').addEventListener('click', showRoom);
  $('btn-leave').addEventListener('click', leave);

  $('code').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') joinRoom();
  });
  $('name').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      if ($('code').value.trim()) joinRoom();
      else createRoom();
    }
  });
}

window.addEventListener('DOMContentLoaded', init);
