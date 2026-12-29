// Backgammon engine. A board is 26 numbers seen from the side that is moving:
// b[1..24] = points (+ mine, - theirs), b[25] = my bar, b[0] = -(their bar). I move from 24 down to 1.
var BG = (() => {
  const NI = 198;
  const flip = a => { const r = new Int8Array(26); for (let i = 0; i < 26; i++) r[i] = -a[25 - i]; return r; };
  const start = () => { const s = new Int8Array(26); s[24] = 2; s[13] = 5; s[8] = 3; s[6] = 5; s[1] = -2; s[12] = -5; s[17] = -3; s[19] = -5; return s; };
  const mine = a => { let c = 0; for (let i = 1; i < 26; i++) if (a[i] > 0) c += a[i]; return c; };
  const theirs = a => { let c = 0; for (let i = 0; i < 25; i++) if (a[i] < 0) c -= a[i]; return c; };
  const pips = a => { let p = 0; for (let i = 1; i < 26; i++) if (a[i] > 0) p += i * a[i]; return p; };
  const oppPips = a => pips(flip(a));
  const isRace = a => { let hi = 25; while (hi > 0 && a[hi] <= 0) hi--; let lo = 0; while (lo < 25 && a[lo] >= 0) lo++; return hi < lo; };

  function canMove(p, from, d) {
    if (p[from] <= 0) return false;
    if (p[25] > 0 && from !== 25) return false;
    const to = from - d;
    if (to > 0) return p[to] >= -1;
    for (let i = 7; i <= 25; i++) if (p[i] > 0) return false;
    if (to === 0) return true;
    for (let i = from + 1; i <= 6; i++) if (p[i] > 0) return false;
    return true;
  }
  function doMove(p, from, d) {
    p[from]--; const to = from - d; let hit = false;
    if (to > 0) { if (p[to] === -1) { p[to] = 1; p[0]--; hit = true; } else p[to]++; }
    return { from, to: Math.max(0, to), d, hit };
  }
  const key = b => { let s = ''; for (let i = 0; i < 26; i++) s += String.fromCharCode(b[i] + 48); return s; };

  // every legal full play: [{b, path}] with duplicates by final position removed
  function plays(p, d1, d2) {
    let out = [], best = 0;
    const rec = (b, dice, path, maxFrom, dbl) => {
      let any = false;
      if (dice.length) for (let f = dbl ? maxFrom : 25; f > 0; f--) if (canMove(b, f, dice[0])) {
        any = true; const q = b.slice(); const m = doMove(q, f, dice[0]);
        rec(q, dice.slice(1), path.concat(m), f, dbl);
      }
      if (!any) { if (path.length > best) { best = path.length; out = []; } if (path.length === best) out.push({ b, path }); }
    };
    if (d1 === d2) rec(p, [d1, d1, d1, d1], [], 25, true);
    else {
      if (d1 < d2) [d1, d2] = [d2, d1];
      rec(p, [d1, d2], [], 25, false);
      const hi = out, b1 = best;
      rec(p, [d2, d1], [], 25, false);
      if (best === 1 && b1 === 1) out = hi;
    }
    const seen = new Map();
    for (const o of out) {
      const k = key(o.b), e = seen.get(k);
      if (!e) seen.set(k, o);
    }
    return [...seen.values()];
  }
  // fast version for lookahead: boards only
  function boards(p, d1, d2) {
    let out = [], best = 0;
    const rec = (b, d, n, used, maxFrom, dbl, second) => {
      let any = false;
      if (n > 0) for (let f = dbl ? maxFrom : 25; f > 0; f--) if (b[f] > 0 && canMove(b, f, d)) {
        any = true; const q = b.slice(); doMove(q, f, d);
        rec(q, dbl ? d : second, n - 1, used + 1, f, dbl, second);
      }
      if (!any) { if (used > best) { best = used; out = []; } if (used === best) out.push(b); }
    };
    if (d1 === d2) rec(p, d1, 4, 0, 25, true, d1);
    else {
      if (d1 < d2) { const t = d1; d1 = d2; d2 = t; }
      rec(p, d1, 2, 0, 25, false, d2);
      const hi = out, b1 = best;
      rec(p, d2, 2, 0, 25, false, d1);
      if (best === 1 && b1 === 1) out = hi;
    }
    if (out.length < 2) return out;
    const seen = new Set(), res = [];
    for (const b of out) { const k = key(b); if (!seen.has(k)) { seen.add(k); res.push(b); } }
    return res;
  }

  // ---- neural net ----
  let C = null, R = null;
  function unpack(s) {
    const bin = typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary');
    const u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i);
    return new Int16Array(u.buffer);
  }
  function load(w) {
    const net = n => {
      const q = unpack(n.d), H = n.h; let o = 0;
      const take = (len, sc) => { const r = new Float32Array(len); for (let i = 0; i < len; i++) r[i] = q[o++] * sc; return r; };
      return { H, W: take(NI * H, n.s[0]), B: take(H, n.s[1]), V: take(3 * H, n.s[2]), C: take(3, n.s[3]) };
    };
    C = net(w.c); R = net(w.r);
  }
  const fi = new Int16Array(80), fv = new Float32Array(80), sum = new Float32Array(256);
  let fn = 0;
  const add = (i, v) => { fi[fn] = i; fv[fn++] = v; };
  function feats(a) {
    fn = 0; let px = 0, po = 0, cx = 0, co = 0;
    for (let i = 1; i <= 24; i++) {
      let c = a[i];
      if (c > 0) { const k = (i - 1) * 4; px += c * i; cx += c; if (c === 1) add(k, 1); else if (c === 2) add(k + 1, 1); else { add(k + 2, 1); if (c > 3) add(k + 3, (c - 3) * .5); } }
      else if (c < 0) { c = -c; const k = 96 + (24 - i) * 4; po += c * (25 - i); co += c; if (c === 1) add(k, 1); else if (c === 2) add(k + 1, 1); else { add(k + 2, 1); if (c > 3) add(k + 3, (c - 3) * .5); } }
    }
    const bx = a[25], bo = -a[0]; px += 25 * bx; po += 25 * bo; cx += bx; co += bo;
    if (bx) add(192, bx * .5); if (bo) add(193, bo * .5);
    if (cx < 15) add(194, (15 - cx) / 15); if (co < 15) add(195, (15 - co) / 15);
    add(196, px / 100); add(197, po / 100);
  }
  // [win, win by mars, lose by mars] for the side about to roll
  function evalOn(a, o) {
    const x = mine(a), y = theirs(a);
    if (y === 0) { o[0] = 0; o[1] = 0; o[2] = x === 15 ? 1 : 0; return o; }
    if (x === 0) { o[0] = 1; o[2] = 0; o[1] = y === 15 ? 1 : 0; return o; }
    const n = isRace(a) ? R : C, H = n.H, W = n.W; feats(a);
    for (let j = 0; j < H; j++) sum[j] = n.B[j];
    for (let k = 0; k < fn; k++) { const base = fi[k] * H, v = fv[k]; if (v === 1) for (let j = 0; j < H; j++) sum[j] += W[base + j]; else for (let j = 0; j < H; j++) sum[j] += v * W[base + j]; }
    let t0 = n.C[0], t1 = n.C[1], t2 = n.C[2]; const V = n.V;
    for (let j = 0; j < H; j++) { const s = sum[j], h = s / (1 + (s < 0 ? -s : s)); t0 += V[j] * h; t1 += V[H + j] * h; t2 += V[2 * H + j] * h; }
    o[0] = 1 / (1 + Math.exp(-t0)); o[1] = 1 / (1 + Math.exp(-t1)); o[2] = 1 / (1 + Math.exp(-t2));
    if (x < 15) o[2] = 0; if (y < 15) o[1] = 0;
    if (o[1] > o[0]) o[1] = o[0]; if (o[2] > 1 - o[0]) o[2] = 1 - o[0];
    return o;
  }
  const eq = o => 2 * o[0] - 1 + o[1] - o[2];
  const inv = o => [1 - o[0], o[2], o[1]];
  const tmp = [0, 0, 0];
  const after0 = q => -eq(evalOn(flip(q), tmp));
  function bestBoard(p, d1, d2) {
    const l = boards(p, d1, d2); if (l.length === 1) return l[0];
    let be = -9, bb = l[0]; for (const q of l) { const e = after0(q); if (e > be) { be = e; bb = q; } } return bb;
  }
  const ROLLS = []; for (let a = 1; a <= 6; a++) for (let b = 1; b <= a; b++) ROLLS.push([a, b, a === b ? 1 : 2]);
  const over = a => mine(a) === 0 || theirs(a) === 0;
  // average over all rolls for the side to roll, best 0-ply reply
  function ply1(p) {
    if (over(p)) return evalOn(p, [0, 0, 0]);
    const s = [0, 0, 0], m = [0, 0, 0];
    for (const [a, b, w] of ROLLS) { evalOn(flip(bestBoard(p, a, b)), m); const v = inv(m); for (let k = 0; k < 3; k++) s[k] += w / 36 * v[k]; }
    return s;
  }
  // generator versions let the page stay responsive
  function* ply2(p) {
    if (over(p)) return evalOn(p, [0, 0, 0]);
    const s = [0, 0, 0];
    for (const [a, b, w] of ROLLS) { const v = inv(ply1(flip(bestBoard(p, a, b)))); for (let k = 0; k < 3; k++) s[k] += w / 36 * v[k]; yield; }
    return s;
  }
  // Full analysis of a roll. Yields between chunks; returns {list:[{b,path,o,e,ply}], evalExtra(b)}
  function* analyse(p, d1, d2, opt = {}) {
    const all = plays(p, d1, d2).map(x => ({ ...x, e: after0(x.b), ply: 0 }));
    all.sort((x, y) => y.e - x.e); yield;
    if (all.length > 1) {
      const top = all.slice(0, opt.n1 || 10);
      for (const c of top) { c.o = inv(ply1(flip(c.b))); c.e = eq(c.o); c.ply = 1; yield; }
      top.sort((x, y) => y.e - x.e);
      if (!opt.fast) {
        const t2 = top.filter((c, i) => i < (opt.n2 || 4) && top[0].e - c.e < .16);
        for (const c of t2) yield* deepen(c);
      }
      all.sort((x, y) => (y.ply - x.ply) || (y.e - x.e));
    } else { const c = all[0]; c.o = inv(ply1(flip(c.b))); c.e = eq(c.o); c.ply = 1; }
    return all;
  }
  function* deepen(c) { if (c.ply < 2) { const v = yield* ply2(flip(c.b)); c.o = inv(v); c.e = eq(c.o); c.ply = 2; } return c; }
  const run = g => { let r; do r = g.next(); while (!r.done); return r.value; };

  // computer's move. level 0 easy, 1 medium, 2 hard
  function pick(p, d1, d2, level, rnd = Math.random) {
    const all = plays(p, d1, d2); if (all.length === 1) return all[0];
    const g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
    for (const c of all) c.e = after0(c.b);
    all.sort((x, y) => y.e - x.e);
    if (level >= 2) { const t = all.slice(0, 8); for (const c of t) c.e = -eq(ply1(flip(c.b))); t.sort((x, y) => y.e - x.e); return t[0]; }
    const n = level === 0 ? .16 : .055;
    for (const c of all) c.e += n * g();
    all.sort((x, y) => y.e - x.e); return all[0];
  }

  // ---- facts about a position I have just produced (q in my view) ----
  function shots(q) {
    // a hit on my 19-24 points costs next to nothing, so those blots are left out
    const o = flip(q); let total = 0; const per = {};
    for (let i = 1; i <= 18; i++) if (q[i] === 1) per[i] = 0;
    if (!Object.keys(per).length) return { total, per };
    for (const [a, b, w] of ROLLS) {
      const hit = new Set();
      for (const r of boards(o, a, b)) if (r[0] < o[0]) for (const k in per) if (r[25 - k] > -1) hit.add(k);
      if (hit.size) { total += w; hit.forEach(k => per[k] += w); }
    }
    for (const k in per) if (!per[k]) delete per[k];
    return { total, per };
  }
  function facts(q) {
    const f = { made: [], blots: [], back: q[25], stack: 0, prime: 0, primeAt: 0, buried: 0, bar: -q[0], pips: pips(q), off: 15 - mine(q), race: isRace(q) };
    let run = 0;
    for (let i = 1; i <= 24; i++) {
      if (q[i] >= 2) { f.made.push(i); run++; if (run > f.prime) { f.prime = run; f.primeAt = i; } } else run = 0;
      if (q[i] === 1) f.blots.push(i);
      if (i >= 19 && q[i] > 0) f.back += q[i];
      if (q[i] > f.stack) { f.stack = q[i]; f.stackAt = i; }
      if (i <= 2 && q[i] > 0) f.buried += q[i];
    }
    f.home = f.made.filter(i => i <= 6).length;
    f.anchor = f.made.filter(i => i >= 18);
    f.shots = shots(q);
    // rolls next turn that would make a new blocking point (4,5,6,7,8), if nothing changes
    f.build = 0; if (!f.race && q[25] === 0) for (const [a, b, w] of ROLLS) { if (boards(q, a, b).some(r => { for (let i = 3; i <= 8; i++) if (r[i] >= 2 && q[i] < 2) { let kept = true; for (const m of f.made) if (m >= 4 && m <= 8 && r[m] < 2) kept = false; if (kept) return true; } return false; })) f.build += w; }
    return f;
  }
  // "13→8, 6→5" from a path, joining moves by one checker and folding repeats
  function notate(path) {
    const segs = [];
    for (const m of path) {
      const s = segs.find(s => s.to === m.from && !s.hit && s.to !== 0 && !s.done);
      if (s) { s.to = m.to; s.hit = m.hit; } else segs.push({ from: m.from, to: m.to, hit: m.hit });
    }
    const out = [];
    for (const s of segs) { const e = out.find(x => x.from === s.from && x.to === s.to); if (e) { e.n++; e.hit = e.hit || s.hit; } else out.push({ ...s, n: 1 }); }
    return out.sort((a, b) => b.from - a.from || b.to - a.to);
  }
  const label = path => path.length ? notate(path).map(s => (s.from === 25 ? 'bar' : s.from) + '→' + (s.to === 0 ? 'off' : s.to) + (s.hit ? ' hit' : '') + (s.n > 1 ? ' ×' + s.n : '')).join(', ') : 'no legal move';

  return { flip, start, mine, theirs, pips, oppPips, isRace, canMove, doMove, plays, boards, load, evalOn, eq, inv, after0, ply1, ply2, analyse, deepen, run, pick, shots, facts, notate, label, key, ROLLS, over };
})();
if (typeof module !== 'undefined') module.exports = BG;
