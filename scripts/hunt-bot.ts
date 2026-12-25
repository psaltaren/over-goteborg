// Someone who plays the night of the hunt by themselves, run in the page: walks to the goal, strikes whoever comes near,
// shoots who does not and tears loose when held. `__play(seconds)` plays on and tells where it stands. Used by
// `hunt-night.ts` and `hunt-long.ts`. `window.__style`, set first: `poor` is late to everything and aims badly, `runs`
// keeps running past them where there is a street to run in.

export const BOT = `(() => {
  const { hunt, player, world } = __us, f = player.feet, C = player.camera;
  const b = window.__bot = { log: [], act: '', way: [], goal: '', hold: 0, press: 0, held: 0, deaths: 0, t: 0, least: 100, off: 0, falls: [], pains: {}, was: null, stuck: 0, most: 0 };
  const turn = (x, z) => { player.yaw = Math.atan2(-(x - f.x), -(z - f.z)); };
  const style = window.__style ?? 'good', late = () => style === 'poor' && Math.random() < 0.55;
  // What it costs, by what it was, and where one fell.
  const hurt = hunt.body.hurt.bind(hunt.body);
  hunt.body.hurt = (much, why) => { const was = hunt.body.health, end = hurt(much, why); b.pains[why] = Math.round((b.pains[why] ?? 0) + was - hunt.body.health); if (end && was > 0) b.falls.push([hunt.night?.act + (hunt.night?.wave || ''), why, Math.round(b.t)]); return end; };
  window.__play = (seconds) => {
    for (let i = 0; i < seconds * 10; i++) {
      b.t += 0.1;
      const n = hunt.night, h = hunt.horde;
      if (!n) break;
      if (n.act !== b.act) { b.act = n.act; b.log.push(n.act + (n.wave || '') + ' ' + Math.round(b.t) + 's hp' + Math.round(hunt.body.health) + ' dead' + h.killed); }
      b.least = Math.min(b.least, hunt.body.health);
      b.most = Math.max(b.most, h.up.length);
      for (const d of h.all) if (!d.doll && !(hunt.inside ? hunt.hall : hunt.ground).open(d.walker.x, d.walker.z)) b.off++;
      if (hunt.panel.asking || !player.enabled || hunt.body.down || hunt.waking) { player.setTouchMovement(0, 0); hunt.arms.release(); hunt.aimKey = false; __us.step(0.1, 30); if (hunt.panel.asking || hunt.waking) break; continue; }
      if (hunt.hands.size) { player.setTouchMovement(0, 0); if (++b.press % 2 && !late()) hunt.attack(); __us.step(0.1, 30); b.held++; continue; }
      // Taken by the arm by the police, who miss their pistol: jerk loose.
      if (hunt.cuffs) { player.setTouchMovement(0, 0); hunt.arms.release(); if (++b.press % 2) hunt.punch(); __us.step(0.1, 30); b.cuffed = (b.cuffed ?? 0) + 1; continue; }
      // The last call: left ringing, and out through the doors.
      if (n.act === 'answer' || n.act === 'over') { player.setTouchMovement(0, 0); break; }
      if (n.mira === 'called' && hunt.miraHere) { hunt.use(); b.freed = (b.freed ?? 0) + 1; }
      const near = h.up.map((d) => { const p = d.doll ? d.doll.points[4] : d.person.root.position; return { d, x: p.x, z: p.z, far: Math.hypot(p.x - f.x, p.z - f.z) }; }).sort((a, c) => a.far - c.far)[0];
      const gun = hunt.arms.gun, to = hunt.target;
      // Too many near: a telephone thrown behind one, and on.
      if (hunt.phones && n.act !== 'strike' && h.up.filter((d) => !d.doll && d.distance(f) < 10).length > 2 && !h.lures.length) { const y = player.yaw; player.yaw += Math.PI; player.pitch = 0.2; hunt.toss(); player.yaw = y; player.pitch = 0; b.tossed = (b.tossed ?? 0) + 1; }
      const passes = style === 'runs' && !hunt.inside && n.act !== 'first';
      if (late()) { player.setTouchMovement(0, 0); __us.step(0.1, 30); continue; }
      if (near && near.far < 2.1 && !passes) {
        hunt.aimKey = false;
        turn(near.x, near.z);
        player.pitch = near.d.doll || near.d.crawling ? -0.7 : 0;
        // Back a little, and strike.
        player.setTouchMovement(near.far < 1 ? -0.7 : near.far > 1.5 ? 0.6 : 0, 0);
        if (hunt.arms.busy) { if (++b.hold > (b.heavy ? 4 : 0)) hunt.arms.release(); } else { b.hold = 0; b.heavy = b.press++ % 4 === 0; hunt.attack(); }
        __us.step(0.1, 30);
        continue;
      }
      hunt.arms.release();
      if (!passes && near && near.far < 11 && gun.owned && gun.loaded + gun.spare > 0 && n.called && hunt.sight(C.position, near.d.person.bones.get('head').getWorldPosition(f.clone())) > 0.98 && !near.d.doll) {
        player.setTouchMovement(0, 0); hunt.aimKey = true;
        for (let k = 0; k < 3; k++) { const p = near.d.person.bones.get('head').getWorldPosition(f.clone()), v = p.sub(C.position); v.y += 0.05; player.yaw = Math.atan2(-v.x, -v.z); player.pitch = Math.atan2(v.y, Math.hypot(v.x, v.z)); if (style === 'poor') { player.yaw += (Math.random() - 0.5) * 0.12; player.pitch += (Math.random() - 0.5) * 0.08; } __us.step(1 / 30, 30); }
        if (hunt.arms.aim > 0.9 && gun.spread < 0.012) hunt.shoot();
        if (!gun.loaded) hunt.reload();
        continue;
      }
      hunt.aimKey = false; player.pitch = 0;
      let goal = n.act === 'strike' ? [57.05, -4] : to;
      if (n.act === 'brunn' && hunt.gunHere) { hunt.use(); __us.step(0.1, 30); continue; }
      if (n.act === 'strike' && Math.hypot(goal[0] - f.x, goal[1] - f.z) < 0.7) { player.setTouchMovement(0, 0); player.yaw = -Math.PI / 2; if (hunt.arms.busy) hunt.arms.release(); else hunt.attack(); __us.step(0.1, 30); continue; }
      if (!goal) { player.setTouchMovement(0, 0); if (near) turn(near.x, near.z); __us.step(0.1, 30); continue; }
      const key = goal.map(Math.round).join() , ground = hunt.floor;
      const slow = b.was && Math.hypot(f.x - b.was[0], f.z - b.was[1]) < 0.05;
      b.stuck = slow ? b.stuck + 1 : 0;
      if (b.goal !== key || !b.way.length || b.stuck > 8) { b.goal = key; b.way = ground.path(f.x, f.z, goal[0], goal[1], 2) ?? []; if (b.stuck > 25) { player.yaw += 2; b.stuck = 9; player.setTouchMovement(1, 0); __us.step(0.5, 30); } }
      while (b.way.length > 1 && Math.hypot(b.way[0][0] - f.x, b.way[0][1] - f.z) < 0.9) b.way.shift();
      const w = Math.hypot(goal[0] - f.x, goal[1] - f.z) < 5 && ground.clear(f.x, f.z, goal[0], goal[1]) ? goal : b.way[0] ?? goal;
      turn(w[0], w[1]);
      player.setTouchMovement(1, 0); player.setTouchRunning(n.act !== 'strike');
      b.was = [f.x, f.z];
      __us.step(0.1, 30);
    }
    const n = hunt.night;
    return { act: n?.act, wave: n?.wave, left: n?.left, at: [Math.round(f.x), +f.y.toFixed(1), Math.round(f.z)], hp: Math.round(hunt.body.health), killed: hunt.horde.killed, up: hunt.horde.up.length, under: world.under, inside: hunt.inside, asking: hunt.panel.asking, rings: n?.act === 'answer', ammo: hunt.arms.gun.loaded + hunt.arms.gun.spare, deaths: n?.deaths, off: b.off };
  };
})()`;
