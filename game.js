const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let myRole = '';
let gameState = 'WAITING';
let hasLoot = false;
let hackerRam = 100;
let pings = [];
let joyVec = { x: 0, y: 0 };
let isInteracting = false;

let agent = { x: 75, y: 270, targetX: 75, targetY: 270, r: 13, speed: 2.8 };
let exitZone = { x: 20, y: 210, w: 65, h: 120 };
let vault = { x: 865, y: 245, w: 45, h: 50, progress: 0, opened: false };

let walls = [];
let doors = [];
let cameras = [];
let lasers = [];
let guards = [];

const lobbyScreen = document.getElementById('lobby-screen');
const gameScreen = document.getElementById('game-screen');
const statusEl = document.getElementById('status-msg');
const objEl = document.getElementById('hud-objective');
const partnerDot = document.getElementById('hud-partner');

document.getElementById('gen-code-btn').onclick = () => {
  document.getElementById('room-input').value = Math.floor(1000 + Math.random() * 9000);
};

document.getElementById('btn-join-agent').onclick = () => startSession('AGENT');
document.getElementById('btn-join-hacker').onclick = () => startSession('HACKER');
document.getElementById('restart-btn').onclick = () => {
  resetLevel();
  Network.send({ type: 'RESTART' });
};

function startSession(role) {
  const code = document.getElementById('room-input').value.trim();
  if (code.length < 3) {
    statusEl.innerText = 'Zadajte aspoň 3-miestny kód miestnosti!';
    return;
  }

  myRole = role;
  statusEl.innerText = 'Pripájam sa cez Supabase...';

  Network.connect(
    code,
    role,
    handleNetworkEvent,
    (isPartnerOnline) => {
      partnerDot.className = isPartnerOnline ? 'partner-status online' : 'partner-status offline';
      partnerDot.innerText = isPartnerOnline ? '● Spoluhráč online' : '● Čakám na partnera';
      if (isPartnerOnline && gameState === 'WAITING') {
        gameState = 'PLAYING';
        objEl.innerText = 'Cieľ: Otvor zlatý trezor';
        objEl.style.color = '#e6edf3';
      } else if (!isPartnerOnline && gameState === 'PLAYING') {
        gameState = 'WAITING';
        objEl.innerText = 'PAUZA: Spoluhráč sa odpojil...';
        objEl.style.color = '#d29922';
      }
    }
  );

  lobbyScreen.classList.add('hidden');
  gameScreen.classList.remove('hidden');

  const roleBadge = document.getElementById('hud-role');
  roleBadge.innerText = myRole;
  roleBadge.style.background = myRole === 'AGENT' ? '#2ea043' : '#00d2e6';
  roleBadge.style.color = myRole === 'AGENT' ? '#fff' : '#070a0f';

  if (myRole === 'AGENT') {
    document.getElementById('agent-controls').classList.remove('hidden');
  } else {
    document.getElementById('ram-container').classList.remove('hidden');
  }

  resetLevel();
  requestAnimationFrame(gameLoop);
}

function resetLevel() {
  gameState = Network.partnerOnline ? 'PLAYING' : 'WAITING';
  hasLoot = false;
  hackerRam = 100;
  pings = [];
  document.getElementById('end-overlay').classList.add('hidden');
  objEl.innerText = Network.partnerOnline ? 'Cieľ: Otvor zlatý trezor' : 'Čakám na spoluhráča...';
  objEl.style.color = '#e6edf3';

  agent = { x: 75, y: 270, targetX: 75, targetY: 270, r: 13, speed: 2.8 };
  vault = { x: 865, y: 245, w: 45, h: 50, progress: 0, opened: false };

  walls = [
    { x: 0, y: 0, w: 960, h: 20 }, { x: 0, y: 520, w: 960, h: 20 },
    { x: 0, y: 0, w: 20, h: 540 }, { x: 940, y: 0, w: 20, h: 540 },
    { x: 240, y: 20, w: 20, h: 170 }, { x: 240, y: 280, w: 20, h: 240 },
    { x: 490, y: 120, w: 20, h: 300 },
    { x: 730, y: 20, w: 20, h: 190 }, { x: 730, y: 300, w: 20, h: 220 }
  ];

  doors = [
    { id: 0, x: 240, y: 190, w: 20, h: 90, open: false },
    { id: 1, x: 490, y: 20, w: 20, h: 100, open: true },
    { id: 2, x: 490, y: 420, w: 20, h: 100, open: false },
    { id: 3, x: 730, y: 210, w: 20, h: 90, open: false }
  ];

  cameras = [
    { id: 0, x: 265, y: 40, angle: 0.6, minA: 0.2, maxA: 1.35, dir: 1, speed: 0.012, range: 175, disabledTimer: 0 },
    { id: 1, x: 725, y: 500, angle: -2.2, minA: -2.9, maxA: -1.65, dir: 1, speed: 0.015, range: 185, disabledTimer: 0 }
  ];

  lasers = [
    { id: 0, x: 510, y: 267, w: 220, h: 6, disabledTimer: 0 }
  ];

  guards = [
    { id: 0, x: 365, y: 95, targetX: 365, targetY: 95, r: 14, speed: 1.6, angle: Math.PI / 2, waypoints: [{ x: 365, y: 95 }, { x: 365, y: 445 }], currentWp: 1, distractTarget: null, distractTimer: 0, viewDist: 145 },
    { id: 1, x: 620, y: 445, targetX: 620, targetY: 445, r: 14, speed: 1.7, angle: -Math.PI / 2, waypoints: [{ x: 620, y: 445 }, { x: 620, y: 85 }], currentWp: 1, distractTarget: null, distractTimer: 0, viewDist: 145 }
  ];
}

function handleNetworkEvent(data) {
  if (data.type === 'STATE_SYNC' && myRole === 'HACKER') {
    agent.targetX = data.ax;
    agent.targetY = data.ay;
    vault.progress = data.vp;
    vault.opened = data.vo;
    hasLoot = data.loot;
    if (hasLoot) {
      objEl.innerText = 'UTEČTE DO ZELENEJ ZÓNY VĽAVO!';
      objEl.style.color = '#3fb950';
    }
    data.guards.forEach((sg, idx) => {
      if (guards[idx]) {
        guards[idx].targetX = sg.x;
        guards[idx].targetY = sg.y;
        guards[idx].angle = sg.a;
        guards[idx].distracted = sg.d;
      }
    });
  } else if (data.type === 'DOOR_TOGGLE') {
    doors[data.id].open = data.open;
  } else if (data.type === 'DISABLE_CAM') {
    cameras[data.id].disabledTimer = 300;
  } else if (data.type === 'DISABLE_LASER') {
    lasers[data.id].disabledTimer = 300;
  } else if (data.type === 'PING') {
    spawnPing(data.x, data.y);
  } else if (data.type === 'END_GAME') {
    showEndModal(data.state, data.reason);
  } else if (data.type === 'RESTART') {
    resetLevel();
  }
}

function showEndModal(state, reason) {
  gameState = state;
  document.getElementById('end-overlay').classList.remove('hidden');
  const title = document.getElementById('end-title');
  title.innerText = state === 'WON' ? 'LÚPEŽ ÚSPEŠNÁ!' : 'ALARM SPUSTENÝ!';
  title.style.color = state === 'WON' ? '#3fb950' : '#f85149';
  document.getElementById('end-reason').innerText = reason;
}
const joyBase = document.getElementById('joystick-zone');
const joyStick = document.getElementById('joystick-knob');

joyBase.addEventListener('touchstart', updateJoystick, { passive: false });
joyBase.addEventListener('touchmove', updateJoystick, { passive: false });
joyBase.addEventListener('touchend', () => {
  joyVec = { x: 0, y: 0 };
  joyStick.style.transform = 'translate(0px, 0px)';
});

function updateJoystick(e) {
  e.preventDefault();
  const touch = e.targetTouches[0];
  const rect = joyBase.getBoundingClientRect();
  let dx = touch.clientX - (rect.left + rect.width / 2);
  let dy = touch.clientY - (rect.top + rect.height / 2);
  const maxDist = 42;
  const dist = Math.hypot(dx, dy);
  if (dist > maxDist) {
    dx = (dx / dist) * maxDist;
    dy = (dy / dist) * maxDist;
  }
  joyStick.style.transform = `translate(${dx}px, ${dy}px)`;
  joyVec = { x: dx / maxDist, y: dy / maxDist };
}

const btnInteract = document.getElementById('action-btn');
btnInteract.addEventListener('touchstart', (e) => { e.preventDefault(); isInteracting = true; });
btnInteract.addEventListener('touchend', (e) => { e.preventDefault(); isInteracting = false; });

canvas.addEventListener('touchstart', handleHackerInput, { passive: false });
canvas.addEventListener('mousedown', handleHackerInput);

function handleHackerInput(e) {
  if (myRole !== 'HACKER' || gameState !== 'PLAYING') return;
  e.preventDefault();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  const rect = canvas.getBoundingClientRect();
  const mx = (clientX - rect.left) * (canvas.width / rect.width);
  const my = (clientY - rect.top) * (canvas.height / rect.height);

  for (let d of doors) {
    if (mx >= d.x - 20 && mx <= d.x + d.w + 20 && my >= d.y - 20 && my <= d.y + d.h + 20) {
      if (hackerRam >= 25) {
        hackerRam -= 25;
        d.open = !d.open;
        Network.send({ type: 'DOOR_TOGGLE', id: d.id, open: d.open });
      }
      return;
    }
  }
  for (let c of cameras) {
    if (Math.hypot(mx - c.x, my - c.y) < 36) {
      if (hackerRam >= 25 && c.disabledTimer <= 0) {
        hackerRam -= 25;
        c.disabledTimer = 300;
        Network.send({ type: 'DISABLE_CAM', id: c.id });
      }
      return;
    }
  }
  for (let l of lasers) {
    if (mx >= l.x - 15 && mx <= l.x + l.w + 15 && my >= l.y - 25 && my <= l.y + l.h + 25) {
      if (hackerRam >= 25 && l.disabledTimer <= 0) {
        hackerRam -= 25;
        l.disabledTimer = 300;
        Network.send({ type: 'DISABLE_LASER', id: l.id });
      }
      return;
    }
  }
  if (hackerRam >= 15) {
    hackerRam -= 15;
    spawnPing(mx, my);
    Network.send({ type: 'PING', x: Math.round(mx), y: Math.round(my) });
  }
}

function spawnPing(mx, my) {
  pings.push({ x: mx, y: my, r: 6, alpha: 1 });
  if (myRole === 'AGENT') {
    let closest = null, minDist = 340;
    for (let g of guards) {
      let d = Math.hypot(g.x - mx, g.y - my);
      if (d < minDist) { minDist = d; closest = g; }
    }
    if (closest) {
      closest.distractTarget = { x: mx, y: my };
      closest.distractTimer = 240;
    }
  }
}

function rectCircleColliding(c, r) {
  let dx = Math.abs(c.x - r.x - r.w / 2), dy = Math.abs(c.y - r.y - r.h / 2);
  if (dx > (r.w / 2 + c.r) || dy > (r.h / 2 + c.r)) return false;
  if (dx <= (r.w / 2) || dy <= (r.h / 2)) return true;
  return ((dx - r.w / 2) ** 2 + (dy - r.h / 2) ** 2 <= c.r ** 2);
}

function canMoveTo(nx, ny, r) {
  let obj = { x: nx, y: ny, r: r };
  for (let w of walls) if (rectCircleColliding(obj, w)) return false;
  for (let d of doors) if (!d.open && rectCircleColliding(obj, d)) return false;
  return true;
}

function hasLineOfSight(x1, y1, x2, y2) {
  const steps = 20;
  for (let i = 1; i < steps; i++) {
    let px = x1 + (x2 - x1) * (i / steps), py = y1 + (y2 - y1) * (i / steps);
    for (let w of walls) if (px >= w.x && px <= w.x + w.w && py >= w.y && py <= w.y + w.h) return false;
    for (let d of doors) if (!d.open && px >= d.x && px <= d.x + d.w && py >= d.y && py <= d.y + d.h) return false;
  }
  return true;
}

function triggerEnd(state, reason) {
  if (gameState !== 'PLAYING') return;
  showEndModal(state, reason);
  Network.send({ type: 'END_GAME', state: state, reason: reason });
}
let netTick = 0;
function update() {
  if (gameState !== 'PLAYING') return;

  if (myRole === 'HACKER') {
    hackerRam = Math.min(100, hackerRam + 0.16);
    document.getElementById('ram-fill').style.width = hackerRam + '%';

    agent.x += (agent.targetX - agent.x) * 0.25;
    agent.y += (agent.targetY - agent.y) * 0.25;
    for (let g of guards) {
      g.x += (g.targetX - g.x) * 0.25;
      g.y += (g.targetY - g.y) * 0.25;
    }
  }

  if (myRole === 'AGENT') {
    if (canMoveTo(agent.x + joyVec.x * agent.speed, agent.y, agent.r)) agent.x += joyVec.x * agent.speed;
    if (canMoveTo(agent.x, agent.y + joyVec.y * agent.speed, agent.r)) agent.y += joyVec.y * agent.speed;

    let distVault = Math.hypot(agent.x - (vault.x + vault.w / 2), agent.y - (vault.y + vault.h / 2));
    if (distVault < 55 && isInteracting && !vault.opened) {
      vault.progress += 1.3;
      if (vault.progress >= 100) {
        vault.opened = true;
        hasLoot = true;
        objEl.innerText = 'UTEČTE DO ZELENEJ ZÓNY VĽAVO!';
        objEl.style.color = '#3fb950';
      }
    }

    if (hasLoot && agent.x < exitZone.x + exitZone.w && agent.y > exitZone.y && agent.y < exitZone.y + exitZone.h) {
      triggerEnd('WON', 'Úspešne ste ukradli artefakt a unikli!');
    }

    for (let g of guards) {
      let target = g.distractTarget ? g.distractTarget : g.waypoints[g.currentWp];
      g.angle = Math.atan2(target.y - g.y, target.x - g.x);
      let vx = Math.cos(g.angle) * g.speed, vy = Math.sin(g.angle) * g.speed;

      if (canMoveTo(g.x + vx, g.y + vy, g.r)) { g.x += vx; g.y += vy; }
      else if (g.distractTarget) g.distractTarget = null;

      if (Math.hypot(target.x - g.x, target.y - g.y) < 10) {
        if (g.distractTarget) { g.distractTimer--; if (g.distractTimer <= 0) g.distractTarget = null; }
        else g.currentWp = (g.currentWp + 1) % g.waypoints.length;
      }

      let dist = Math.hypot(agent.x - g.x, agent.y - g.y);
      let diff = Math.atan2(Math.sin(Math.atan2(agent.y - g.y, agent.x - g.x) - g.angle), Math.cos(Math.atan2(agent.y - g.y, agent.x - g.x) - g.angle));
      if (dist < g.viewDist && Math.abs(diff) < 0.55 && hasLineOfSight(g.x, g.y, agent.x, agent.y)) {
        triggerEnd('LOST', 'Odhalila vás bezpečnostná stráž!');
      }
    }

    netTick++;
    if (netTick % 4 === 0) {
      Network.send({
        type: 'STATE_SYNC',
        ax: Math.round(agent.x),
        ay: Math.round(agent.y),
        vp: Math.round(vault.progress),
        vo: vault.opened,
        loot: hasLoot,
        guards: guards.map(g => ({
          x: Math.round(g.x),
          y: Math.round(g.y),
          a: Number(g.angle.toFixed(2)),
          d: Boolean(g.distractTarget)
        }))
      });
    }
  }

  for (let c of cameras) {
    if (c.disabledTimer > 0) { c.disabledTimer--; continue; }
    c.angle += c.speed * c.dir;
    if (c.angle > c.maxA || c.angle < c.minA) c.dir *= -1;

    if (myRole === 'AGENT') {
      let dist = Math.hypot(agent.x - c.x, agent.y - c.y);
      if (dist < c.range && Math.abs(Math.atan2(agent.y - c.y, agent.x - c.x) - c.angle) < 0.35 && hasLineOfSight(c.x, c.y, agent.x, agent.y)) {
        triggerEnd('LOST', 'Zachytila vás bezpečnostná kamera!');
      }
    }
  }

  for (let l of lasers) {
    if (l.disabledTimer > 0) l.disabledTimer--;
    else if (myRole === 'AGENT' && rectCircleColliding(agent, l)) {
      triggerEnd('LOST', 'Prerušili ste laserový lúč!');
    }
  }

  for (let i = pings.length - 1; i >= 0; i--) {
    pings[i].r += 1.6;
    pings[i].alpha -= 0.025;
    if (pings[i].alpha <= 0) pings.splice(i, 1);
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#131922';
  ctx.lineWidth = 1;
  for (let x = 0; x < canvas.width; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke(); }
  for (let y = 0; y < canvas.height; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke(); }

  ctx.fillStyle = hasLoot ? 'rgba(63, 185, 80, 0.25)' : 'rgba(63, 185, 80, 0.08)';
  ctx.fillRect(exitZone.x, exitZone.y, exitZone.w, exitZone.h);
  ctx.strokeStyle = '#3fb950';
  ctx.strokeRect(exitZone.x, exitZone.y, exitZone.w, exitZone.h);

  ctx.fillStyle = vault.opened ? '#263040' : '#d29922';
  ctx.fillRect(vault.x, vault.y, vault.w, vault.h);
  if (!vault.opened && vault.progress > 0) {
    ctx.fillStyle = '#3fb950';
    ctx.fillRect(vault.x, vault.y - 10, vault.w * (vault.progress / 100), 5);
  }

  ctx.fillStyle = '#263040';
  for (let w of walls) ctx.fillRect(w.x, w.y, w.w, w.h);

  for (let d of doors) {
    if (d.open) {
      ctx.strokeStyle = '#00f0ff';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(d.x, d.y, d.w, d.h);
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = '#00f0ff';
      ctx.fillRect(d.x, d.y, d.w, d.h);
    }
  }

  for (let l of lasers) {
    ctx.fillStyle = l.disabledTimer > 0 ? 'rgba(248, 81, 73, 0.15)' : '#f85149';
    ctx.fillRect(l.x, l.y, l.w, l.h);
  }

  for (let c of cameras) {
    if (c.disabledTimer <= 0) {
      ctx.fillStyle = 'rgba(248, 81, 73, 0.16)';
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.arc(c.x, c.y, c.range, c.angle - 0.35, c.angle + 0.35); ctx.fill();
    }
    ctx.fillStyle = c.disabledTimer > 0 ? '#484f58' : '#f85149';
    ctx.beginPath(); ctx.arc(c.x, c.y, 8, 0, Math.PI * 2); ctx.fill();
  }

  for (let g of guards) {
    const isDist = g.distractTarget || g.distracted;
    ctx.fillStyle = isDist ? 'rgba(210, 153, 34, 0.18)' : 'rgba(248, 81, 73, 0.18)';
    ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.arc(g.x, g.y, g.viewDist, g.angle - 0.55, g.angle + 0.55); ctx.fill();
    ctx.fillStyle = isDist ? '#d29922' : '#f85149';
    ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2); ctx.fill();
  }

  for (let p of pings) {
    ctx.strokeStyle = `rgba(0, 240, 255, ${p.alpha})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.fillStyle = '#3fb950';
  ctx.beginPath(); ctx.arc(agent.x, agent.y, agent.r, 0, Math.PI * 2); ctx.fill();
  if (hasLoot) {
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

function gameLoop() {
  update();
  draw();
  requestAnimationFrame(gameLoop);
}
