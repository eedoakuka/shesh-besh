{
const $ = id => document.getElementById(id), NSVG = 'http://www.w3.org/2000/svg';
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const wait = ms => new Promise(r => setTimeout(r, ms));
const pad = n => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const niceDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const CALLS = { '1-1': 'Hab yak!', '2-2': 'Dubara!', '3-3': 'Dusa!', '4-4': 'Dorji!', '5-5': 'Dubesh!', '6-6': 'Dushesh!', '6-5': 'Shesh besh!' };
BG.load(WEIGHTS);

/* ---------- saved progress: this browser first, then the account copy ---------- */
const LS = 'shesh-besh-v1';
let P = { days: {}, lessons: {}, games: {}, miss: {}, bank: {}, set: { lvl: 0, stop: 0, t: 0 }, cur: { t: 0 } };
const Store = {
  ref: null, ready: false, busy: false, again: false, timer: 0,
  merge(a, b) {
    const r = {}; for (const k of ['days', 'lessons', 'games', 'bank']) r[k] = { ...(b[k] || {}), ...(a[k] || {}) };
    r.miss = { ...(b.miss || {}) }; for (const k in a.miss || {}) if (!r.miss[k] || !r.miss[k].ok) r.miss[k] = a.miss[k];
    for (const k in b.days || {}) if (b.days[k].done && !r.days[k].done) r.days[k] = b.days[k];
    for (const k of ['set', 'cur']) r[k] = ((a[k] && a[k].t) || 0) >= ((b[k] && b[k].t) || 0) ? (a[k] || b[k]) : b[k];
    const ms = Object.entries(r.miss).sort((x, y) => y[1].t - x[1].t); r.miss = Object.fromEntries(ms.slice(0, 80));
    const gs = Object.entries(r.games).sort((x, y) => y[1].t - x[1].t); r.games = Object.fromEntries(gs.slice(0, 400));
    return r;
  },
  local() { try { const s = localStorage.getItem(LS); if (s) P = this.merge(JSON.parse(s), P); } catch (e) {} },
  save() { try { localStorage.setItem(LS, JSON.stringify(P)); } catch (e) {} clearTimeout(this.timer); this.timer = setTimeout(() => this.push(), 900); },
  async push() {
    if (!this.ref || !this.ready) return; if (this.busy) { this.again = true; return; }
    this.busy = true; try { await this.ref.set(JSON.parse(JSON.stringify(P))); } catch (e) { if (e && e.code === 'invalid_argument') this.ref = null; }
    this.busy = false; if (this.again) { this.again = false; this.push(); }
  },
  async connect() {
    try {
      const c = window.claude; if (!c || !c.use) return;
      const [db, user] = await Promise.all([c.use('db'), c.use('user')]); if (!db || !user) return;
      const id = await user.id(); if (!id) return;
      this.ref = db.doc('data/users/' + id + '/progress');
      this.ref.onSnapshot(s => {
        if (s.metadata && (s.metadata.hasPendingWrites || s.metadata.fromCache)) return;
        const first = !this.ready; this.ready = true;
        const before = JSON.stringify(P); if (s.exists) P = this.merge(P, JSON.parse(JSON.stringify(s.data())));
        const changed = JSON.stringify(P) !== before;
        if (changed) { try { localStorage.setItem(LS, JSON.stringify(P)); } catch (e) {} }
        if (first) { if (changed && !touched) boot(); this.push(); }
        if (changed && view === 'stats') drawStats();
      }, () => {});
    } catch (e) {}
  }
};
let touched = false;
addEventListener('pointerdown', () => { touched = true; }, { capture: true });
let today = dayKey(); // a page left open overnight moves on to the new day's lesson
addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(Store.timer); Store.push(); } else if (dayKey() !== today) { today = dayKey(); if (view === 'lesson') openLesson(); } });

/* ---------- the board ---------- */
const FX = 22, FY = 36, CW = 60, BW = 56, W = 890, H = 668, R = 28;
const xL = FX, xR = FX + 6 * CW + BW, xBar = FX + 6 * CW + BW / 2, xT = xR + 6 * CW + 12 + 28;
const px = p => p <= 6 ? xR + CW * (6 - p) + 30 : p <= 12 ? xL + CW * (12 - p) + 30 : p <= 18 ? xL + CW * (p - 13) + 30 : xR + CW * (p - 19) + 30;
const Board = (() => {
  const svg = $('board'), low = p => p <= 12;
  const tri = p => { const x = px(p), b = low(p) ? H - FY : FY, t = low(p) ? b - 238 : b + 238; return `M${x - 28} ${b}L${x} ${t}L${x + 28} ${b}Z`; };
  const star = (x, y, r) => { let d = ''; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, q = i % 2 ? r * .55 : r; d += (i ? 'L' : 'M') + (x + q * Math.sin(a)).toFixed(1) + ' ' + (y - q * Math.cos(a)).toFixed(1); } return d + 'Z'; };
  let tris = '', inl = '', nums = '', hots = '';
  for (let p = 1; p <= 24; p++) {
    const light = p % 2 === 0, x = px(p), b = low(p) ? H - FY : FY, k = low(p) ? -1 : 1;
    tris += `<path d="${tri(p)}" fill="url(#${light ? 'tA' : 'tB'})"/>`;
    inl += `<path d="M${x} ${b + k * 196}l7 ${k * -14}l-7 ${k * -14}l-7 ${k * 14}Z" fill="${light ? '#7d3d22' : '#efcf97'}"/>`;
    nums += `<text class="num" x="${x}" y="${low(p) ? H - 10 : 27}">${p}</text>`;
    hots += `<rect class="hot" data-p="${p}" x="${x - 30}" y="${low(p) ? H / 2 : 0}" width="60" height="${H / 2}"/>`;
  }
  let stars = ''; for (let i = 0; i < 9; i++) stars += `<path d="${star(xBar, 78 + i * 64, 13)}" fill="#efd6a2"/><path d="${star(xBar, 78 + i * 64, 6)}" fill="#7a2a25"/>`;
  const grad = (id, a, b, v) => `<linearGradient id="${id}" x1="0" y1="0" x2="${v ? 0 : 1}" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const stat = `<defs>${grad('fr', '#7c4a29', '#4a2814')}${grad('fl', '#b87842', '#97592d')}${grad('tA', '#f0cd92', '#d9a964', 1)}${grad('tB', '#6d3720', '#4a2212', 1)}
  <radialGradient id="me" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#fffdf4"/><stop offset=".6" stop-color="#f3e6c8"/><stop offset="1" stop-color="#cdb487"/></radialGradient>
  <radialGradient id="op" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#d4575a"/><stop offset=".55" stop-color="#a02a30"/><stop offset="1" stop-color="#5d1118"/></radialGradient>
  <g id="ckM"><circle cy="3" r="${R}" fill="#000" opacity=".3"/><circle r="${R}" fill="url(#me)"/><circle r="19" fill="none" stroke="#b99a63" stroke-width="2"/><path d="${star(0, 0, 11)}" fill="none" stroke="#b99a63" stroke-width="2"/></g>
  <g id="ckO"><circle cy="3" r="${R}" fill="#000" opacity=".3"/><circle r="${R}" fill="url(#op)"/><circle r="19" fill="none" stroke="#e79a92" stroke-width="2" opacity=".8"/><path d="${star(0, 0, 11)}" fill="none" stroke="#e79a92" stroke-width="2" opacity=".8"/></g>
  <marker id="aA" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse"><path d="M0 0 10 5 0 10Z" fill="#19c3d2"/></marker>
  <marker id="aB" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse"><path d="M0 0 10 5 0 10Z" fill="#ffb51f"/></marker></defs>
  <rect width="${W}" height="${H}" rx="18" fill="url(#fr)"/><rect x="5" y="5" width="${W - 10}" height="${H - 10}" rx="14" fill="none" stroke="#d9a964" stroke-width="2" opacity=".7"/>
  <rect x="${xL - 4}" y="${FY}" width="${6 * CW + 8}" height="${H - 2 * FY}" fill="url(#fl)"/><rect x="${xR - 4}" y="${FY}" width="${6 * CW + 8}" height="${H - 2 * FY}" fill="url(#fl)"/>
  <rect x="${xT - 31}" y="${FY}" width="62" height="262" rx="5" fill="#33190c"/><rect x="${xT - 31}" y="${H - FY - 262}" width="62" height="262" rx="5" fill="#33190c"/>
  ${tris}${inl}${stars}`;
  svg.innerHTML = `${stat}${nums}<g id="lMark"></g><g id="lCk"></g><g id="lCnt"></g><g id="lDice"></g><g id="lArr" pointer-events="none"></g><g id="lBad" pointer-events="none"></g>
  <g id="lHot">${hots}<rect class="hot" data-p="25" x="${xBar - 28}" y="${H / 2}" width="56" height="${H / 2}"/><rect class="hot" data-p="0" x="${xT - 34}" y="${H / 2}" width="68" height="${H / 2}"/></g>`;
  const L = n => svg.querySelector('#' + n), ck = [];
  for (const s of [1, -1]) for (let i = 0; i < 15; i++) { const g = document.createElementNS(NSVG, 'use'); g.setAttribute('href', s > 0 ? '#ckM' : '#ckO'); g.setAttribute('class', 'ck'); L('lCk').append(g); ck.push({ s, loc: 0, el: g }); }
  let b = BG.start(), sw = false; // sw: the red player is sitting at the bottom
  // loc is counted from each side's own view: 1-24, 25 bar, 0 off
  const own = s => s > 0 ? b : BG.flip(b);
  const spot = (s, loc, i, n) => {
    if (loc === 25) return [xBar, H / 2 + s * (62 + i * 46)];
    if (loc === 0) return [xT, s > 0 ? H - FY - 14 - i * 16.5 : FY + 14 + i * 16.5];
    const p = s > 0 ? loc : 25 - loc, gap = n > 1 ? Math.min(54, 208 / (n - 1)) : 54;
    return [px(p), low(p) ? H - FY - R - 1 - i * gap : FY + R + 1 + i * gap];
  };
  function layout() {
    let cnt = '';
    for (const s of [1, -1]) {
      const by = {}; for (const c of ck) if (c.s === s) (by[c.loc] ||= []).push(c);
      for (const loc in by) by[loc].forEach((c, i) => {
        const [x, y] = spot(s, +loc, i, by[loc].length); c.x = x; c.y = y;
        c.el.style.transform = `translate(${x}px,${y}px)` + (+loc === 0 ? ' scale(.94,.27)' : ''); c.el.style.opacity = 1;
        if (i === by[loc].length - 1 && i > 4 && +loc > 0 && +loc < 25) cnt += `<text class="cnt" x="${x}" y="${y + 8}" fill="${(s > 0) !== sw ? '#4a2b12' : '#fff'}">${i + 1}</text>`;
      });
    }
    L('lCnt').innerHTML = cnt;
    const pp = n => n + (n === 1 ? ' pip' : ' pips'); $('my-pips').textContent = pp(BG.pips(b)); $('op-pips').textContent = pp(BG.oppPips(b));
  }
  function sync() { // move as few checkers as possible to match b
    for (const s of [1, -1]) {
      const v = own(s), need = {}; let on = 0; for (let i = 1; i <= 25; i++) { need[i] = Math.max(0, v[i]); on += need[i]; } need[0] = 15 - on;
      const spare = []; for (const c of ck) if (c.s === s) { if (need[c.loc] > 0) need[c.loc]--; else spare.push(c); }
      for (const k in need) while (need[k]-- > 0) spare.shift().loc = +k;
    }
    layout();
  }
  function step(s, from, to) { // one checker, own-view numbers; lifts it above the others while it travels
    const v = own(s), c = ck.filter(c => c.s === s && c.loc === from).pop();
    v[from]--; if (to > 0) { if (v[to] === -1) { v[to] = 1; v[0]--; const h = ck.find(c => c.s === -s && c.loc === 25 - to); h.loc = 25; } else v[to]++; }
    b = s > 0 ? v : BG.flip(v); if (c) { c.loc = to; ck.splice(ck.indexOf(c), 1); ck.push(c); L('lCk').append(c.el); } layout();
  }
  const PIP = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };
  const die = (x, y, n, s, dim, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})" opacity="${dim ? .38 : 1}"><rect x="-23" y="-20" width="46" height="46" rx="10" fill="#000" opacity=".3"/><rect x="-23" y="-23" width="46" height="46" rx="10" fill="${(s > 0) !== sw ? '#fffaf0' : '#a52a2f'}"/>${PIP[n].map(([a, c]) => `<circle cx="${a * 12}" cy="${c * 12}" r="4.6" fill="${(s > 0) !== sw ? '#2b1a10' : '#ffe9dd'}"/>`).join('')}</g>`;
  function dice(s, d, used = [], call = '') {
    if (!d) { L('lDice').innerHTML = ''; return; }
    const cx = s > 0 ? xR + 180 : xL + 180, dbl = d.length === 2 && d[0] === d[1], list = dbl ? [d[0], d[0], d[0], d[0]] : d, n = list.length, u = used.slice();
    let h = list.map((v, i) => { const k = u.indexOf(v); if (k >= 0) u.splice(k, 1); return die(cx + (i - (n - 1) / 2) * 56, H / 2, v, s, k >= 0, s > 0 ? 4 : -5); }).join('');
    if (call) h += `<text class="call" x="${s > 0 ? xL + 180 : xR + 180}" y="${H / 2 + 9}">${call}</text>`;
    L('lDice').innerHTML = h;
  }
  const mark = (src = [], dst = [], sel = null) => {
    let h = ''; for (const p of dst) h += p === 0 ? `<rect x="${xT - 31}" y="${H - FY - 262}" width="62" height="262" rx="5" fill="#19c3d2" opacity=".55"/>` : `<path d="${tri(p)}" fill="#19c3d2" opacity=".72"/>`;
    L('lMark').innerHTML = h; svg.querySelectorAll('.ring').forEach(e => e.remove());
    for (const p of src) { const c = ck.filter(c => c.s > 0 && c.loc === p).pop(); if (!c) continue; const r = document.createElementNS(NSVG, 'circle'); r.setAttribute('class', 'ring'); r.setAttribute('cx', c.x); r.setAttribute('cy', c.y); r.setAttribute('r', p === sel ? 30 : 28.5); r.setAttribute('fill', 'none'); r.setAttribute('stroke', p === sel ? '#19c3d2' : '#4fd3de'); r.setAttribute('stroke-width', p === sel ? 7 : 4); L('lCnt').append(r); }
    svg.querySelectorAll('.hot').forEach(e => { const p = +e.dataset.p, S = src.includes(p), D = dst.includes(p); e.classList.toggle('src', S); e.classList.toggle('dst', D); if (S || D) { e.setAttribute('tabindex', 0); e.setAttribute('role', 'button'); e.setAttribute('aria-label', (D ? 'Move to ' : 'Pick up from ') + (p === 25 ? 'the bar' : p === 0 ? 'off the board' : 'point ' + p)); } else { e.removeAttribute('tabindex'); e.removeAttribute('role'); e.removeAttribute('aria-label'); } });
  };
  const glow = pts => { L('lMark').innerHTML = pts.map(p => `<path d="${tri(p)}" fill="#19c3d2" opacity=".6"/>`).join(''); };
  // arrows for a finished move, drawn over the position it produced
  function arrowSvg(p, q, path, better, k = 1, pre = '') {
    const col = better ? '#19c3d2' : '#ffb51f', used = {}, land = {};
    return BG.notate(path).map(m => { let out = ''; for (let n0 = 0; n0 < m.n; n0++) {
      const i = used[m.from] = (used[m.from] || 0) + 1, n = p[m.from], [x1, y1] = spot(1, m.from, n - i, n);
      const tot = m.to ? q[m.to] : 15 - BG.mine(q), j = land[m.to] = (land[m.to] || 0) + 1, [x2, y2] = spot(1, m.to, Math.max(0, tot - j), tot);
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, bend = Math.min(60, len * .22), side = y1 > H / 2 ? -1 : 1;
      const d = `M${x1} ${y1}Q${mx - dy / len * bend * side * .3} ${my + (Math.abs(dx) > 40 ? side * bend : 0)} ${x2} ${y2}`;
      out += `<path d="${d}" fill="none" stroke="#1a0d06" stroke-width="${13 * k}" opacity=".35" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${8 * k}" stroke-linecap="round" marker-end="url(#${pre}${better ? 'aA' : 'aB'})"/>`;
    } return out; }).join('');
  }
  const arrows = (p, path, better) => { L('lArr').innerHTML = path ? arrowSvg(p, b, path, better) : ''; };
  const badgeSvg = (per, k = 1) => Object.entries(per || {}).map(([p, n]) => { const [x, y] = spot(1, +p, 0, 1), up = low(+p) ? -1 : 1, cx = x + 15, cy = y + up * (27 + 14 * (k - 1)); return `<g class="badge"><circle cx="${cx}" cy="${cy}" r="${19 * k}" fill="#c02f27" stroke="#fff" stroke-width="${2.5 * k}"/><text x="${cx}" y="${cy + 8 * k}"${k > 1 ? ` style="font-size:${22 * k}px"` : ''}>${n}</text></g>`; }).join('');
  const badges = per => { L('lBad').innerHTML = badgeSvg(per); };
  // a finished move as a picture of its own: the position it leaves, with arrows and shot counts
  function still(p, c, better, per, k, pre) {
    const q = c.b, on = new Set(BG.notate(c.path).flatMap(m => [m.from, m.to])); let ckS = '', cnt = '', num = '';
    for (const s of [1, -1]) {
      const v = s > 0 ? q : BG.flip(q), ref = `href="#${pre}ck${s > 0 ? 'M' : 'O'}"`; let tot = 0;
      for (let i = 1; i <= 25; i++) for (let j = 0; j < v[i]; j++) { const [x, y] = spot(s, i, j, v[i]); tot++; ckS += `<use ${ref} x="${x}" y="${y}"/>`; if (j === v[i] - 1 && j > 4 && i < 25) cnt += `<text class="cnt" x="${x}" y="${y + 8}" fill="${s > 0 ? '#4a2b12' : '#fff'}">${j + 1}</text>`; }
      for (let j = 0; j < 15 - tot; j++) { const [x, y] = spot(s, 0, j, 1); ckS += `<use ${ref} transform="translate(${x} ${y}) scale(.94 .27)"/>`; }
    }
    for (let i = 1; i <= 24; i++) num += `<text class="num${on.has(i) ? ' on' : ''}" x="${px(i)}" y="${low(i) ? H - 9 : 28}">${i}</text>`;
    const art = stat.replace(/id="(\w+)"/g, `id="${pre}$1"`).replace(/url\(#(\w+)\)/g, `url(#${pre}$1)`);
    return `<svg class="bd" viewBox="0 0 ${W} ${H}" role="img" aria-label="${better ? 'Better move' : 'Your move'}: ${BG.label(c.path)}">${art}${num}${ckS}${cnt}${arrowSvg(p, q, c.path, better, k, pre)}${badgeSvg(per, k)}</svg>`;
  }
  const at = (x, y) => { const m = svg.getScreenCTM(); const q = new DOMPoint(x, y).matrixTransform(m.inverse()); return q; };
  const pointAt = q => { if (q.x > xR + 360 + 4) return q.y > H / 2 ? 0 : -1; if (Math.abs(q.x - xBar) < 27) return 25; const right = q.x > xBar, c = Math.max(0, Math.min(5, Math.floor((q.x - (right ? xR : xL)) / CW))); return q.y > H / 2 ? (right ? 6 - c : 12 - c) : (right ? 19 + c : 13 + c); };
  return {
    svg, get b() { return b; },
    face(red) { if (red === sw) return; this.clear(); b = BG.flip(b); for (const c of ck) c.s = -c.s; sw = red; layout(); }, // every checker keeps its colour and slides across
    set(nb) { b = Int8Array.from(nb); sync(); this.clear(); }, clear() { mark(); arrows(); badges(); $('table').classList.remove('cmp', 'lobby'); }, still, step, dice, mark, glow, arrows, badges, at, pointAt,
    top: p => ck.filter(c => c.s > 0 && c.loc === p).pop(), layout
  };
})();

/* ---------- making a move ---------- */
const Turn = {
  on: false,
  maxUse(b, dice) { // most dice that can still be played
    if (!dice.length) return 0; let m = 0; const seen = new Set();
    dice.forEach((d, i) => { if (seen.has(d)) return; seen.add(d); const rest = dice.filter((_, k) => k !== i);
      for (let f = 25; f > 0; f--) if (m < dice.length && BG.canMove(b, f, d)) { const q = b.slice(); BG.doMove(q, f, d); m = Math.max(m, 1 + this.maxUse(q, rest)); } });
    return m;
  },
  legal(b, dice) {
    const out = [], M = this.maxUse(b, dice); if (!M) return out; const seen = new Set();
    dice.forEach((d, i) => { if (seen.has(d)) return; seen.add(d); const rest = dice.filter((_, k) => k !== i);
      for (let f = 25; f > 0; f--) if (BG.canMove(b, f, d)) { const q = b.slice(), m = BG.doMove(q, f, d); if (1 + this.maxUse(q, rest) === M) out.push({ ...m, q, rest }); } });
    if (M === 1 && dice.length === 2 && dice[0] !== dice[1]) { const hi = Math.max(...out.map(m => m.d)); return out.filter(m => m.d === hi); }
    return out;
  },
  start(p, d, done, path = []) {
    this.on = true; this.p = Int8Array.from(p); this.d = d; this.done = done; this.sel = null; this.path = []; this.hist = [];
    this.b = this.p.slice(); this.left = d[0] === d[1] ? [d[0], d[0], d[0], d[0]] : d.slice();
    for (const m of path) { this.hist.push([this.b.slice(), this.left.slice()]); BG.doMove(this.b, m.from, m.d); this.left.splice(this.left.indexOf(m.d), 1); this.path.push(m); }
    Board.set(this.b); this.draw();
  },
  stop() { this.on = false; this.sel = null; Board.clear(); acts(); },
  draw() {
    this.moves = this.legal(this.b, this.left); this.finished = !this.moves.length;
    const used = this.path.map(m => m.d); Board.dice(1, this.d, used, CALLS[Math.max(...this.d) + '-' + Math.min(...this.d)] || '');
    if (this.sel != null && !this.moves.some(m => m.from === this.sel)) this.sel = null;
    this.dst = this.sel == null ? new Map() : this.dests(this.sel);
    Board.mark([...new Set(this.moves.map(m => m.from))], [...this.dst.keys()], this.sel);
    acts([['Undo', () => this.undo(), !this.path.length, 1], ['Done', () => this.finish(), !this.finished]]);
  },
  dests(from) { // where this checker can get to, using one die or several
    const map = new Map(), go = (b, left, at, path) => { for (const m of this.legal(b, left)) if (m.from === at) { const np = path.concat({ from: m.from, to: m.to, d: m.d, hit: m.hit }), old = map.get(m.to); if (!old || np.length < old.length || (np.length === old.length && np.some(x => x.hit) && !old.some(x => x.hit))) map.set(m.to, np); if (m.to > 0) go(m.q, m.rest, m.to, np); } };
    go(this.b, this.left, from, []); return map;
  },
  play(to) {
    const path = this.dst.get(to); if (!path) return;
    for (const m of path) { this.hist.push([this.b.slice(), this.left.slice()]); BG.doMove(this.b, m.from, m.d); this.left.splice(this.left.indexOf(m.d), 1); this.path.push(m); Board.step(1, m.from, m.to); }
    this.sel = null; this.draw(); if (this.onstep) this.onstep();
  },
  undo() { const h = this.hist.pop(); if (!h) return; this.path.pop(); [this.b, this.left] = h; this.sel = null; Board.set(this.b); this.draw(); if (this.onstep) this.onstep(); },
  finish() { if (!this.on || !this.finished) return; const { b, path, done } = this; this.stop(); done(b, path); }
};
{ // tap, drag and keyboard
  let drag = null; const svg = Board.svg;
  svg.addEventListener('pointerdown', e => {
    if (!Turn.on || e.button) return; const p = Board.pointAt(Board.at(e.clientX, e.clientY));
    if (Turn.sel != null && Turn.dst.has(p)) { Turn.play(p); return; }
    if (!Turn.moves.some(m => m.from === p)) { if (Turn.sel != null) { Turn.sel = null; Turn.draw(); } return; }
    const was = Turn.sel === p; Turn.sel = p; Turn.draw(); drag = { p, was, x: e.clientX, y: e.clientY, c: Board.top(p), on: false }; try { svg.setPointerCapture(e.pointerId); } catch (_) {}
  });
  svg.addEventListener('pointermove', e => {
    if (!drag) return; if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
    if (!drag.on) { drag.on = true; drag.c.el.classList.add('drag'); drag.c.el.parentNode.append(drag.c.el); svg.querySelectorAll('.ring').forEach(r => r.remove()); }
    const q = Board.at(e.clientX, e.clientY); drag.c.el.style.transform = `translate(${q.x}px,${q.y}px) scale(1.08)`;
  });
  const end = e => {
    if (!drag) return; const d = drag; drag = null; d.c.el.classList.remove('drag');
    if (d.on) { const to = e.type === 'pointerup' ? Board.pointAt(Board.at(e.clientX, e.clientY)) : -1; if (Turn.dst.has(to)) Turn.play(to); else { Turn.sel = null; Board.layout(); Turn.draw(); } }
    else if (d.was) { Turn.sel = null; Turn.draw(); }
  };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  svg.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const p = +e.target.dataset.p; if (!Turn.on || Number.isNaN(p)) return; e.preventDefault(); if (Turn.sel != null && Turn.dst.has(p)) Turn.play(p); else if (Turn.moves.some(m => m.from === p)) { Turn.sel = p; Turn.draw(); } });
}
function acts(list = []) {
  $('acts').innerHTML = list.map((a, i) => `<button class="b${a[3] ? ' alt' : ''}" id="act-${i}"${a[2] ? ' disabled' : ''}>${a[0]}</button>`).join('');
  list.forEach((a, i) => { $('act-' + i).onclick = a[1]; });
}

/* ---------- thinking without freezing the page ---------- */
async function think(gen, tok = {}) { for (;;) { const t = performance.now(); while (performance.now() - t < 12) { const r = gen.next(); if (r.done) return r.value; } await wait(0); if (tok.dead) return null; } }
let ana = null;
function prepare(p, d) { if (ana) ana.tok.dead = true; const tok = {}; ana = { k: BG.key(p) + d, tok, list: think(BG.analyse(Int8Array.from(p), d[0], d[1]), tok) }; return ana.list; }
async function judge(p, d, b, given) {
  const k = BG.key(p) + d; let list = given || (ana && ana.k === k ? await ana.list : null); if (!list) list = await prepare(p, d);
  const me = list.find(c => BG.key(c.b) === BG.key(b)) || { b, path: [], e: -9, ply: 0 };
  if (!me.o) { me.o = BG.inv(BG.ply1(BG.flip(me.b))); me.e = BG.eq(me.o); me.ply = Math.max(me.ply, 1); }
  let best = list[0]; if (best !== me && best.e - me.e < .25 && best.ply === 2) await think(BG.deepen(me));
  if (me.e >= best.e) best = me;
  const second = list.find(c => c !== best && BG.key(c.b) !== BG.key(best.b));
  return { p: Int8Array.from(p), d, me, best, second, loss: Math.max(0, best.e - me.e), grade: COACH.grade(best.e - me.e), only: list.length === 1 };
}

/* ---------- coach panel pieces ---------- */
const panel = $('panel');
const HEAD = { best: 'Best move', fine: 'Good move', slip: 'Small slip', mistake: 'Mistake', blunder: 'Big mistake' };
const cls = g => g === 'best' || g === 'fine' ? 'good' : g === 'slip' ? 'slip' : 'bad';
const why = R => `<ul class="why">${R.map(r => `<li>${esc(r.t)}</li>`).join('')}</ul>`;
let redrawPair = null;
function showPair(j) { // the two moves next to each other
  const el = $('pair'), M = [j.me, j.best].map(c => ({ c, s: BG.isRace(c.b) ? null : BG.shots(c.b) })); let big = -1;
  const draw = () => {
    const small = innerWidth < 860; el.classList.toggle('sm', small); if (!small) big = -1;
    el.innerHTML = M.map(({ c, s }, i) => `<figure class="${big === i ? 'big' : ''}"><figcaption><b class="${i ? 'g' : ''}">${i ? 'Better move' : 'Your move'}</b><span>${BG.label(c.path)}</span></figcaption><button id="pair-${i}" aria-label="${big === i ? 'Back to both boards' : 'Make this board bigger'}">${Board.still(j.p, c, !!i, s && s.per, small && big !== i ? 1.8 : 1.1, 'p' + i)}</button><p>${!s ? 'A pure race: nobody can be hit' : s.total ? `<i></i>${s.total} of 36 rolls can hit you` : 'Nothing important can be hit'}</p></figure>`).join('') + '<p class="tip">Tap a board to make it bigger.</p>';
    M.forEach((_, i) => { $('pair-' + i).onclick = () => { if (!small) return; big = big === i ? -1 : i; draw(); }; });
  };
  draw(); redrawPair = draw; $('table').classList.add('cmp'); if (innerWidth <= 940) scrollTo(0, 0);
}
let sample = null; (async () => { try { sample = window.claude && window.claude.use ? await window.claude.use('sample') : null; document.querySelectorAll('.ask').forEach(e => { e.hidden = !sample; }); } catch (e) {} })();
const askBox = () => `<div class="ask"${sample ? '' : ' hidden'}><h3>Still not clear?</h3><form id="ask-form"><input id="ask-in" aria-label="Your question about this move" placeholder="Ask Claude about this move" maxlength="300" autocomplete="off"><button class="b alt" id="ask-go">Ask</button></form><p class="ans" id="ask-out" hidden></p></div>`;
function describe(j) {
  const side = b => { const m = [], o = []; for (let i = 24; i >= 1; i--) { if (b[i] > 0) m.push(`${i}:${b[i]}`); if (b[i] < 0) o.push(`${i}:${-b[i]}`); } return `Student: ${m.join(' ')}${b[25] ? ' bar:' + b[25] : ''} off:${15 - BG.mine(b)}. Computer: ${o.join(' ')}${b[0] ? ' bar:' + -b[0] : ''} off:${15 - BG.theirs(b)}`; };
  const mv = c => c && c.o ? `${BG.label(c.path)} (student wins ${COACH.pct(c.o[0])}, wins a mars ${COACH.pct(c.o[1])}, loses a mars ${COACH.pct(c.o[2])}, ${BG.shots(c.b).total} of 36 rolls hit a blot)` : '';
  return `Position before the move, all points in the student's numbering (student moves from 24 down to 1 and bears off; computer moves from 1 up to 24). ${side(j.p)}\nRoll: ${j.d.join('-')}\nStudent played: ${mv(j.me)}\nEngine's best: ${mv(j.best)}\n${j.second ? 'Also considered: ' + mv(j.second) : ''}\nReasons already shown: ${(j.R || []).map(r => r.t).join(' ')}`;
}
function wireAsk(j) {
  const f = $('ask-form'); if (!f) return; let ctl = null;
  f.onsubmit = async e => {
    e.preventDefault(); const q = $('ask-in').value.trim(), out = $('ask-out'); if (!q || !sample) return; if (ctl) ctl.abort(); ctl = new AbortController(); out.hidden = false; out.textContent = 'Thinking…'; $('ask-go').disabled = true;
    try {
      const r = await sample(`You are a friendly backgammon (shesh besh) coach for an improving beginner. Answer the question about this one move in at most 90 words, in plain language, no markdown. Use the engine numbers below as the truth; do not invent other numbers. There is no doubling cube. A gammon is called "mars".\n\n${describe(j)}\n\nStudent's question: ${q}`, { signal: ctl.signal, onText: ({ text }) => { out.textContent = text; } });
      out.textContent = r.text;
    } catch (x) { if (x && x.code === 'cancelled') return; out.textContent = x && x.code === 'rate_limited' ? 'Too many questions at once. Try again in a minute.' : x && x.code === 'not_granted' ? 'Asking Claude is switched off for this page.' : 'That didn\'t go through. Try again.'; }
    if ($('ask-go')) $('ask-go').disabled = false;
  };
}
const btns = list => `<div class="row">${list.map((a, i) => `<button class="b${a[2] ? ' alt' : ''}" id="pb-${i}">${a[0]}</button>`).join('')}</div>`;
const wireBtns = list => list.forEach((a, i) => { $('pb-' + i).onclick = a[1]; });

/* ---------- the game ---------- */
let view = 'lesson', run = 0, G = null;
const LV = ['Easy', 'Medium', 'Hard'];
const rnd = () => { const u = new Uint8Array(1); do crypto.getRandomValues(u); while (u[0] >= 252); return 1 + u[0] % 6; };
const alive = r => r === run && view === 'game';
const opText = path => BG.notate(path).map(m => (m.from === 25 ? 'bar' : 25 - m.from) + '→' + (m.to === 0 ? 'off' : 25 - m.to) + (m.hit ? ' hit' : '') + (m.n > 1 ? ' ×' + m.n : '')).join(', ');
function keep() { P.cur = G && !G.over ? { t: Date.now(), g: { b: Array.from(G.b), turn: G.turn, dice: G.dice, lvl: G.lvl, log: G.log, id: G.id, n: G.n, lost: G.lost } } : { t: Date.now() }; Store.save(); }
function gamePanel(html = '', extra = []) {
  panel.innerHTML = `${html}${extra.length ? btns(extra) : ''}<div class="links"><button class="link" id="menu">Other games</button></div>`; wireBtns(extra); $('menu').onclick = () => { stopAll(); startScreen(); };
}
const setting = o => { P.set = { ...P.set, ...o, t: Date.now() }; Store.save(); };
const seg = (id, list, on) => `<div class="seg mini" id="${id}">${list.map((l, i) => `<button id="${id}-${i}" aria-pressed="${on === i}">${l}</button>`).join('')}</div>`;
const wireSeg = (id, n, f) => { for (let i = 0; i < n; i++) $(id + '-' + i).onclick = () => { for (let k = 0; k < n; k++) $(id + '-' + k).setAttribute('aria-pressed', k === i); f(i); }; };
const nameBox = (id, label, v = '') => `<label class="set" for="${id}">${label}<input class="fld" id="${id}" maxlength="16" autocomplete="off" value="${esc(v)}"></label>`;
/* the win chance at the top: always from the left player's side, and always assuming good play from here on */
let wpTok = 0;
function chance(b, turn, dice) {
  if (!BG.mine(b)) return 1; if (!BG.theirs(b)) return 0;
  const v = turn > 0 ? b : BG.flip(b); let p;
  if (dice) { let be = -9; for (const [, q] of BG.boards(v, dice[0], dice[1]).map(q => [BG.after0(q), q]).sort((x, y) => y[0] - x[0]).slice(0, 5)) { const o = BG.inv(BG.ply1(BG.flip(q))), e = BG.eq(o); if (e > be) { be = e; p = o[0]; } } } else p = BG.ply1(v)[0];
  return turn > 0 ? p : 1 - p;
}
function winBar(b, turn, dice, names = ['You', 'Computer'], known) {
  const t = ++wpTok; b = Int8Array.from(b); $('wp-a').textContent = names[0]; $('wp-b').textContent = names[1]; $('wp').hidden = false; document.querySelector('main').classList.add('bar');
  setTimeout(() => { if (t !== wpTok) return; const p = known ?? chance(b, turn, dice), done = !BG.mine(b) || !BG.theirs(b), n = done ? Math.round(p) * 100 : Math.max(1, Math.min(99, Math.round(p * 100)));
    $('wp-l').textContent = n + '%'; $('wp-r').textContent = 100 - n + '%'; $('wp-i').style.width = n + '%'; $('wp').setAttribute('aria-label', `Chance to win: ${names[0]} ${n}%, ${names[1]} ${100 - n}%`); }, 0);
}
function noBar() { wpTok++; $('wp').hidden = true; document.querySelector('main').classList.remove('bar'); }
const lobby = () => { noBar(); $('table').classList.add('lobby'); }; // menus: phones hide the board so the form is on top
const toTop = () => { if (innerWidth <= 940) scrollTo(0, 0); };
function startScreen(msg = '') {
  G = null; Board.face(false); strips(); Board.set(BG.start()); Board.dice(); acts(); lobby(); toTop();
  const tot = score(), m = P.set.mode || 0, net = jget(NK), duo = jget(DK), open = [];
  if (P.cur.g) open.push(['Against the computer', () => { setting({ mode: 0 }); resume(P.cur.g); }]);
  if (net && net.S && ONLINE) open.push([net.S.ids.g ? `Online with ${net.S.names[net.role === 'h' ? 'g' : 'h']}` : `Online, code ${NET.show(net.code)}`, () => { setting({ mode: 1 }); netResume(); }]);
  if (duo) open.push([`${duo.names[0]} and ${duo.names[1]}, same phone`, () => { setting({ mode: 2 }); duoResume(); }]);
  panel.innerHTML = `${msg}<h2>Who are you playing?</h2>${seg('mode', ['Computer', 'Friend online', 'Same phone'], m)}<div id="how" class="how"></div>${open.length ? `<h3>Carry on</h3><div class="errs">${open.map((o, i) => `<button id="open-${i}"><span>${esc(o[0])}</span><em class="go">Continue</em></button>`).join('')}</div>` : ''}`;
  open.forEach((o, i) => { $('open-' + i).onclick = o[1]; });
  wireSeg('mode', 3, i => { setting({ mode: i }); how(i); });
  const how = i => {
    const box = $('how');
    if (i === 0) {
      box.innerHTML = `<p>I check every move you make. If there was a clearly better one, I stop the game and show you.</p><label class="set">Computer's level${seg('lvl', LV, P.set.lvl)}</label><label class="set">Stop me for${seg('stop', ['Every weak move', 'Mistakes only'], P.set.stop)}</label><button class="b" id="new-0">Start game</button><p class="sub">${tot.n ? `Score so far: you ${tot.me}, computer ${tot.op}. ` : ''}A mars (winning before the loser takes one checker off) counts double.</p>`;
      wireSeg('lvl', 3, v => setting({ lvl: v })); wireSeg('stop', 2, v => setting({ stop: v })); $('new-0').onclick = newGame;
    } else if (i === 1) {
      if (!ONLINE) { box.innerHTML = `<p>Online games work in the website version of this game, not here in Claude.</p><p><a href="https://eedoakuka.github.io/shesh-besh/" target="_blank" rel="noopener">Open eedoakuka.github.io/shesh-besh</a></p>`; return; }
      box.innerHTML = `<p>Start a game and send your friend the link. You each play on your own phone.</p>${nameBox('nm', 'Your name', P.set.name)}<button class="b" id="new-1">Start a game</button><form id="jf" class="join"><label class="set" for="cd">Got a code from a friend?</label><div class="pairrow"><input class="fld" id="cd" placeholder="ABCD-2345" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="b alt">Join</button></div><p class="sub bad" id="cd-err" hidden></p></form>`;
      $('new-1').onclick = () => { netCreate($('nm').value); };
      $('jf').onsubmit = e => { e.preventDefault(); const c = NET.tidy($('cd').value); if (!c) { $('cd-err').hidden = false; $('cd-err').textContent = 'A code has 8 letters and numbers, like ABCD-2345.'; return; } if ($('nm').value.trim()) netJoin(c, $('nm').value); else joinScreen(c); };
    } else {
      box.innerHTML = `<p>Take turns on one phone. The board turns around for whoever is playing.</p><div class="pairrow">${nameBox('n0', 'White', P.set.name)}${nameBox('n1', 'Red', P.set.name2)}</div><button class="b" id="new-2">Start game</button>`;
      $('new-2').onclick = () => { const a = $('n0').value.trim() || 'White', b = $('n1').value.trim() || 'Red'; setting({ name: $('n0').value.trim() || P.set.name || '', name2: $('n1').value.trim() }); duoNew([a, b], [0, 0]); };
    }
  };
  how(m);
}
const score = () => { let me = 0, op = 0, n = 0; for (const g of Object.values(P.games)) { if (g.vs) continue; n++; if (g.won) me += g.mars ? 2 : 1; else op += g.mars ? 2 : 1; } return { me, op, n }; };
async function newGame() {
  const r = ++run; G = { b: BG.start(), turn: 1, dice: null, lvl: P.set.lvl, log: [], id: 'g' + Date.now(), n: 0, lost: 0 };
  Board.set(G.b); acts(); toTop(); let a, b; do { a = rnd(); b = rnd(); } while (a === b);
  gamePanel(`<h2>Who starts?</h2><p>You rolled <b>${a}</b>, the computer rolled <b>${b}</b>. ${a > b ? 'You start' : 'The computer starts'} with both dice, ${Math.max(a, b)}-${Math.min(a, b)}.</p>`);
  Board.dice(1, [a, b]); G.turn = a > b ? 1 : -1; G.dice = [a, b]; keep(); winBar(G.b, G.turn, G.dice); await wait(1500); if (!alive(r)) return;
  G.turn > 0 ? myMove() : opMove();
}
function resume(g) { ++run; Board.face(false); strips(); G = { ...g, b: Int8Array.from(g.b) }; Board.set(G.b); Board.dice(); if (G.turn < 0) opMove(); else if (G.dice) myMove(); else myRoll(); }
function myRoll(note = '') {
  const r = run; G.turn = 1; G.dice = null; keep(); winBar(G.b, 1, null);
  gamePanel(`${note}<h2>Your turn</h2><p class="sub">Roll the dice under the board, or press space.</p>`);
  acts([['Roll', async () => {
    acts(); for (let i = 0; i < (calm ? 1 : 6); i++) { Board.dice(1, [rnd(), rnd()].map((x, k) => k ? x : (x % 6) + 1)); await wait(60); if (!alive(r)) return; }
    G.dice = [rnd(), rnd()]; keep(); myMove();
  }]]);
}
async function myMove() {
  const r = run, d = G.dice, p = G.b; winBar(p, 1, d);
  if (!Turn.legal(p, d[0] === d[1] ? [d[0], d[0], d[0], d[0]] : d).length) {
    Board.dice(1, d, [], ''); gamePanel(`<h2>No legal move</h2><p>You rolled ${d.join('-')} and nothing can move. The turn passes.</p>`); await wait(1700); if (!alive(r)) return; G.turn = -1; G.dice = null; keep(); opMove(); return;
  }
  movePanel(); Turn.onstep = null; Turn.start(p, d, afterMove); prepare(p, d);
}
function movePanel() {
  const d = G.dice; gamePanel(`<h2>You rolled ${d.join('-')}</h2><p class="sub">Tap a checker, then tap where it goes. You can also drag it.</p><p id="hint" hidden></p>`, [['Give me a hint', hint, 1]]);
}
async function hint() {
  const r = run, d = G.dice, p = G.b, b = $('pb-0'); b.disabled = true; const list = await prepare(p, d); if (!alive(r) || !list || !$('hint')) return;
  const best = list[0], alt = list[1]; const R = alt ? COACH.reasons(p, best, alt, 'the next best move') : [{ th: 'other' }];
  $('hint').hidden = false; $('hint').textContent = alt ? COACH.NUDGE[R[0].th] : 'There is only one legal move.'; G.hint = true;
  b.disabled = false; b.textContent = 'Show me the move'; b.onclick = () => { $('hint').innerHTML = `<b>${BG.label(best.path)}</b>. ${esc(R[0].t || '')}`; b.hidden = true; if (Turn.on) { Turn.sel = null; while (Turn.path.length) Turn.undo(); Board.glow([...new Set(BG.notate(best.path).map(m => m.to).filter(x => x > 0))]); } };
}
async function afterMove(b, path) {
  const r = run, p = G.b, d = G.dice; gamePanel(`<h2>Checking your move…</h2><p class="sub">${BG.label(path)}</p>`);
  const j = await judge(p, d, b); if (!alive(r)) return; j.me.path = path; j.day = dayKey();
  const pass = j.loss < (P.set.stop ? .08 : .05);
  if (!G.retry && !j.only) { G.n++; G.lost += j.loss; }
  j.R = j.loss > 0 ? COACH.reasons(p, j.best, j.me, 'your move') : [];
  if (pass) {
    G.retry = null;
    let note = '';
    if (!j.only) {
      const R = j.grade === 'best' && j.second && j.best.e - j.second.e > .03 ? COACH.reasons(p, j.best, j.second, 'the next best move')[0].t : '';
      note = `<div class="verdict ${cls(j.grade)}"><b>${HEAD[j.grade]}</b>${R ? esc(R) : j.loss < .02 ? BG.label(path) : `${BG.label(j.best.path)} was a touch better.`}</div>`;
    }
    commit(b, note); return;
  }
  const first = !G.retry; if (first) { const m = { p: Array.from(p), d, mv: BG.label(path), best: BG.label(j.best.path), loss: +j.loss.toFixed(3), th: j.R[0].th, t: Date.now(), day: j.day, g: G.id }; G.log.push(m); P.miss['m' + m.t] = m; keep(); }
  stopPanel(j, b);
}
function stopPanel(j, b) {
  const list = [['Take it back', () => { G.retry = true; winBar(G.b, 1, G.dice); movePanel(); Turn.start(G.b, G.dice, afterMove); }], ['Keep my move', () => { G.retry = null; commit(b); }, 1]];
  Board.dice(1, j.d); winBar(b, -1, null, undefined, j.me.o[0]);
  panel.innerHTML = `<div class="verdict ${cls(j.grade)}"><b>${HEAD[j.grade]}</b>You rolled ${j.d.join('-')}. ${COACH.chances(j.best, j.me)}</div><div class="whys"><h3>Why it's better</h3>${why(j.R)}</div>${btns(list)}${askBox()}`;
  wireBtns(list); showPair(j); wireAsk(j);
}
function commit(b, note = '') { G.b = Int8Array.from(b); G.retry = null; Board.set(b); Board.dice(); G.turn = -1; G.dice = null; keep(); if (!BG.mine(G.b)) { over(true); return; } opMove(note); }
async function opMove(note = '') {
  const r = run; gamePanel(`${note}<h2>Computer's turn</h2>`); winBar(G.b, -1, G.dice); await wait(note ? 900 : 500); if (!alive(r)) return;
  const d = G.dice || [rnd(), rnd()]; G.dice = d; keep();
  if (!calm) for (let i = 0; i < 6; i++) { Board.dice(-1, [rnd(), rnd()]); await wait(60); if (!alive(r)) return; }
  Board.dice(-1, d, [], CALLS[Math.max(...d) + '-' + Math.min(...d)] || ''); winBar(G.b, -1, d); await wait(650); if (!alive(r)) return;
  const m = BG.pick(BG.flip(G.b), d[0], d[1], G.lvl), used = [];
  for (const s of m.path) { Board.step(-1, s.from, s.to); used.push(s.d); Board.dice(-1, d, used); await wait(calm ? 150 : 430); if (!alive(r)) return; }
  G.b = BG.flip(m.b); Board.set(G.b); G.dice = null; if (!BG.theirs(G.b)) { over(false); return; }
  myRoll(`${note}<p class="sub">Computer rolled ${d.join('-')}: ${m.path.length ? opText(m.path) : 'no legal move'}.</p>`);
}
function over(won) {
  ++run; const mars = won ? BG.theirs(G.b) === 15 : BG.mine(G.b) === 15; Board.dice(); acts(); G.over = true; winBar(G.b, 1, null);
  P.games[G.id] = { t: Date.now(), won, mars, lvl: G.lvl, n: G.n, lost: +G.lost.toFixed(3), e: G.log.length }; const g = G; keep(); const s = score();
  const list = [['Play again', newGame], ['Other games', () => startScreen(), 1]];
  const bad = g.log.slice().sort((a, b) => b.loss - a.loss).slice(0, 6);
  panel.innerHTML = `<h2>${won ? (mars ? 'You win with a mars!' : 'You win!') : (mars ? 'The computer wins with a mars' : 'The computer wins')}</h2><p>You made ${g.n} choices, and ${g.log.length === 0 ? 'none of them was a real mistake. Well played.' : g.log.length === 1 ? '1 could have been better.' : g.log.length + ' could have been better.'} Score: you ${s.me}, computer ${s.op}.</p>
  ${bad.length ? `<h3>Worth another look</h3><div class="errs">${bad.map((m, i) => `<button id="er-${i}"><span>${m.d.join('-')}: ${esc(m.mv)}</span><em>${COACH.THEMES[m.th]}</em></button>`).join('')}</div><p class="sub">These come back as practice in your next lessons.</p>` : ''}${btns(list)}`;
  wireBtns(list); bad.forEach((m, i) => { $('er-' + i).onclick = () => replay(m, () => { over2(html); }); }); const html = [panel.innerHTML, list, bad]; showPanel();
}
function over2([html, list, bad]) { Board.clear(); panel.innerHTML = html; wireBtns(list); bad.forEach((m, i) => { $('er-' + i).onclick = () => replay(m, () => over2([html, list, bad])); }); Board.dice(); }
async function replay(m, back) { // look at an old mistake again
  panel.innerHTML = '<h2>Looking at it again…</h2>'; const list = await prepare(m.p, m.d); if (!list) return; const me = list.find(c => BG.label(c.path) === m.mv) || null;
  const b = me ? me.b : replayBoard(m); const j = await judge(m.p, m.d, b); if (!me) j.me.path = m.path || j.me.path; j.R = COACH.reasons(j.p, j.best, j.me, 'your move'); const l = [['Back', back]];
  panel.innerHTML = `<div class="verdict ${cls(j.grade)}"><b>You rolled ${m.d.join('-')}</b>${COACH.chances(j.best, j.me)}</div><div class="whys"><h3>Why it's better</h3>${why(j.R)}</div>${btns(l)}${askBox()}`; wireBtns(l); showPair(j); wireAsk(j);
}
function replayBoard(m) { // rebuild the position from the written move
  const b = Int8Array.from(m.p); for (const part of m.mv.split(', ')) { const x = part.match(/^(bar|\d+)→(off|\d+)( hit)?(?: ×(\d))?$/); if (!x) continue; for (let i = 0; i < (+x[4] || 1); i++) { const f = x[1] === 'bar' ? 25 : +x[1], t = x[2] === 'off' ? 0 : +x[2]; b[f]--; if (t) { if (b[t] === -1) { b[t] = 1; b[0]--; } else b[t]++; } } } return b;
}
function showPanel() { if (innerWidth <= 940) { const r = panel.getBoundingClientRect(); if (r.top > innerHeight * .72) $('board').scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }); } }

/* ---------- two players ---------- */
const ONLINE = typeof NET !== 'undefined' && !!(window.crypto && crypto.subtle && window.WebSocket), NK = 'shesh-besh-net', DK = 'shesh-besh-duo';
function jget(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
function jput(k, v) { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch (e) {} }
function strips(me = 'You', op = 'Computer', red = false, st = '') {
  $('my-name').textContent = me; $('op-name').textContent = op; $('op-st').textContent = st; $('my-dot').style.background = red ? '#a52a2f' : '#fbf3df'; $('op-dot').style.background = red ? '#fbf3df' : '#a52a2f';
}
function stopAll() { ++run; Turn.on = false; if (ana) ana.tok.dead = true; ana = null; netClose(); noBar(); Board.clear(); acts(); document.title = TITLE; }
const TITLE = document.title;
const opening = () => { let a, b; do { a = rnd(); b = rnd(); } while (a === b); return [a, b]; };
const dub = d => d[0] === d[1] ? [d[0], d[0], d[0], d[0]] : d;
const callOf = d => CALLS[Math.max(...d) + '-' + Math.min(...d)] || '';
async function shake(s, r) { if (!calm) for (let i = 0; i < 6; i++) { Board.dice(s, [rnd(), rnd()]); await wait(60); if (!alive(r)) return false; } return true; }
// the coach stays quiet during a game between people and checks the moves in the background
let revQ = Promise.resolve();
function review(p, d, b, path, done) {
  p = Int8Array.from(p); b = Int8Array.from(b); d = d.slice();
  revQ = revQ.then(async () => {
    const list = await think(BG.analyse(p, d[0], d[1])); if (!list || list.length < 2) return; const j = await judge(p, d, b, list); j.me.path = path;
    done(j.loss < .05 ? null : { p: Array.from(p), d, mv: BG.label(path), best: BG.label(j.best.path), loss: +j.loss.toFixed(3), th: COACH.reasons(p, j.best, j.me, 'your move')[0].th, t: Date.now(), day: dayKey() }, j.loss);
  }).catch(() => {});
}
const errList = (list, id) => `<div class="errs">${list.map((m, i) => `<button id="${id}-${i}"><span>${m.d.join('-')}: ${esc(m.mv)}</span><em>${COACH.THEMES[m.th]}</em></button>`).join('')}</div>`;
const worst = log => log.slice().sort((a, b) => b.loss - a.loss).slice(0, 5);

/* same phone */
let D = null;
const duoBar = () => winBar(D.who ? BG.flip(D.b) : D.b, D.who ? -1 : 1, D.dice, D.names);
const duoSave = () => jput(DK, D && { ...D, b: Array.from(D.b) });
function duoNew(names, score) { stopAll(); const f = opening(); D = { b: BG.start(), who: f[0] > f[1] ? 0 : 1, dice: f, first: f, names, score, log: [], over: null, last: null, id: Date.now() }; duoSave(); duoShow(); toTop(); }
function duoResume() { stopAll(); D = jget(DK); if (!D) { startScreen(); return; } D.b = Int8Array.from(D.b); duoShow(); }
async function duoShow() {
  const r = ++run, me = D.names[D.who], op = D.names[1 - D.who]; acts();
  if (D.over) { duoOver(); return; }
  Board.face(D.who === 1); Board.set(D.b); Board.dice(); strips(me, op, D.who === 1); duoBar();
  const note = D.last ? `<p class="sub">${esc(op)} rolled ${D.last.d.join('-')}: ${D.last.path.length ? opText(D.last.path) : 'no legal move'}.</p>` : '';
  if (D.first) {
    Board.dice(1, D.dice); gamePanel(`<h2>${esc(me)} starts</h2><p>${esc(D.names[0])} rolled <b>${D.first[0]}</b>, ${esc(D.names[1])} rolled <b>${D.first[1]}</b>. The higher number starts and plays both dice.</p>`);
    await wait(2200); if (!alive(r)) return; D.first = null; duoSave();
  }
  if (!D.dice) {
    gamePanel(`${note}<h2>${esc(me)}'s turn</h2><p class="sub">You play ${D.who ? 'red' : 'white'}. Roll the dice under the board.</p>`);
    acts([['Roll', async () => { acts(); if (!await shake(1, r)) return; D.dice = [rnd(), rnd()]; duoSave(); duoMove(r); }]]); return;
  }
  duoMove(r);
}
async function duoMove(r) {
  const p = D.b, d = D.dice, w = D.who; duoBar();
  if (!Turn.legal(p, dub(d)).length) { Board.dice(1, d); gamePanel(`<h2>No legal move</h2><p>${esc(D.names[w])} rolled ${d.join('-')} and nothing can move.</p>`); await wait(1900); if (!alive(r)) return; duoDone(p, []); return; }
  gamePanel(`<h2>${esc(D.names[w])} rolled ${d.join('-')}</h2><p class="sub">Tap a checker, then tap where it goes. You can also drag it.</p>`); Turn.onstep = null;
  Turn.start(p, d, (b, path) => { const g = D; review(p, d, b, path, m => { if (m && g.log) { g.log.push({ ...m, w }); if (D === g) duoSave(); if (!w) { P.miss['m' + m.t] = m; Store.save(); } } }); duoDone(b, path); });
}
function duoDone(b, path) {
  const won = !BG.mine(b); D.last = { d: D.dice, path }; D.dice = null; Board.set(b); Board.dice();
  if (won) { const mars = BG.theirs(b) === 15; D.over = { w: D.who, mars }; D.score[D.who] += mars ? 2 : 1; D.b = Int8Array.from(b); duoSave(); duoOver(); return; }
  D.b = BG.flip(b); D.who = 1 - D.who; duoSave(); duoShow();
}
async function duoOver() {
  const r = ++run, g = D, o = g.over, n = esc(g.names[o.w]); Board.face(o.w === 1); Board.set(g.b); Board.dice(); acts(); strips(g.names[o.w], g.names[1 - o.w], o.w === 1); winBar(o.w ? BG.flip(g.b) : g.b, 1, null, g.names);
  const list = [['Play again', () => duoNew(g.names, g.score)], ['Other games', () => { jput(DK, null); D = null; stopAll(); startScreen(); }, 1]];
  const draw = done => { const L = [0, 1].map(w => worst(g.log.filter(m => m.w === w)));
    panel.innerHTML = `<h2>${n} wins${o.mars ? ' with a mars' : ''}!</h2><p>Score: ${esc(g.names[0])} ${g.score[0]}, ${esc(g.names[1])} ${g.score[1]}.</p>${done ? L.map((l, w) => l.length ? `<h3>${esc(g.names[w])}: worth another look</h3>${errList(l, 'er' + w)}` : `<p>${esc(g.names[w])} made no real mistakes.</p>`).join('') : '<p class="sub">The coach is going over the game…</p>'}${btns(list)}`;
    wireBtns(list); if (done) L.forEach((l, w) => l.forEach((m, i) => { $(`er${w}-${i}`).onclick = () => { Board.face(false); replay(m, () => { duoOver(); }); }; })); };
  draw(false); await revQ; if (alive(r)) draw(true);
}

/* online */
let N = null, ME = jget('shesh-besh-me'); if (!ME) { ME = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); jput('shesh-besh-me', ME); }
const foe = r => r === 'h' ? 'g' : 'h';
const seat = S => N.role === 'h' ? Int8Array.from(S.b) : BG.flip(Int8Array.from(S.b)); // the board from my side
const pal = () => N.S.names[foe(N.role)] || 'Your friend';
const netSave = () => jput(NK, N && N.S && N.role ? { code: N.code, role: N.role, S: N.S, log: N.log, n: N.n, lost: N.lost } : null);
function clean(o) { // never trust the shape of what arrives
  try {
    const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b, dice = d => Array.isArray(d) && d.length === 2 && d.every(x => int(x, 1, 6)) ? d.slice() : null, R = x => x === 'h' || x === 'g' ? x : null, nm = x => String(x || '').slice(0, 16), id = x => x ? String(x).slice(0, 40) : null;
    if (!int(o.v, 1, 1e9) || !Array.isArray(o.b) || o.b.length !== 26 || !o.b.every(x => int(x, -15, 15))) return null; const b = Int8Array.from(o.b); if (BG.mine(b) > 15 || BG.theirs(b) > 15) return null;
    const last = o.last && R(o.last.r) && dice(o.last.d) && Array.isArray(o.last.path) && o.last.path.length <= 4 && o.last.path.every(m => Array.isArray(m) && int(m[0], 1, 25) && int(m[1], 0, 24) && int(m[2], 1, 6)) ? { r: o.last.r, d: dice(o.last.d), path: o.last.path.map(m => [m[0], m[1], m[2], m[3] ? 1 : 0]) } : null;
    return { v: o.v, t: +o.t || 0, id: id(o.id), names: { h: nm(o.names.h), g: nm(o.names.g) }, ids: { h: id(o.ids.h), g: id(o.ids.g) }, b: Array.from(b), turn: R(o.turn), dice: dice(o.dice), first: dice(o.first), m: o.m | 0, n: o.n | 0, last, score: { h: o.score.h | 0, g: o.score.g | 0 }, over: o.over && R(o.over.w) ? { w: o.over.w, mars: !!o.over.mars } : null, left: R(o.left) };
  } catch (e) { return null; }
}
function push(ch) { N.S = { ...N.S, ...ch, v: N.S.v + 1, t: Date.now() }; netSave(); if (N.T) N.T.put(N.S); }
const freshGame = () => { const f = opening(); return { b: Array.from(BG.start()), first: f, dice: f, turn: f[0] > f[1] ? 'h' : 'g', m: 0, last: null, over: null }; };
function netClose() { if (!N) return; const n = N; N = null; clearInterval(n.beat); if (n.T) { if (n.role) n.T.ping({ r: n.role, v: n.S ? n.S.v : 0, id: ME, bye: 1 }); n.T.close(); } }
async function netOpen(rec) {
  netClose(); const me = N = { log: [], n: 0, lost: 0, seen: 0, up: 0, ...rec };
  const hello = () => { if (N === me && me.T) { me.said = Date.now(); me.T.ping({ r: me.role || '?', v: me.S ? me.S.v : 0, id: ME }); } };
  const T = await NET.table(me.code, {
    mine: () => me.role ? me.S : null, fresh: () => !!me.fresh, hello, got: o => { if (N === me) netGot(clean(o)); },
    net: n => { me.up = n; if (N === me) netBar(); },
    seen: o => {
      if (N !== me || !me.S || !me.role || o.id === ME) return; const v = o.v | 0; if (v < me.S.v) me.T.put(me.S);
      if (o.r !== foe(me.role) || o.id !== me.S.ids[o.r]) return; const was = Date.now() - me.seen < 30000; me.seen = o.bye ? 0 : Date.now(); netBar(); if (!o.bye && (!was || (v > me.S.v && Date.now() - (me.said || 0) > 1500))) hello();
    }
  });
  if (N !== me) { T.close(); return; } me.T = T; me.hello = hello; me.since = Date.now(); hello(); me.beat = setInterval(() => { hello(); netBar(); }, 11000);
}
function netBar() { // who is here, and whether we are connected
  if (!N || !N.role || !N.S || !N.S.ids.g || !N.live) return; strips('You', pal(), false, N.up ? (Date.now() - N.seen < 30000 ? 'here now' : 'away') : 'reconnecting…');
}
addEventListener('visibilitychange', () => { if (!N || !N.T) return; if (document.hidden) { if (N.role && N.S) N.T.ping({ r: N.role, v: N.S.v, id: ME, bye: 1 }); } else { N.T.kick(); document.title = TITLE; setTimeout(() => { if (N && N.T && N.role && N.S) N.T.ping({ r: N.role, v: N.S.v, id: ME }); }, 400); } });
addEventListener('online', () => { if (N && N.T) N.T.kick(); });

function netCreate(name) {
  name = name.trim() || 'Player 1'; setting({ name: name === 'Player 1' ? '' : name, mode: 1 }); stopAll(); const code = NET.newCode();
  const S = { v: 1, t: Date.now(), id: code, names: { h: name, g: '' }, ids: { h: ME, g: null }, b: Array.from(BG.start()), turn: null, dice: null, first: null, m: 0, n: 1, last: null, score: { h: 0, g: 0 }, over: null, left: null };
  netOpen({ code, role: 'h', S, fresh: 1 }); netSave(); netShow();
}
function netResume() { stopAll(); const x = jget(NK); if (!x || !x.S || !(x.S = clean(x.S))) { jput(NK, null); startScreen(); return; } netOpen(x); netShow(); }
function joinScreen(code) {
  const x = jget(NK); if (x && x.code === code && x.S) { setting({ mode: 1 }); netResume(); return; }
  stopAll(); Board.set(BG.start()); Board.dice(); strips('You', 'Your friend'); lobby(); toTop();
  panel.innerHTML = `<h2>Join the game</h2><p>A friend is waiting to play shesh besh with you.</p><form id="jn">${nameBox('nm', 'Your name', P.set.name)}<button class="b" style="width:100%;margin-top:12px">Join</button></form><button class="link" id="menu">Not now</button>`;
  $('jn').onsubmit = e => { e.preventDefault(); netJoin(code, $('nm').value); }; $('menu').onclick = () => startScreen();
}
async function netJoin(code, name) {
  const x = jget(NK); if (x && x.code === code && x.S) { netResume(); return; }
  name = name.trim() || 'Player 2'; setting({ name: name === 'Player 2' ? P.set.name || '' : name, mode: 1 }); stopAll(); lobby(); const r = run;
  gamePanel(`<h2>Looking for the game…</h2><p class="sub">Code ${NET.show(code)}</p>`); netOpen({ code, role: null, S: null, name });
  await wait(14000); if (!alive(r) || !N || N.role || N.asked) return; const up = N.up; netClose(); lobby();
  gamePanel(up ? `<h2>I can't find that game</h2><p>Check the code ${NET.show(code)}. If it's right, ask your friend to open their game, then try again.</p>` : `<h2>No connection</h2><p>I can't reach the game service. Check your internet and try again.</p>`, [['Try again', () => netJoin(code, name)]]);
}
function takeSeat(o) { // the first state that arrives while joining
  const sit = (role, ch) => { N.role = role; N.S = o; push(ch); N.hello(); netShow(); };
  if (o.left) { netClose(); gamePanel('<h2>That game has ended</h2><p>Ask your friend for a new link.</p>'); return; }
  if (o.ids.h === ME || o.ids.g === ME) { N.role = o.ids.h === ME ? 'h' : 'g'; N.S = o; netSave(); netShow(); return; }
  if (!o.ids.g) { sit('g', { names: { h: o.names.h, g: N.name }, ids: { h: o.ids.h, g: ME }, ...freshGame() }); return; }
  N.asked = true; const pick = role => { const S = N.offer; o = S; sit(role, { ids: { ...S.ids, [role]: ME } }); };
  gamePanel('<h2>Which one are you?</h2><p>This game already has two players. If you are one of them on another phone or browser, pick your name.</p>', [[esc(o.names.h || 'Player 1'), () => pick('h')], [esc(o.names.g || 'Player 2'), () => pick('g'), 1]]);
}
function netGot(o) {
  if (!o) return; const cur = N.S;
  if (!cur) { if (N.offer && o.v <= N.offer.v) return; N.offer = o; if (!N.asked) takeSeat(o); return; }
  if (o.id !== cur.id || o.v < cur.v || (o.v === cur.v && o.t <= cur.t)) return;
  if (Date.now() - N.since > 3000) N.seen = Date.now(); // a change that comes in live means they are here
  N.S = o; if (o.n !== cur.n) { N.log = []; N.n = 0; N.lost = 0; } netSave(); if (!N.peek) netShow(cur);
  if (document.hidden && o.turn === N.role && !o.over) document.title = 'Your turn! ' + TITLE;
}
async function netShow(prev) {
  if (!N || !N.S) return; const r = ++run, S = N.S, me = N.role, op = foe(me); Turn.on = false; acts(); N.live = true; Board.face(false);
  if (S.ids[me] !== ME) { Board.set(seat(S)); Board.dice(); gamePanel('<h2>Playing somewhere else</h2><p>You opened this game on another phone or browser.</p>', [['Play here instead', () => { push({ ids: { ...N.S.ids, [N.role]: ME } }); netShow(); }]]); return; }
  if (!S.ids.g) { invite(); return; }
  netBar();
  if (S.left) { Board.set(seat(S)); Board.dice(); const mine = S.left === me; if (!mine && N.T) N.T.wipe(); jput(NK, null); gamePanel(`<h2>${mine ? 'You left the game' : esc(pal()) + ' left the game'}</h2><p>Score: you ${S.score[me]}, ${esc(pal())} ${S.score[op]}.</p>`); return; }
  let note = '';
  if (S.last && S.last.r === op) {
    const path = S.last.path.map(m => ({ from: m[0], to: m[1], d: m[2], hit: !!m[3] })); note = `<p class="sub">${esc(pal())} rolled ${S.last.d.join('-')}: ${path.length ? opText(path) : 'no legal move'}.</p>`;
    if (prev && S.n === prev.n && S.m === prev.m + 1) { // watch their move happen
      gamePanel(`<h2>${esc(pal())} rolled ${S.last.d.join('-')}</h2>`); Board.set(seat(prev)); Board.dice(-1, S.last.d, [], callOf(S.last.d)); await wait(prev.dice ? 250 : 900); if (!alive(r)) return; const used = [], at = BG.flip(seat(prev));
      for (const s of path) { if (!BG.canMove(at, s.from, s.d)) break; BG.doMove(at, s.from, s.d); Board.step(-1, s.from, s.to); used.push(s.d); Board.dice(-1, S.last.d, used); await wait(calm ? 150 : 430); if (!alive(r)) return; }
    }
  }
  Board.set(seat(S)); Board.dice(); winBar(seat(S), S.turn === me ? 1 : -1, S.dice, ['You', pal()]);
  if (S.over) { netOver(); return; }
  if (S.first && !S.m) {
    const mine = S.turn === me, a = me === 'h' ? 0 : 1; Board.dice(mine ? 1 : -1, S.dice || S.first); gamePanel(`<h2>${mine ? 'You start' : esc(pal()) + ' starts'}</h2><p>You rolled <b>${S.first[a]}</b>, ${esc(pal())} rolled <b>${S.first[1 - a]}</b>. The higher number starts and plays both dice.</p>`);
    if (N.shown !== S.n) { N.shown = S.n; toTop(); await wait(2200); if (!alive(r)) return; }
  }
  if (S.turn !== me) {
    if (S.dice) { Board.dice(-1, S.dice, [], callOf(S.dice)); netPanel(`<h2>${esc(pal())} rolled ${S.dice.join('-')}</h2><p class="sub">Waiting for the move.</p>`); }
    else netPanel(`<h2>${esc(pal())}'s turn</h2><p class="sub">Waiting for the roll. You can close this and come back later; the game stays here.</p>`); return;
  }
  if (S.dice) { netMove(r); return; }
  netPanel(`${note}<h2>Your turn</h2><p class="sub">Roll the dice under the board, or press space.</p>`);
  acts([['Roll', async () => { acts(); const d = [rnd(), rnd()]; push({ dice: d }); if (!await shake(1, r)) return; netMove(r); }]]);
}
function netPanel(html, list = []) { gamePanel(html, list); const b = document.createElement('button'); b.className = 'link'; b.id = 'quit'; b.textContent = 'End this game'; b.onclick = () => netQuit(); $('menu').parentNode.append(b); }
async function netMove(r) {
  const S = N.S, me = N.role, p = seat(S), d = S.dice; winBar(p, 1, d, ['You', pal()]);
  if (!Turn.legal(p, dub(d)).length) { Board.dice(1, d); netPanel(`<h2>No legal move</h2><p>You rolled ${d.join('-')} and nothing can move. The turn passes.</p>`); await wait(1900); if (!alive(r)) return; push({ last: { r: me, d, path: [] }, m: S.m + 1, dice: null, turn: foe(me) }); netShow(); return; }
  netPanel(`<h2>You rolled ${d.join('-')}</h2><p class="sub">Tap a checker, then tap where it goes. You can also drag it.</p>`); Turn.onstep = null;
  Turn.start(p, d, (b, path) => {
    const g = N, n = S.n, ch = { b: Array.from(me === 'h' ? b : BG.flip(b)), m: S.m + 1, last: { r: me, d, path: path.map(m => [m.from, m.to, m.d, m.hit ? 1 : 0]) }, dice: null, turn: foe(me) };
    review(p, d, b, path, (m, loss) => { if (g.S.n !== n) return; g.n++; g.lost += loss; if (m) { g.log.push(m); P.miss['m' + m.t] = m; Store.save(); } if (N === g) netSave(); });
    if (!BG.mine(b)) { const mars = BG.theirs(b) === 15; ch.over = { w: me, mars }; ch.turn = null; ch.score = { ...S.score, [me]: S.score[me] + (mars ? 2 : 1) }; }
    push(ch); netShow();
  });
}
async function netOver() {
  const r = run, S = N.S, me = N.role, won = S.over.w === me, g = N, list = [['Play again', () => { N.peek = false; push({ n: N.S.n + 1, ...freshGame() }); N.log = []; N.n = 0; N.lost = 0; netSave(); netShow(); }], ['End this game', () => netQuit(), 1]];
  const draw = done => { const bad = worst(g.log);
    gamePanel(`<h2>${won ? 'You win' : esc(pal()) + ' wins'}${S.over.mars ? ' with a mars' : ''}${won ? '!' : ''}</h2><p>Score: you ${S.score[me]}, ${esc(pal())} ${S.score[foe(me)]}.</p>${!done ? '<p class="sub">The coach is going over your moves…</p>' : bad.length ? `<h3>Worth another look</h3>${errList(bad, 'er')}<p class="sub">Only you see this list. These come back as practice in your lessons.</p>` : g.n ? '<p>The coach found no real mistakes in your moves. Well played.</p>' : ''}`, list);
    if (done) bad.forEach((m, i) => { $('er-' + i).onclick = () => { g.peek = true; ++run; replay(m, () => { g.peek = false; if (N === g) netShow(); }); }; }); };
  draw(false); await revQ; if (N !== g || g.S.n !== S.n) return;
  const key = 'n' + S.id + S.n; if (!P.games[key] && g.n) { P.games[key] = { t: Date.now(), won, mars: S.over.mars, vs: pal(), n: g.n, lost: +g.lost.toFixed(3), e: g.log.length }; Store.save(); }
  if (alive(r)) draw(true);
}
function netQuit() { ++run; Turn.stop(); gamePanel(`<h2>End this game?</h2><p>It ends for both of you.</p>`, [['End it', () => { push({ left: N.role }); jput(NK, null); const n = N; setTimeout(() => { if (N === n) netClose(); }, 700); startScreen(); }], ['Keep playing', () => netShow(), 1]]); }
function invite() {
  const link = location.origin + location.pathname + '#play-' + N.code, code = NET.show(N.code); Board.set(BG.start()); Board.dice(); strips('You', 'Waiting…');
  const copy = async b => { try { await navigator.clipboard.writeText(link); b.textContent = 'Copied'; } catch (e) { $('lnk').hidden = false; } };
  const list = navigator.share ? [['Send the link', () => { navigator.share({ title: 'Shesh besh', text: `${N.S.names.h} wants to play shesh besh with you.`, url: link }).catch(() => {}); }], ['Copy link', () => copy($('pb-1')), 1]] : [['Copy link', () => copy($('pb-0'))]];
  netPanel(`<h2>Invite your friend</h2><p>Send them the link, or tell them this code:</p><div class="code">${code}</div><p class="sub" id="lnk" hidden>${esc(link)}</p>`, list);
  panel.insertBefore(Object.assign(document.createElement('p'), { className: 'sub', textContent: 'The game starts when they join. You can close this and come back; it will still be here.' }), $('menu').parentNode); lobby();
}

/* ---------- lessons ---------- */
const X = s => { const b = new Int8Array(26); const [m, o] = s.split('|').map(t => t.trim().split(/\s+/).filter(Boolean)); for (const t of m) { const [p, n] = t.split('x').map(Number); b[p] = n; } for (const t of o) { const [p, n] = t.split('x').map(Number); b[25 - p] = -n; } return b; };
let Q = null; // the lesson on screen
const srcLink = l => l && l.src && SOURCES[l.src] ? `<p class="sub">Based on <a href="${SOURCES[l.src][1]}" target="_blank" rel="noopener">${esc(SOURCES[l.src][0])}</a></p>` : '';
const streak = () => { let n = 0, d = new Date(); if (!P.days[dayKey(d)] || !P.days[dayKey(d)].done) d.setDate(d.getDate() - 1); while (P.days[dayKey(d)] && P.days[dayKey(d)].done) { n++; d.setDate(d.getDate() - 1); } return n; };
const nextLesson = () => { for (let i = 0; i < LESSONS.length; i++) if (!P.lessons[i]) return i; return -1; };
const weakest = () => { const c = {}; for (const m of Object.values(P.miss)) if (!m.ok) c[m.th] = (c[m.th] || 0) + m.loss; return Object.entries(c).sort((a, b) => b[1] - a[1]).map(x => x[0]); };
function fromBank(n) {
  const w = weakest(), left = BANK.map((_, i) => i).filter(i => !P.bank[i]), pool = left.length >= n ? left : BANK.map((_, i) => i);
  const rank = i => { const k = w.indexOf(BANK[i][2]); return k < 0 ? 9 : k; }; const mix = pool.map(i => [rank(i) + Math.random() * 2.5, i]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
  return mix.map(i => ({ q: 'Your move. Find the best one.', b: BANK[i][0], d: BANK[i][1], bank: i }));
}
function ownMistake() { const m = Object.entries(P.miss).filter(([, m]) => !m.ok && m.day !== dayKey()).sort((a, b) => b[1].loss - a[1].loss)[0]; return m ? [{ q: `This one is from your own game on ${niceDay(m[1].day)}. You played ${m[1].mv}. Find something better.`, raw: m[1].p, d: m[1].d, miss: m[0] }] : []; }
function openLesson(i, again) {
  const T = dayKey();
  if (i === undefined) { const t = P.days[T]; if (t && t.done && !again) { lessonDone(t); return; } i = t && !t.done && !P.lessons[t.l] ? t.l : nextLesson(); }
  if (i >= 0 && LESSONS[i]) { const L = LESSONS[i]; Q = { i, t: L.t, end: L.end, steps: L.s.concat(again ? [] : ownMistake()), k: 0 }; }
  else { Q = { i: -1, t: 'Daily workout', end: 'Slow down on every roll: look for a hit, then a point, then count what hits you.', steps: ownMistake().concat(fromBank(4)), k: 0 }; }
  if (!again && !(P.days[T] && P.days[T].done)) { P.days[T] = { l: Q.i, done: 0 }; Store.save(); }
  Q.again = again; stepLesson();
}
function practice() { Q = { i: -2, t: 'Extra practice', end: 'Every one of these came from a real game position.', steps: fromBank(5), k: 0, again: true }; stepLesson(); }
function stepLesson() {
  const r = ++run, s = Q.steps[Q.k]; if (!s) { finishLesson(); return; }
  const p = s.raw ? Int8Array.from(s.raw) : X(s.b), n = Q.i >= 0 ? `Lesson ${Q.i + 1} of ${LESSONS.length}` : Q.i === -1 ? niceDay(dayKey()) : 'As many as you like';
  const top = `<div class="steps" role="img" aria-label="Step ${Q.k + 1} of ${Q.steps.length}">${Q.steps.map((_, i) => `<i class="${i <= Q.k ? 'on' : ''}"></i>`).join('')}</div><div><p class="sub">${n}</p><h2>${esc(Q.t)}</h2></div>`;
  Turn.on = false; Board.set(p); Board.dice(); acts();
  if (s.x) { // explanation
    if (s.mark) Board.glow(s.mark); if (s.shots) Board.badges(BG.shots(p).per); if (s.d) Board.dice(1, s.d);
    const l = [['Next', () => { Q.k++; stepLesson(); }]]; if (Q.k) l.push(['Back', () => { Q.k--; stepLesson(); }, 1]);
    panel.innerHTML = `${top}<p>${esc(s.x)}</p>${s.shots ? '<div class="key"><i></i>Rolls out of 36 that can hit this checker</div>' : ''}${btns(l)}${Q.i >= 0 && !Q.k ? srcLink(LESSONS[Q.i]) : ''}`; wireBtns(l); return;
  }
  if (s.c) { // choice
    if (s.d) Board.dice(1, s.d); if (s.mark) Board.glow(s.mark);
    panel.innerHTML = `${top}<p><b>${esc(s.q)}</b></p><div class="opts">${s.c.map((c, i) => `<button id="op-${i}">${esc(c)}</button>`).join('')}</div><div id="fb" hidden></div>`;
    s.c.forEach((_, i) => { $('op-' + i).onclick = () => { const ok = i === s.a; $('op-' + i).className = ok ? 'ok' : 'no'; if (!ok) return; s.c.forEach((_, k) => { $('op-' + k).disabled = true; }); $('fb').hidden = false; $('fb').innerHTML = `<p style="margin-bottom:12px">${esc(s.why)}</p>${btns([['Next']])}`; $('pb-0').onclick = () => { Q.k++; stepLesson(); }; $('pb-0').focus({ preventScroll: true }); }; }); return;
  }
  // find the move
  const ask = () => {
    const l = [['Show me', () => answer(null), 1]]; panel.innerHTML = `${top}<p><b>${esc(s.q)}</b></p><p class="sub">You rolled ${s.d.join('-')}. Move the checkers, then press Done.</p>${btns(l)}`; wireBtns(l);
    Turn.start(p, s.d, b => answer(b)); prepare(p, s.d);
  };
  const answer = async b => {
    Turn.stop(); $('pb-0') && ($('pb-0').disabled = true); const list = await prepare(p, s.d); if (r !== run || !list) return; const shown = !b; const path = Turn.path.slice(); const key = s.ans && list.find(c => BG.label(c.path) === s.ans); // lessons carry their checked answer
    const j = await judge(p, s.d, b || (key || list[0]).b); if (r !== run) return; if (b) j.me.path = path;
    const ok = key ? BG.key(j.me.b) === BG.key(key.b) : j.loss < .035; if (key) { j.best = key; if (!ok && j.loss < .05) j.grade = 'slip'; if (ok) j.second = list.find(c => c !== key); }
    Board.dice(1, s.d);
    const next = ['Next', () => { Q.k++; stepLesson(); }];
    if (ok) {
      if (!shown) { if (s.bank !== undefined) P.bank[s.bank] = dayKey(); if (s.miss && P.miss[s.miss]) P.miss[s.miss] = { ...P.miss[s.miss], ok: dayKey() }; Store.save(); }
      const R = j.second ? COACH.reasons(p, j.best, j.second, 'the next best move') : []; Board.set(j.me.b); Board.dice(1, s.d); Board.arrows(p, j.me.path, true); Board.badges(BG.isRace(j.me.b) ? {} : BG.shots(j.me.b).per);
      const l = [next]; panel.innerHTML = `${top}<div class="verdict good"><b>${shown ? 'The best move' : 'Right'}</b>${BG.label(j.me.path)}</div>${s.why ? `<p>${esc(s.why)}</p>` : why(R.slice(0, 2))}${btns(l)}${askBox()}`; j.R = R; wireBtns(l); wireAsk(j); $('pb-0').focus({ preventScroll: true });
    } else {
      j.R = COACH.reasons(p, j.best, j.me, 'your move'); Q.miss = (Q.miss || 0) + 1; const l = [['Try again', ask], ['Show me', () => answer(null), 1]];
      Board.set(j.me.b); Board.dice(1, s.d); Board.arrows(p, j.me.path, false); Board.badges(BG.isRace(j.me.b) ? {} : BG.shots(j.me.b).per);
      panel.innerHTML = `${top}<div class="verdict ${cls(j.grade)}"><b>Not the best one</b>${BG.label(j.me.path)}</div><p>${esc(COACH.NUDGE[j.R[0].th])}</p>${btns(l)}`; wireBtns(l);
    }
  };
  ask();
}
function finishLesson() {
  const T = dayKey();
  if (!Q.again || Q.i >= 0) { if (Q.i >= 0 && !P.lessons[Q.i]) P.lessons[Q.i] = T; if (!Q.again) P.days[T] = { l: Q.i, done: Date.now() }; Store.save(); }
  lessonDone({ l: Q.i, end: Q.end, t: Q.t });
}
function lessonDone(d) {
  ++run; Turn.on = false; Board.set(BG.start()); Board.dice(); acts(); const L = LESSONS[d.l], n = streak(), nx = nextLesson(), today = P.days[dayKey()] && P.days[dayKey()].done;
  const l = [['Play a game', () => go('game')], ['Extra practice', practice, 1]]; if (nx >= 0 && today) l.push(['Do the next lesson now', () => openLesson(nx, true), 1]);
  panel.innerHTML = `<div><p class="sub">${n > 1 ? n + ' days in a row' : today ? 'Done for today' : 'Finished'}</p><h2>${esc(d.t || (L ? L.t : 'Daily workout'))}</h2></div><div class="verdict good"><b>Remember</b>${esc(d.end || (L ? L.end : 'Look for a hit, then a point, then count what hits you.'))}</div><p>${nx >= 0 ? `Tomorrow: ${esc(LESSONS[nx].t)}.` : 'You have finished all the lessons. Tomorrow you get a new workout built around your own mistakes.'} Now try it in a game.</p>${btns(l)}${L ? srcLink(L) : ''}`; wireBtns(l);
}

/* ---------- progress ---------- */
function drawStats() {
  const s = score(), gs = Object.values(P.games).sort((a, b) => a.t - b.t).slice(-10), done = Object.keys(P.lessons).length;
  const th = {}; for (const m of Object.values(P.miss)) th[m.th] = (th[m.th] || 0) + 1; const T = Object.entries(th).sort((a, b) => b[1] - a[1]).slice(0, 6), mx = T.length ? T[0][1] : 1;
  const fix = T.length ? LESSONS.findIndex(l => l.th === (T[0][0] === 'stack' ? 'build' : T[0][0])) : -1, per = g => g.n ? g.e / g.n * 100 : 0, top = Math.max(20, ...gs.map(per));
  $('stats').innerHTML = `<div class="figs"><div><b>${streak()}</b><span>day streak</span></div><div><b>${done}/${LESSONS.length}</b><span>lessons done</span></div><div><b>${Object.keys(P.games).length}</b><span>games played</span></div><div><b>${s.me}–${s.op}</b><span>you vs computer, mars counts double</span></div></div>
  <div class="two"><div class="card"><h2>What costs you most</h2>${T.length ? `<div class="bars">${T.map(([k, n]) => `<div class="r"><div class="t"><span>${COACH.THEMES[k]}</span><span>${n}</span></div><div class="bar"><i style="width:${n / mx * 100}%"></i></div></div>`).join('')}</div>${fix >= 0 ? `<button class="link" id="st-fix">Open the lesson on this</button>` : ''}` : '<p>Play a game and your most common mistakes show up here.</p>'}</div>
  <div class="card"><h2>Weak moves per game</h2>${gs.length ? `<div class="bars">${gs.slice().reverse().map(g => `<div class="r"><div class="t"><span>${niceDay(dayKey(new Date(g.t)))}, ${g.vs ? 'against ' + esc(g.vs) : LV[g.lvl]}, ${g.won ? 'won' : 'lost'}</span><span>${g.e} of ${g.n} moves</span></div><div class="bar"><i style="width:${per(g) / top * 100}%"></i></div></div>`).join('')}</div>` : '<p>Finish a game to see how many of your moves could have been better. The bars should get shorter.</p>'}</div></div>
  <div class="card"><h2>Lessons</h2><div class="les">${LESSONS.map((l, i) => `<button id="le-${i}" class="${P.lessons[i] ? 'done' : ''}"${P.lessons[i] || i === nextLesson() ? '' : ' disabled'}><i></i><span>${i + 1}. ${esc(l.t)}</span></button>`).join('')}</div></div>
  <div class="card"><h2>Where the advice comes from</h2><p>The lessons draw on the strategy articles below. Every practice answer was checked with GNU Backgammon, a well-known backgammon program. The coach in your games is a smaller engine that learned by playing itself and by studying positions scored by GNU Backgammon, so on very close moves it can still be wrong. The win chance at the top comes from the same engine and assumes both sides play well from here.</p><ul class="src">${Object.values(SOURCES).map(x => `<li><a href="${x[1]}" target="_blank" rel="noopener">${esc(x[0])}</a></li>`).join('')}</ul></div>`;
  LESSONS.forEach((l, i) => { $('le-' + i).onclick = () => { go('lesson', () => openLesson(i, !!P.lessons[i] || !!(P.days[dayKey()] && P.days[dayKey()].done))); }; });
  if ($('st-fix')) $('st-fix').onclick = () => go('lesson', () => openLesson(fix, true));
}

/* ---------- getting around ---------- */
function go(v, then) {
  view = v; stopAll(); Board.face(false); strips();
  for (const n of ['lesson', 'game', 'stats']) $('nav-' + n).setAttribute('aria-pressed', n === v); $('table').hidden = v === 'stats'; $('stats').hidden = v !== 'stats';
  if (v === 'stats') drawStats(); else if (v === 'lesson') then ? then() : openLesson(); else if (then) then(); else if (P.set.mode === 1 && ONLINE && (jget(NK) || {}).S) netResume(); else if (P.set.mode === 2 && jget(DK)) duoResume(); else if (P.set.mode) startScreen(); else if (G && !G.over) { G.retry = null; resume(G); } else if (P.cur.g) resume(P.cur.g); else startScreen();
  if (v !== 'stats') scrollTo(0, 0);
}
for (const n of ['lesson', 'game', 'stats']) $('nav-' + n).onclick = () => go(n);
// folding, unfolding, rotating or splitting the screen
let wide = innerWidth;
addEventListener('resize', () => { if (innerWidth === wide) return; wide = innerWidth; if (redrawPair && $('table').classList.contains('cmp')) redrawPair(); });
addEventListener('keydown', e => { if (e.key !== ' ' || /INPUT|BUTTON|A/.test(e.target.tagName) || (e.target.dataset && e.target.dataset.p)) return; const a = $('act-1') || $('act-0'); if (a && !a.disabled) { e.preventDefault(); a.click(); } });
const invited = () => { const m = ONLINE && location.hash.match(/^#play-(\w+)$/), c = m && NET.tidy(m[1]); if (m) try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} return c; };
addEventListener('hashchange', () => { const c = invited(); if (c) go('game', () => joinScreen(c)); });
const boot = () => { G = null; const c = invited(); if (c) { touched = true; go('game', () => joinScreen(c)); return; } const done = P.days[dayKey()] && P.days[dayKey()].done; go(done && P.cur.g ? 'game' : 'lesson'); };
Store.local(); boot(); Store.connect();
}
