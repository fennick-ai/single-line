/* Single Line — simulation core. No DOM. Works in browser (window.SL) and node. */
(function (root) {
  const W = 1300, ZW = 120, ACC = 9, DEC = 12, CAR = 20, DWELL = 6, GAP = 30, FOLLOW = 14;
  const TYPES = {
    E: { name: 'Express', v: 40, cars: 3, col: '#ef5b4d', lc: '#ffb0a6' },
    S: { name: 'Stopper', v: 26, cars: 3, col: '#4aa8e8', lc: '#a9dcff' },
    F: { name: 'Freight', v: 16, cars: 4, col: '#a79b84', lc: '#d6cbb4' },
  };
  const brake = (d) => Math.sqrt(2 * DEC * Math.max(0, d));
  const entryP = (z, dir) => (dir > 0 ? z.a : -z.b);
  const exitP = (z, dir) => (dir > 0 ? z.b : -z.a);
  const platP = (z, dir) => entryP(z, dir) + ZW * 0.72;

  function layout(level) {
    const n = level.stations.length;
    const zones = level.stations.map((s, i) => {
      let a;
      if (i === 0) a = 0;
      else if (i === n - 1) a = W - ZW;
      else a = Math.round(s.at * W - ZW / 2);
      return { i, a, b: a + ZW, name: s.n, loop: !!s.loop };
    });
    return zones;
  }

  function planTrain(zones, tr) {
    // ideal unobstructed path: [[t,x],...]
    const o = tr.o, d = tr.d, dir = tr.dir, v = TYPES[tr.type].v;
    const pts = [];
    let t = tr.dep, x = (zones[o].a + zones[o].b) / 2;
    pts.push([t, x]);
    t += DWELL * 0.5; pts.push([t, x]);
    for (let j = o + dir; ; j += dir) {
      const cx = (zones[j].a + zones[j].b) / 2;
      t += Math.abs(cx - x) / v + 4; x = cx; pts.push([t, x]);
      if (j === d) break;
      if (tr.stops.has(j)) { t += DWELL; pts.push([t, x]); }
    }
    return pts;
  }

  function makeSim(level) {
    const zones = layout(level);
    const n = zones.length;
    const sim = {
      level, zones, t: 0, msgs: [], done: false, result: null,
      zoneRes: zones.map(() => [null, null]),
      secRes: Array.from({ length: n - 1 }, () => ({ dir: 0, list: [] })),
      trains: [], events: (level.events || []).map((e) => ({ ...e, fired: false, endT: 0 })),
    };
    level.trains.forEach((def, idx) => {
      const dir = def.d > 0 ? 1 : -1;
      const o = dir > 0 ? 0 : n - 1, d = dir > 0 ? n - 1 : 0;
      const stops = new Set();
      if (def.stops === 'all' || (def.stops === undefined && def.t === 'S'))
        for (let j = 0; j < n; j++) stops.add(j);
      else if (Array.isArray(def.stops)) def.stops.forEach((j) => stops.add(j));
      const tr = {
        id: idx, name: def.name || (def.t + (dir > 0 ? 'E' : 'W') + String(idx + 1).padStart(2, '0')),
        type: def.t, dir, o, d, dep: def.dep, stops, state: 'queue', p: 0, v: 0, len: TYPES[def.t].cars * CAR,
        tr: {}, order: null, exitOK: false, sec: null, gates: [], gi: 0, dwell: 0, atPlat: false,
        fin: null, late: 0, pts: 0, hist: [], brokenUntil: 0,
      };
      const plan = planTrain(zones, tr);
      tr.plan = plan;
      const arr = plan[plan.length - 1][0];
      tr.due = Math.round(arr + (arr - tr.dep) * 0.25 + 25);
      // gates
      for (let j = o; ; j += dir) {
        const z = zones[j];
        if (j !== o) tr.gates.push({ type: 'entry', z: j, p: entryP(z, dir) - 3, open: false });
        if (j === o || j === d || tr.stops.has(j)) tr.gates.push({ type: 'plat', z: j, p: platP(z, dir) });
        if (j !== d) tr.gates.push({ type: 'exit', z: j, p: exitP(z, dir) - 2, open: false });
        if (j === d) break;
      }
      sim.trains.push(tr);
    });
    sim.tmax = Math.max(...sim.trains.map((t) => t.due)) + 240;
    sim.maxScore = sim.trains.length * 100;
    sim.score = 0;
    return sim;
  }

  const msg = (sim, text, kind) => sim.msgs.push({ t: sim.t, text, kind: kind || 'info' });
  const active = (tr) => tr.state === 'run';
  const x_of = (tr) => tr.dir * tr.p;

  function trySpawn(sim, tr) {
    const z = sim.zones[tr.o];
    let t = -1;
    if (!sim.zoneRes[tr.o][0]) t = 0;
    else if (z.loop && !sim.zoneRes[tr.o][1]) t = 1;
    if (t < 0) return;
    sim.zoneRes[tr.o][t] = tr;
    tr.tr[tr.o] = t;
    tr.p = platP(z, tr.dir); tr.v = 0; tr.state = 'run';
    tr.atPlat = true; tr.dwell = 0;
    msg(sim, `${tr.name} (${TYPES[tr.type].name}) is waiting at ${z.name} for ${fmt(tr.dep)}`, 'info');
  }

  function fmt(t) {
    t = Math.round(t); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  }

  function secOK(sim, tr, g) {
    const k = tr.dir > 0 ? g.z : g.z - 1;
    const r = sim.secRes[k];
    if (r.list.length === 0) return true;
    if (r.dir !== tr.dir) return false;
    const ex = exitP(sim.zones[g.z], tr.dir);
    for (const J of r.list) if (J !== tr && J.p - J.len - ex < GAP) return false;
    return true;
  }

  function tryLatch(sim, tr, g) {
    if (g.type === 'entry') {
      if (tr.order == null) return false;
      const z = sim.zones[g.z];
      if (tr.order === 1 && !z.loop) { tr.order = null; return false; }
      if (sim.zoneRes[g.z][tr.order]) return false;
      sim.zoneRes[g.z][tr.order] = tr;
      tr.tr[g.z] = tr.order;
      tr.exitOK = tr.order === 0;
      tr.order = null;
      return true;
    }
    if (!tr.exitOK) return false;
    if (!secOK(sim, tr, g)) return false;
    const k = tr.dir > 0 ? g.z : g.z - 1;
    const r = sim.secRes[k];
    r.dir = tr.dir; r.list.push(tr); tr.sec = k;
    tr.exitOK = false;
    return true;
  }

  function releaseAll(sim, tr) {
    for (const row of sim.zoneRes) for (let t = 0; t < 2; t++) if (row[t] === tr) row[t] = null;
    if (tr.sec != null) {
      const r = sim.secRes[tr.sec];
      r.list = r.list.filter((q) => q !== tr);
      if (!r.list.length) r.dir = 0;
      tr.sec = null;
    }
  }

  function step(sim, dt) {
    if (sim.done) return;
    sim.t += dt;
    // events
    for (const e of sim.events) {
      if (e.fired) continue;
      if (sim.t >= e.at) {
        const tr = sim.trains[e.ti];
        if (active(tr)) {
          e.fired = true; tr.brokenUntil = sim.t + e.dur;
          msg(sim, `${tr.name} has failed and cannot move for about ${e.dur} seconds!`, 'bad');
        }
      }
    }
    for (const tr of sim.trains) {
      if (tr.state === 'queue' && sim.t >= tr.dep - 15) trySpawn(sim, tr);
      if (tr.state !== 'run') continue;
      const T = TYPES[tr.type];
      let limit = T.v;
      const broken = sim.t < tr.brokenUntil;
      if (broken) limit = 0;
      const g = tr.gates[tr.gi];
      let hard = false;
      if (g) {
        const d = g.p - tr.p;
        if (g.type === 'plat') {
          hard = true;
          limit = Math.min(limit, brake(d));
          if (d < 0.6 && tr.v < 0.5) {
            tr.atPlat = true; tr.dwell += dt;
            if (tr.gi === tr.gates.length - 1) {
              if (tr.dwell >= 4) { finish(sim, tr); continue; }
            } else if (tr.gi === 0) {
              if (sim.t >= tr.dep) { tr.gi++; tr.atPlat = false; }
            } else if (tr.dwell >= DWELL) { tr.gi++; tr.atPlat = false; tr.dwell = 0; }
          }
        } else {
          if (!g.open) {
            const bd = (tr.v * tr.v) / (2 * DEC) + 8 + tr.v * dt;
            if (d <= bd && tryLatch(sim, tr, g)) g.open = true;
            if (!g.open) { hard = true; limit = Math.min(limit, brake(d)); }
          }
          if (g.open && tr.p > g.p + 0.01) { tr.gi++; }
        }
      }
      // leader in same section
      if (tr.sec != null) {
        let best = null;
        for (const J of sim.secRes[tr.sec].list) if (J !== tr && J.p - J.len > tr.p - 0.5 && (!best || J.p < best.p)) best = J;
        if (best) limit = Math.min(limit, brake(best.p - best.len - tr.p - FOLLOW));
      }
      if (tr.v > limit) tr.v = Math.max(limit, tr.v - DEC * 1.6 * dt);
      else tr.v = Math.min(limit, tr.v + ACC * dt);
      tr.p += tr.v * dt;
      if (hard && g) {
        if (tr.p > g.p) { tr.p = g.p; tr.v = 0; }
        else if (g.p - tr.p < 0.35 && tr.v < 0.6) { tr.p = g.p; tr.v = 0; }
      }
      // releases
      for (let j = 0; j < sim.zones.length; j++) {
        for (let t = 0; t < 2; t++) {
          if (sim.zoneRes[j][t] === tr && j !== tr.d && tr.p - tr.len >= exitP(sim.zones[j], tr.dir)) sim.zoneRes[j][t] = null;
        }
      }
      if (tr.sec != null) {
        const nz = sim.zones[tr.sec + (tr.dir > 0 ? 1 : 0)];
        if (tr.p - tr.len >= entryP(nz, tr.dir)) {
          const r = sim.secRes[tr.sec];
          r.list = r.list.filter((q) => q !== tr);
          if (!r.list.length) r.dir = 0;
          tr.sec = null;
        }
      }
      // history
      const last = tr.hist[tr.hist.length - 1];
      if (!last || sim.t - last[0] >= 1) tr.hist.push([sim.t, x_of(tr)]);
    }
    // idle detection
    let moving = false, pending = false;
    for (const tr of sim.trains) {
      if (tr.state === 'queue' && tr.dep > sim.t) pending = true;
      if (tr.state !== 'run') continue;
      if (tr.v > 0.1) moving = true;
      if (sim.t < tr.brokenUntil) pending = true;
      if (tr.gi === 0 && sim.t < tr.dep) pending = true;
      if (tr.atPlat && tr.v < 0.5 && tr.gi > 0 && tr.gi < tr.gates.length - 1 && tr.dwell < DWELL) pending = true;
    }
    sim.idle = (!moving && !pending) ? (sim.idle || 0) + dt : 0;
    if (sim.idle > 20 && !sim.idleWarned) { sim.idleWarned = true; msg(sim, 'Nothing is moving. Check your orders — or restart if the line is gridlocked.', 'warn'); }
    if (sim.idle === 0) sim.idleWarned = false;
    // end of level
    const left = sim.trains.filter((t) => t.state !== 'done').length;
    if (left === 0 || sim.t > sim.tmax) endLevel(sim);
  }

  function finish(sim, tr) {
    tr.state = 'done'; tr.fin = sim.t;
    tr.late = Math.max(0, sim.t - tr.due);
    tr.pts = Math.max(0, Math.round(100 - tr.late * 1.5));
    sim.score += tr.pts;
    tr.hist.push([sim.t, x_of(tr)]);
    releaseAll(sim, tr);
    msg(sim, tr.late < 1 ? `${tr.name} arrived on time at ${sim.zones[tr.d].name}  +${tr.pts}` : `${tr.name} arrived ${Math.round(tr.late)}s late at ${sim.zones[tr.d].name}  +${tr.pts}`, tr.late < 1 ? 'good' : 'warn');
    tr.finished = true;
  }

  function endLevel(sim) {
    sim.done = true;
    const frac = sim.score / sim.maxScore;
    const unfinished = sim.trains.filter((t) => t.state !== 'done').length;
    sim.result = { score: sim.score, max: sim.maxScore, frac, stars: unfinished ? 0 : frac >= 0.85 ? 3 : frac >= 0.6 ? 2 : 1, unfinished };
  }

  // player commands -------------------------------------------------
  function nextGate(tr) { return tr.gates[tr.gi]; }
  function command(sim, tr, cmd) {
    if (tr.state !== 'run') return 'Train not on the line';
    const g = nextGate(tr);
    if (cmd === 'main' || cmd === 'loop') {
      if (g && g.type === 'entry' && g.open) return 'Already cleared into the station';
      if (!g || g.type !== 'entry') {
        // allow when next entry is further along (still in a zone, preorder) -- store for next entry
        const ge = tr.gates.slice(tr.gi).find((q) => q.type === 'entry');
        if (!ge) return 'No station ahead';
        if (cmd === 'loop' && !sim.zones[ge.z].loop) return `${sim.zones[ge.z].name} has no loop`;
        tr.order = cmd === 'main' ? 0 : 1; return null;
      }
      if (cmd === 'loop' && !sim.zones[g.z].loop) return `${sim.zones[g.z].name} has no loop`;
      tr.order = cmd === 'main' ? 0 : 1; return null;
    }
    if (cmd === 'release') { tr.exitOK = true; return null; }
    if (cmd === 'hold') { tr.order = null; tr.exitOK = false; return null; }
    return null;
  }

  function status(sim, tr) {
    if (tr.state === 'queue') return `due to depart ${fmt(tr.dep)}`;
    if (tr.state === 'done') return `arrived ${fmt(tr.fin)}`;
    if (sim.t < tr.brokenUntil) return 'FAILED — blocking the line';
    const g = tr.gates[tr.gi]; if (!g) return 'running';
    const zn = sim.zones[g.z].name;
    if (g.type === 'plat') {
      if (tr.gi === tr.gates.length - 1) return tr.v < 1 ? `unloading at ${zn}` : `arriving at ${zn}`;
      if (tr.gi === 0) return sim.t < tr.dep ? `waiting for departure time ${fmt(tr.dep)}` : 'ready';
      return tr.v < 1 ? `at ${zn} platform` : `approaching ${zn} platform`;
    }
    if (g.type === 'entry') {
      if (g.open) return `entering ${zn}`;
      if (tr.v < 1 && tr.order == null) return `at ${zn} home signal — needs a route`;
      if (tr.order != null) return `routed to ${tr.order ? 'loop' : 'main'} at ${zn}${tr.v < 1 ? ' (waiting for track)' : ''}`;
      return `approaching ${zn}, no route set`;
    }
    if (g.open) return 'running';
    if (!tr.exitOK) return tr.v < 1 ? `held at ${zn} exit signal` : `will hold at ${zn} exit`;
    return tr.v < 1 ? `waiting for clear line out of ${zn}` : `leaving ${zn}`;
  }
  // does this train need a decision from the player right now?
  function needsOrder(sim, tr) {
    if (tr.state !== 'run' || tr.v > 1) return false;
    if (sim.t < tr.brokenUntil) return false;
    const g = tr.gates[tr.gi]; if (!g) return false;
    if (g.type === 'entry') return tr.order == null;
    if (g.type === 'exit') return !tr.exitOK && !g.open;
    if (g.type === 'plat' && tr.gi === 0) return !tr.exitOK && sim.t >= tr.dep - 5;
    return false;
  }

  const API = { W, ZW, CAR, TYPES, makeSim, step, command, status, needsOrder, fmt, platP, entryP, exitP, DWELL };
  if (typeof module !== 'undefined') module.exports = API; else root.SL = API;
})(typeof window !== 'undefined' ? window : globalThis);
