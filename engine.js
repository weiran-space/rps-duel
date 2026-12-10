'use strict';

/* =====================================================================
   联机版游戏引擎（服务端）
   ---------------------------------------------------------------------
   纯状态机，不依赖任何 DOM。服务器持有一局的完整状态，向每个玩家
   发送“只包含他能看到的信息”的视图；客户端只负责渲染和发操作。
   ===================================================================== */

const RPS = {
  rock:     { name: '石头', icon: '✊' },
  scissors: { name: '剪刀', icon: '✌️' },
  paper:    { name: '布',   icon: '✋' },
};
const ORDER = ['rock', 'scissors', 'paper'];
const BEATS = { rock: 'scissors', scissors: 'paper', paper: 'rock' };
const RPS_DECK = [
  'rock', 'rock', 'rock', 'rock',
  'scissors', 'scissors', 'scissors', 'scissors',
  'paper', 'paper',
];

const SUPPORT = {
  eye:   { name: '眼睛' },
  left:  { name: '左手' },
  right: { name: '右手' },
  mouth: { name: '嘴巴' },
  ear:   { name: '耳朵' },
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

const randInt = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[randInt(a.length)];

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

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

const nm = (t) => `<b class="c-${t}">${RPS[t].name}</b>`;
const cardHTML = (t) =>
  `<div class="card ${t}"><span class="ico">${RPS[t].icon}</span><span class="nm">${RPS[t].name}</span></div>`;

class Game {
  constructor(names, opts = {}) {
    this.names = names.slice(0, 2);
    this.target = opts.target || 2;
    this.speed = opts.speed || 1;
    this.gameId = opts.gameId || ('game-' + Date.now());
    this.onChange = opts.onChange || (() => {});
    this.log = [];
    this.flashes = [null, null];
    this.flashSeq = 1;
    this.supportPool = shuffle([...SUPPORT_DECK]);
    this.supports = [
      this.supportPool.splice(0, 3),
      this.supportPool.splice(0, 3),
    ];
    this.wins = [0, 0];
    this.roundNo = 1;
    this.notes = [[], []];
    this.pending = null;
    this.punish = null;
    this.winner = null;
    this.over = false;
    this.seq = 0;
    this.startRound(3);
  }

  /* ---------- 基础 ---------- */

  changed() { this.seq++; this.onChange(); }

  pushLog(html, kind) { this.log.push({ html, kind: kind || 'sys' }); }

  flash(i, title, html) {
    this.flashes[i] = { id: this.flashSeq++, title, html };
    this.changed();
  }

  timer(fn, ms) { setTimeout(fn, ms / (this.speed || 1)); }

  name(i) { return esc(this.names[i]); }

  /* ---------- 对局流程 ---------- */

  startRound(size) {
    this.deal(size);
    this.pushLog(`—— 第 ${this.roundNo} 局：双方各抽 ${size} 张 ——`, 'round');
    this.changed();
  }

  deal(size) {
    this.roundSize = size;
    this.sudden = size !== 3;
    this.matchupIndex = 0;
    this.matchups = [];
    this.score = [0, 0];
    this.committed = [null, null];
    this.forbidden = [null, null];
    this.notes = [[], []];
    this.pending = null;

    const deck = shuffle([...RPS_DECK]);
    this.hands = [deck.splice(0, size), deck.splice(0, size)];
    this.pool = deck;
    this.active = 0;
    this.phase = 'prep';
  }

  startMatchup() {
    this.committed = [null, null];
    this.forbidden = [null, null];
    this.phase = 'prep';
    this.active = 0;
    this.changed();
  }

  playCard(i, index) {
    if (this.phase !== 'prep' || this.active !== i) return false;
    const hand = this.hands[i];
    const type = hand[index];
    if (!type || type === this.forbidden[i]) return false;
    hand.splice(index, 1);
    this.committed[i] = type;

    if (this.committed[0] && this.committed[1]) {
      this.reveal();
      return true;
    }
    this.active = 1 - i;
    this.changed();
    return true;
  }

  reveal() {
    this.phase = 'reveal';
    const p1 = this.committed[0];
    const p2 = this.committed[1];
    const res = compare(p1, p2);
    this.matchups.push({ p1, p2, res });
    if (res === 'p1') this.score[0]++;
    else if (res === 'p2') this.score[1]++;
    this.committed = [null, null];

    const tail = res === 'p1' ? `${this.name(0)} 胜` : res === 'p2' ? `${this.name(1)} 胜` : '平局';
    this.pushLog(
      `第 ${this.matchupIndex + 1} 回合：${this.name(0)} ${nm(p1)} · ${this.name(1)} ${nm(p2)} → ${tail}`,
      res === 't' ? 'tie' : res === 'p1' ? 'p1' : 'p2'
    );
    this.changed();
    this.timer(() => this.afterReveal(), 1600);
  }

  afterReveal() {
    const m = this.matchups[this.matchups.length - 1];
    this.matchupIndex++;

    if (this.sudden) {
      if (m.res !== 't') { this.endRound(m.res === 'p1' ? 0 : 1); return; }
      if (this.matchupIndex >= this.roundSize) {
        this.suddenAttempt++;
        this.pushLog('加赛两回合都平，重新洗牌、各抽两张。', 'sys');
        this.phase = 'wait';
        this.changed();
        this.timer(() => this.startSuddenAttempt(), 900);
        return;
      }
      this.startMatchup();
      return;
    }

    if (this.matchupIndex >= 3) {
      if (this.score[0] === this.score[1]) { this.enterSudden(); return; }
      this.endRound(this.score[0] > this.score[1] ? 0 : 1);
      return;
    }
    this.startMatchup();
  }

  enterSudden() {
    this.pushLog('三回合打平，进入加赛：全部洗牌，各抽 2 张，先赢一回合者胜。', 'sys');
    this.phase = 'wait';
    this.changed();
    this.timer(() => { this.suddenAttempt = 1; this.startSuddenAttempt(); }, 1400);
  }

  startSuddenAttempt() {
    this.deal(2);
    this.pushLog(`—— 加赛第 ${this.suddenAttempt} 次：双方各抽 2 张 ——`, 'round');
    this.changed();
  }

  endRound(winner) {
    this.wins[winner]++;
    this.phase = 'round-end';
    this.pushLog(`★ ${this.name(winner)} 赢下第 ${this.roundNo} 局！`, 'win');
    this.changed();
    this.timer(() => this.afterRound(winner), 1400);
  }

  afterRound(winner) {
    if (this.wins[0] >= this.target || this.wins[1] >= this.target) {
      this.over = true;
      this.phase = 'over';
      this.winner = this.wins[0] > this.wins[1] ? 0 : 1;
      this.pushLog(`${this.name(this.winner)} 赢下整场比赛！`, 'win');
      this.changed();
      return;
    }
    this.startPunishment(winner);
  }

  /* ---------- 惩罚 ---------- */

  startPunishment(winner) {
    if (!this.supportPool.length) {
      this.pushLog('公共辅助牌堆已经空了，本局没有惩罚结算。', 'sys');
      this.phase = 'wait';
      this.changed();
      this.timer(() => this.nextRound(), 900);
      return;
    }
    this.punish = { winner };
    this.phase = 'punish-winner';
    this.changed();
  }

  actPunish(i, action) {
    if (!this.punish) return false;

    if (this.phase === 'punish-winner' && i === this.punish.winner) {
      if (!action.demand) {
        this.pushLog(`${this.name(i)} 放过了对方。`, 'sys');
        this.punish = null;
        this.phase = 'wait';
        this.changed();
        this.timer(() => this.nextRound(), 900);
        return true;
      }
      this.phase = 'punish-loser';
      this.changed();
      return true;
    }

    if (this.phase === 'punish-loser' && i !== this.punish.winner) {
      const winner = this.punish.winner;
      const loser = 1 - winner;
      const card = this.supportPool.length
        ? this.supportPool.splice(randInt(this.supportPool.length), 1)[0]
        : null;

      if (action.accept) {
        if (card) this.supports[loser].push(card);
        const task = pick(PUNISHMENTS);
        this.pushLog(`${this.name(loser)} 接受了惩罚：${task}`, 'sys');
        const cardLine = card
          ? `<p class="muted">${this.name(loser)} 从公共牌堆拿到一张辅助卡：<b>${SUPPORT[card].name}</b>。</p>`
          : '<p class="muted">公共牌堆已经空了，没有卡可拿。</p>';
        this.flash(0, '惩罚', `<p>${this.name(loser)} 接受了惩罚：<b>${task}</b></p>${cardLine}`);
        this.flash(1, '惩罚', `<p>${this.name(loser)} 接受了惩罚：<b>${task}</b></p>${cardLine}`);
      } else {
        if (card) this.supports[winner].push(card);
        this.pushLog(
          `${this.name(loser)} 拒绝了惩罚，${this.name(winner)} 拿走一张辅助卡` +
          (card ? `（${SUPPORT[card].name}）` : '') + '。',
          'sys'
        );
        this.flash(0, '惩罚', `<p>${this.name(loser)} 拒绝了惩罚，${this.name(winner)} 拿走了一张辅助卡。</p>`);
        this.flash(1, '惩罚', `<p>${this.name(loser)} 拒绝了惩罚，${this.name(winner)} 拿走了一张辅助卡。</p>`);
      }

      this.punish = null;
      this.phase = 'wait';
      this.changed();
      this.timer(() => this.nextRound(), 1000);
      return true;
    }
    return false;
  }

  nextRound() {
    this.roundNo++;
    this.startRound(3);
  }

  /* ---------- 辅助卡 ---------- */

  useSupport(i, index) {
    if (this.phase !== 'prep' || this.active !== i) return false;
    const type = this.supports[i][index];
    if (!type) return false;
    const need = { eye: 2, left: 1, right: 2 }[type] || 0;
    if (this.pool.length < need) return false;

    this.supports[i].splice(index, 1);
    this.pushLog(`${this.name(i)} 使用了【${SUPPORT[type].name}】。`, i === 0 ? 'p1' : 'p2');

    if (type === 'eye') {
      const seen = shuffle([...this.pool]).slice(0, 2);
      this.notes[i].push(`眼睛：牌堆里看到 ${seen.map((t) => `【${RPS[t].name}】`).join('、')}`);
      this.flash(i, '眼睛',
        `<p>本局没有被抽到的牌里，你看到了这两张：</p>` +
        `<div class="reveal-row">${seen.map(cardHTML).join('')}</div>`);
      return true;
    }

    if (type === 'left') {
      const drawn = this.pool.splice(randInt(this.pool.length), 1)[0];
      if (drawn) this.hands[i].push(drawn);
      this.pushLog(`${this.name(i)} 摸了一张牌。`, i === 0 ? 'p1' : 'p2');
      this.pending = { player: i, public: true, next: 'prep' };
      this.phase = 'discard';
      this.changed();
      return true;
    }

    if (type === 'right') {
      const mine = this.pool.splice(randInt(this.pool.length), 1)[0];
      if (mine) this.hands[i].push(mine);
      this.pushLog(`${this.name(i)} 摸了一张牌。`, i === 0 ? 'p1' : 'p2');
      this.pending = { player: i, public: false, next: 'right-opp' };
      this.phase = 'discard';
      this.changed();
      return true;
    }

    if (type === 'mouth') {
      const j = 1 - i;
      const t = leastType(this.hands[j]);
      this.pushLog(`${this.name(j)} 报出：我手中数量最少的是 ${nm(t)}。`, j === 0 ? 'p1' : 'p2');
      this.flash(i, '嘴巴',
        `<p>${this.name(j)} 说：「我手里数量最少的是 ${RPS[t].icon} <b>${RPS[t].name}</b>。」</p>`);
      return true;
    }

    if (type === 'ear') {
      const j = 1 - i;
      if (this.committed[j]) {
        const answer = pick(ORDER.filter((t) => t !== this.committed[j]));
        this.pushLog(`${this.name(j)} 说：我这张牌一定不是 ${nm(answer)}。`, j === 0 ? 'p1' : 'p2');
        this.flash(i, '耳朵',
          `<p>${this.name(j)} 说：「我这回合的牌<b>一定不是</b> ${RPS[answer].icon} <b>${RPS[answer].name}</b>。」</p>`);
        return true;
      }
      this.pending = { player: j, next: 'prep' };
      this.phase = 'declare';
      this.changed();
      return true;
    }

    return false;
  }

  actDiscard(i, index) {
    if (this.phase !== 'discard' || !this.pending || this.pending.player !== i) return false;
    const card = this.hands[i][index];
    if (!card) return false;
    this.hands[i].splice(index, 1);

    if (this.pending.public) {
      this.pushLog(`${this.name(i)} 弃置了 ${nm(card)}（展示给对方）。`, i === 0 ? 'p1' : 'p2');
    } else {
      this.notes[i].push(`右手：你弃置了【${RPS[card].name}】（未展示）`);
      this.pushLog(`${this.name(i)} 弃置了一张牌（未展示）。`, i === 0 ? 'p1' : 'p2');
    }

    const next = this.pending.next;

    if (next === 'prep') {
      this.pending = null;
      this.phase = 'prep';
      this.changed();
      return true;
    }

    if (next === 'right-opp') {
      const j = 1 - i;
      const drawn = this.pool.splice(randInt(this.pool.length), 1)[0];
      if (drawn) this.hands[j].push(drawn);
      this.pushLog(`${this.name(j)} 摸了一张牌。`, j === 0 ? 'p1' : 'p2');
      this.pending = { player: j, public: true, next: 'prep' };
      this.phase = 'discard';
      this.changed();
      return true;
    }

    return false;
  }

  actDeclare(i, type) {
    if (this.phase !== 'declare' || !this.pending || this.pending.player !== i) return false;
    if (!ORDER.includes(type)) return false;
    if (this.hands[i].every((t) => t === type)) return false;

    this.forbidden[i] = type;
    this.pushLog(`${this.name(i)} 声明：本回合不出 ${nm(type)}。`, i === 0 ? 'p1' : 'p2');

    const asker = 1 - i;
    this.flash(asker, '耳朵',
      `<p>${this.name(i)} 说：「我下一张<b>一定不是</b> ${RPS[type].icon} <b>${RPS[type].name}</b>。」</p>`);

    this.pending = null;
    this.phase = 'prep';
    this.changed();
    return true;
  }

  /* ---------- 操作入口 ---------- */

  act(i, action) {
    if (!action || typeof action.type !== 'string') return false;
    if (action.type === 'play') return this.playCard(i, action.index);
    if (action.type === 'support') return this.useSupport(i, action.index);
    if (action.type === 'discard') return this.actDiscard(i, action.index);
    if (action.type === 'declare') return this.actDeclare(i, action.cardType);
    if (action.type === 'punish') return this.actPunish(i, action);
    return false;
  }

  /* ---------- 视图 ---------- */

  promptFor(i) {
    if (this.phase === 'prep') return this.active === i ? { type: 'play' } : { type: 'wait' };
    if (this.phase === 'discard' && this.pending && this.pending.player === i) {
      return { type: 'discard', public: !!this.pending.public };
    }
    if (this.phase === 'declare' && this.pending && this.pending.player === i) {
      return {
        type: 'declare',
        options: ORDER.map((t) => ({
          type: t,
          disabled: this.hands[i].every((x) => x === t),
        })),
      };
    }
    if (this.phase === 'punish-winner') {
      return this.punish && this.punish.winner === i ? { type: 'punish-winner' } : { type: 'wait' };
    }
    if (this.phase === 'punish-loser') {
      return this.punish && this.punish.winner !== i ? { type: 'punish-loser' } : { type: 'wait' };
    }
    if (this.phase === 'over') return { type: 'over' };
    return { type: 'wait' };
  }

  viewFor(i) {
    const me = this.names[i];
    const opp = this.names[1 - i];
    return {
      you: {
        index: i,
        name: me,
        hand: this.hands[i].slice(),
        support: this.supports[i].slice(),
        notes: this.notes[i].slice(),
        forbidden: this.forbidden[i],
      },
      opp: {
        name: opp,
        handCount: this.hands[1 - i].length,
        supportCount: this.supports[1 - i].length,
        committed: !!this.committed[1 - i],
      },
      active: this.active,
      phase: this.phase,
      roundNo: this.roundNo,
      roundSize: this.roundSize,
      matchupIndex: this.matchupIndex,
      matchups: this.matchups,
      score: this.score,
      poolCount: this.pool.length,
      supportPoolCount: this.supportPool.length,
      log: this.log,
      prompt: this.promptFor(i),
      flash: this.flashes[i],
      sudden: this.sudden,
      suddenAttempt: this.suddenAttempt,
      wins: this.wins,
      target: this.target,
      over: this.over,
      winner: this.winner,
      committedSelf: this.committed[i],
      seq: this.seq,
      gameId: this.gameId,
    };
  }
}

module.exports = { Game, RPS, SUPPORT };
