// Turns the engine's comparison of two moves into plain-language reasons.
var COACH = (() => {
  const pct = x => Math.round(x * 100) + '%';
  const s = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const THEMES = {
    hit: 'Missing a hit', loose: 'Hitting when it is too risky', blots: 'Leaving easy shots', point: 'Missing a good point',
    broke: 'Breaking a useful point', anchor: 'Giving up your anchor', prime: 'Not building the wall', escape: 'Leaving back checkers behind',
    build: 'Not setting up the next turn', stack: 'Piling checkers up', deep: 'Burying checkers too deep', race: 'Wasting pips in the race',
    bearoff: 'Slow bearing off', mars: 'Risking a mars', other: 'Judgement calls'
  };
  const NUDGE = {
    hit: 'Look for a hit. There is one worth taking.', loose: 'There is a hit here, but check what hits you back.', blots: 'Look at every lone checker you leave. How many rolls hit it?',
    point: 'Two of your checkers can land together somewhere useful.', broke: 'You already hold a good point. Find a move that keeps it.', anchor: 'Your anchor is keeping you safe. Do you really need to move it?',
    prime: 'Can you make your wall longer?', escape: 'Think about your checkers at the back.', build: 'Bring a spare checker to where it can help next turn.',
    stack: 'One of your points is overloaded. Use a checker from there.', deep: 'Keep your checkers in front of the computer, not behind it.', race: 'This is a race. Bring everything home without waste.',
    bearoff: 'Take checkers off if you can. If not, fill a gap.', mars: 'Think about getting at least one checker off.', other: 'Compare two or three moves, and count what hits you after each.'
  };
  const grade = loss => loss < .02 ? 'best' : loss < .05 ? 'fine' : loss < .08 ? 'slip' : loss < .16 ? 'mistake' : 'blunder';
  const WHY = {
    8: 'It stays a landing spot between your midpoint and your home.', 7: 'Next to your 6 and 8 points it blocks the computer\'s sixes.', 6: 'It is the base of your home.',
    5: 'It is the most valuable point in your home: it blocks, and it is safe for the rest of the game.', 4: 'It blocks the computer\'s back checkers and strengthens your home.',
    3: 'It makes your home harder to come in to after a hit.', 2: 'It leaves the computer one less place to come in.', 1: 'It leaves the computer one less place to come in.',
    18: 'It holds up the computer\'s checkers and gives you a base to escape from.', 20: 'It is the best anchor there is: you can always come in from the bar, and it blocks the computer\'s home.',
    21: 'It is a strong anchor: you always have a safe place to come in from the bar.', 22: 'It is an anchor: you always have a safe place to come in from the bar.',
    23: 'It is an anchor, so you cannot be shut out.', 24: 'It is an anchor, so you cannot be shut out.'
  };
  // how many of the computer's 36 rolls let one of its back checkers leave my home
  function escapes(q) {
    const o = BG.flip(q), back = b => { let n = b[25]; for (let i = 19; i <= 24; i++) if (b[i] > 0) n += b[i]; return n; }, n0 = back(o);
    if (!n0) return null; let w = 0;
    for (const [a, b, k] of BG.ROLLS) if (BG.boards(o, a, b).some(r => back(r) < n0)) w += k;
    return w;
  }
  const outside = b => { let n = 0; for (let i = 7; i <= 25; i++) if (b[i] > 0) n += b[i]; return n; };
  const gaps = b => { let top = 0; for (let i = 1; i <= 6; i++) if (b[i] > 0) top = i; let g = 0; for (let i = 1; i < top; i++) if (b[i] <= 0) g++; return g; };

  const toGo = b => { let n = 0; for (let i = 7; i <= 25; i++) if (b[i] > 0) n += b[i] * (i - 6); return n; };
  // reasons why A beats B. `o` names B in the text ("your move").
  function reasons(p, A, B, o) {
    const O = o[0].toUpperCase() + o.slice(1), fa = BG.facts(A.b), fb = BG.facts(B.b), f0 = BG.facts(p), R = [];
    const push = (w, th, t) => R.push({ w, th, t });
    const oldOpp = BG.oppPips(p);
    if (fa.off > fb.off) push(9, 'bearoff', `It takes ${s(fa.off - fb.off, 'more checker')} off.`);
    if (fa.race && f0.race) {
      const da = outside(A.b), dbb = outside(B.b);
      if (dbb > da) push(6, 'race', `It gets ${s(dbb - da, 'more checker')} home. You can only start taking checkers off once all 15 are in.`);
      if (fa.off === fb.off && da === 0 && gaps(B.b) > gaps(A.b)) push(5, 'bearoff', `It fills an empty spot in your home, so fewer of your later rolls are wasted.`);
      if (dbb === da && toGo(B.b) - toGo(A.b) >= 2) push(4, 'race', `It gets your outside checkers ${toGo(B.b) - toGo(A.b)} pips closer to coming in. Anything deeper than your 6-point is wasted until everyone is home.`);
      if (!R.length) push(1, 'race', `It uses your home points more evenly, so later rolls waste fewer pips.`);
    } else {
      const hitA = fa.bar - f0.bar, hitB = fb.bar - f0.bar;
      if (hitA > hitB) {
        const lost = BG.oppPips(A.b) - oldOpp;
        push(8, 'hit', `It hits. That costs the computer ${s(lost, 'pip')}, and it has to come in from the bar before it can do anything else.`);
      } else if (hitB > hitA) {
        const r = fb.shots.total;
        push(6, 'loose', r > fa.shots.total + 2 ? `The hit in ${o} is too loose here. ${r} of 36 rolls can hit you back.` : `The hit in ${o} doesn't gain enough here. What this move does for your position is worth more.`);
      }
      const ds = fb.shots.total - fa.shots.total;
      if (ds >= 4) push(3 + ds / 4, 'blots', `${O} leaves ${fb.blots.length > 1 ? 'blots' : 'a blot'} that ${fb.shots.total} of 36 rolls can hit. This one leaves ${fa.shots.total ? 'only ' + fa.shots.total : 'none'}.`);
      const V = { 5: 7, 4: 6, 7: 6, 20: 6.5, 21: 6, 6: 5, 3: 4.5, 8: 3.5, 18: 4.5, 22: 4, 23: 3, 24: 2.5, 2: fa.bar ? 4 : 1.6, 1: fa.bar ? 3.4 : .6 };
      const behind = (() => { let n = -A.b[0]; for (let i = 1; i <= 6; i++) if (A.b[i] < 0) n -= A.b[i]; return n; })();
      for (const m of fa.made) if (!fb.made.includes(m)) {
        const was = f0.made.includes(m);
        let v = V[m] ?? 1.8; if (m <= 8 && !behind) v *= .4;
        if (was) push(v, m >= 18 ? 'anchor' : 'broke', `${O} breaks up your ${m}-point. This one keeps it. ${WHY[m] || 'It is a safe landing spot.'}`);
        else push(v + .3, m >= 18 ? 'anchor' : 'point', `It makes your ${m}-point. ${WHY[m] || 'That gives your other checkers a safe landing spot.'}`);
      }
      if (fa.prime > fb.prime && fa.prime >= 4 && behind) push(4 + fa.prime / 2, 'prime', `It gives you ${fa.prime} points in a row (${fa.primeAt - fa.prime + 1} to ${fa.primeAt}). ${fa.prime >= 6 ? 'Nothing gets past six in a row.' : 'The longer the wall, the harder it is to get past.'}`);
      if (fa.back < fb.back) push(3.6, 'escape', `It moves a checker out of the computer's home. The longer you wait, the harder it gets to leave.`);
      if (behind) { const ea = escapes(A.b), eb = escapes(B.b); if (ea != null && eb != null && eb - ea >= 6) push(2.5 + (eb - ea) / 5, 'prime', `It blocks better. ${ea} of 36 rolls let a back checker of the computer's get away, against ${eb} after ${o}.`); }
      if (fa.build - fb.build >= 6) push(2.4 + (fa.build - fb.build) / 9, 'build', `It sets up your next turn. ${fa.build} of 36 rolls would then make a new blocking point, against ${fb.build} after ${o}.`);
      if (fb.stack - fa.stack >= 1 && fb.stack >= 6 && fb.stackAt <= 13) push(2.2, 'stack', `${O} leaves ${fb.stack} checkers piled on your ${fb.stackAt}-point, where the extra ones do nothing.`);
      if (fb.buried > fa.buried && !fa.race && !fa.made.includes(1)) push(2.6 + (fb.buried - fa.buried) * .5, 'deep', `${O} buries ${s(fb.buried - fa.buried, 'checker')} deep in your home, where ${fb.buried - fa.buried === 1 ? 'it no longer blocks' : 'they no longer block'} anything.`);
    }
    if (A.o && B.o) {
      if (B.o[2] - A.o[2] >= .04) push(2 + (B.o[2] - A.o[2]) * 25, 'mars', `You get marsed less: ${pct(A.o[2])} of games, against ${pct(B.o[2])} after ${o}.`);
      if (A.o[1] - B.o[1] >= .04) push(2 + (A.o[1] - B.o[1]) * 18, 'point', `You win a mars more often: ${pct(A.o[1])} of games, against ${pct(B.o[1])}.`);
    }
    R.sort((x, y) => y.w - x.w);
    const top = R.slice(0, 3);
    if (!fa.race && fa.shots.total - fb.shots.total >= 5) top.push({ w: 0, th: 'other', t: `Yes, it is riskier: ${fa.shots.total} of 36 rolls can hit you, against ${fb.shots.total}. ${top.length ? 'Here the gain is worth the risk.' : 'But the position it gives you is better when they miss.'}` });
    if (!top.length) top.push({ w: 0, th: 'other', t: 'No single thing decides it. Played out against every roll, this move simply leaves you a bit better placed.' });
    return top;
  }
  function chances(A, B) {
    if (!A.o || !B.o) return '';
    const a = Math.round(A.o[0] * 100), b = Math.round(B.o[0] * 100);
    if (a > b) return `You win about ${a}% of games after the better move and ${b}% after yours.`;
    const dl = Math.round((B.o[2] - A.o[2]) * 100), dw = Math.round((A.o[1] - B.o[1]) * 100);
    if (dl >= 1 && dl >= dw) return `Your chance to win is about the same (${a}%), but you lose by mars ${dl}% more often after yours.`;
    if (dw >= 1) return `Your chance to win is about the same (${a}%), but the better move wins by mars ${dw}% more often.`;
    return `Both win about ${a}% of games, so this one is close.`;
  }
  return { grade, reasons, chances, THEMES, NUDGE, escapes, pct };
})();
if (typeof module !== 'undefined') module.exports = COACH;
