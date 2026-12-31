// Online games. Two phones talk through free public relays (MQTT over a secure web socket).
// Everything is encrypted with a key made from the game code, so the relays only pass on scrambled data.
var NET = (() => {
  const RELAYS = window.SHESH_RELAYS || [['wss://broker.hivemq.com:8884/mqtt'], ['wss://public.cloud.shiftr.io:443/', 'public'], ['wss://broker.emqx.io:8084/mqtt']]; // address, and the public login where one is asked for. The first two also keep the last move for a friend who is offline
  const AB = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', enc = new TextEncoder(), dec = new TextDecoder(), NONE = new Uint8Array(0);
  const newCode = () => { let s = ''; while (s.length < 8) { const x = crypto.getRandomValues(new Uint8Array(1))[0]; if (x < 248) s += AB[x % 31]; } return s; };
  const tidy = s => { const c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === 8 && [...c].every(x => AB.includes(x)) ? c : null; };
  const show = c => c.slice(0, 4) + '-' + c.slice(4);
  const join = (...a) => { const r = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of a) { r.set(x, o); o += x.length; } return r; };

  async function keys(code) {
    const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('shesh-besh table'), iterations: 150000 }, base, 384));
    return { topic: 'sheshbesh/' + [...bits.slice(0, 16)].map(x => x.toString(16).padStart(2, '0')).join(''), key: await crypto.subtle.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']) };
  }

  // ---- one relay ----
  const str = s => { const b = enc.encode(s); return join([b.length >> 8, b.length & 255], b); };
  const pack = (head, ...parts) => { const body = join(...parts), l = []; let n = body.length; do { let x = n % 128; n = Math.floor(n / 128); if (n) x |= 128; l.push(x); } while (n); return join([head], l, body); };
  function relay([url, login], topics, on) {
    let ws = null, up = false, dead = false, tries = 0, buf = NONE, timer = 0, heard = 0;
    const lost = w => { if (w !== ws) return; ws = null; const was = up; up = false; if (was) on.net(); if (!dead) { clearTimeout(timer); timer = setTimeout(open, Math.min(15000, 800 * 2 ** tries++)); } };
    function open() {
      if (dead || ws) return; clearTimeout(timer); buf = NONE; let w;
      try { w = ws = new WebSocket(url, 'mqtt'); } catch (e) { ws = {}; lost(ws); return; }
      w.binaryType = 'arraybuffer'; setTimeout(() => { if (w === ws && !up) { try { w.close(); } catch (e) {} lost(w); } }, 12000);
      w.onopen = () => w.send(pack(0x10, str('MQTT'), [4, login ? 0xC2 : 2, 0, 60], str('sb' + newCode() + newCode()), ...(login ? [str(login), str(login)] : [])));
      w.onerror = w.onclose = () => lost(w);
      w.onmessage = m => {
        if (w !== ws) return; heard = Date.now(); buf = join(buf, new Uint8Array(m.data));
        for (;;) {
          let n = 0, mul = 1, i = 1, ok = false; while (i < buf.length && i < 5) { const x = buf[i++]; n += (x & 127) * mul; mul *= 128; if (!(x & 128)) { ok = true; break; } }
          if (!ok || buf.length < i + n) break;
          const head = buf[0], body = buf.slice(i, i + n); buf = buf.slice(i + n);
          if (head >> 4 === 2) { if (body[1]) { w.close(); return; } up = true; tries = 0; w.send(pack(0x82, [0, 1], ...topics.flatMap(t => [str(t), [0]]))); on.net(); on.up(api); }
          else if (head >> 4 === 3) { const tl = body[0] << 8 | body[1], t = dec.decode(body.slice(2, 2 + tl)); on.msg(t, body.slice(2 + tl + (head & 6 ? 2 : 0)), api); }
        }
      };
    }
    const beat = setInterval(() => { if (!up) return; if (Date.now() - heard > 70000) { const w = ws; try { w.close(); } catch (e) {} lost(w); } else try { ws.send(new Uint8Array([0xC0, 0])); } catch (e) {} }, 25000);
    const api = {
      v: 0, get up() { return up; },
      send(topic, bytes, keep) { if (up) try { ws.send(pack(0x30 | (keep ? 1 : 0), str(topic), bytes)); } catch (e) {} },
      kick() { tries = 0; if (up && Date.now() - heard < 15000) return; const w = ws; ws = null; if (w) { w.onclose = w.onerror = w.onmessage = null; try { w.close(); } catch (e) {} } up = false; on.net(); open(); },
      close() { dead = true; clearInterval(beat); clearTimeout(timer); const w = ws; ws = null; up = false; if (w) setTimeout(() => { try { w.close(); } catch (e) {} }, 300); }
    };
    open(); return api;
  }

  // ---- a table: the newest game state is kept on every relay, so a sleeping phone catches up when it wakes ----
  async function table(code, h) { // h: mine() state or null, got(state), seen(ping), net(count)
    const { topic, key } = await keys(code), S = topic + '/s', T = topic + '/p'; let line = Promise.resolve(), closed = false;
    const seal = async o => { const iv = crypto.getRandomValues(new Uint8Array(12)); return join(iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(o))))); };
    const unseal = async b => JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12))));
    const say = (t, o, keep, only) => { line = line.then(async () => { const x = await seal(o); for (const r of only ? [only] : rs) r.send(t, x, keep); }).catch(() => {}); return line; };
    const on = {
      net: () => { if (!closed) h.net(rs.filter(r => r.up).length); },
      up: r => { r.v = 0; h.hello(); setTimeout(() => { const m = h.mine(); if (!closed && m && m.v > r.v) say(S, m, true, r); }, h.fresh() ? 0 : 1200); }, // a brand new game is saved at once, an older one first looks for news
      msg: async (t, b, r) => { if (!b.length) return; let o; try { o = await unseal(b); } catch (e) { return; } if (closed || !o) return; if (t === S) { r.v = Math.max(r.v, o.v | 0); h.got(o); } else h.seen(o); }
    };
    const rs = []; for (const u of RELAYS) rs.push(relay([].concat(u), [S, T], on));
    return {
      put: o => say(S, o, true), ping: o => say(T, o, false), wipe() { line = line.then(() => rs.forEach(r => r.send(S, NONE, true))); },
      kick: () => rs.forEach(r => r.kick()), close() { line.then(() => { closed = true; rs.forEach(r => r.close()); }); }
    };
  }
  return { newCode, tidy, show, table };
})();
