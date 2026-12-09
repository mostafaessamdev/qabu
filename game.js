import * as THREE from './vendor/three.module.min.js';
import { buildLevel, MAP_HALF, WALL_H } from './level.js';
import { Sound } from './audio.js';

const canvas = document.getElementById('scene');
const ui = {
  hud: document.getElementById('hud'),
  fuses: document.getElementById('fuseCount'),
  prompt: document.getElementById('prompt'),
  start: document.getElementById('start'),
  dead: document.getElementById('dead'),
  win: document.getElementById('win'),
  play: document.getElementById('play'),
  again: document.getElementById('again'),
  again2: document.getElementById('again2'),
  act: document.getElementById('act'),
  stick: document.getElementById('stick'),
  knob: document.getElementById('knob'),
  deadLine: document.getElementById('deadLine'),
  winLine: document.getElementById('winLine'),
  flash: document.getElementById('flash'),
};

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x040507);
scene.fog = new THREE.FogExp2(0x030407, 0.075);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 70);
camera.rotation.order = 'YXZ';

scene.add(new THREE.AmbientLight(0x222c42, 0.16));
const hemi = new THREE.HemisphereLight(0x1b2436, 0x04050a, 0.14);
scene.add(hemi);

// ---------- الكشاف ----------
const torch = new THREE.SpotLight(0xffeccc, 42, 30, 0.46, 0.92, 0.85);
torch.position.set(0, 1.6, 0);
scene.add(torch);
const torchTarget = new THREE.Object3D();
scene.add(torchTarget);
torch.target = torchTarget;
const spill = new THREE.PointLight(0xffe9c4, 0.9, 4.0, 2);
scene.add(spill);

// ---------- العالم ----------
const level = buildLevel(scene, 11);
const colliders = level.colliders;

// ---------- اللاعب ----------
const player = {
  pos: new THREE.Vector3(level.spawn.x, 0, level.spawn.z),
  yaw: level.spawn.yaw,
  pitch: 0,
  vel: new THREE.Vector2(0, 0),
  bob: 0,
  stepAcc: 0,
};
const EYE = 1.62;
const RADIUS = 0.34;

let state = 'menu';
let time = 0;
let fusesTaken = 0;
let powered = false;
let doorOpen = 0;
let runStart = 0;

// ---------- الفيوزات ----------
const fuseMeshes = [];
const fuseMat = new THREE.MeshLambertMaterial({ color: 0x2a1c0c, emissive: 0x6b3208 });
for (const spot of level.fuseSpots) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.34, 10), fuseMat);
  body.rotation.z = Math.PI / 2;
  g.add(body);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 14), new THREE.MeshBasicMaterial({
    color: 0x8a5a20,
  }));
  ring.rotation.y = Math.PI / 2;
  g.add(ring);
  const light = new THREE.PointLight(0xff9a3c, 0.75, 3.2, 2);
  g.add(light);
  g.position.copy(spot);
  scene.add(g);
  fuseMeshes.push({ group: g, light, spot, taken: false });
}

// ---------- المخلوق ----------
const creature = {
  pos: new THREE.Vector3(level.creatureSpawn.x, 0, level.creatureSpawn.z),
  yaw: 0,
  state: 'wander',
  alert: 0,
  path: [],
  repath: 0,
  stepAcc: 0,
  bob: 0,
  seen: false,
};
const cGroup = new THREE.Group();
{
  const skin = new THREE.MeshLambertMaterial({ color: 0x0e1014 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.3, 0.34), skin);
  body.position.y = 1.05;
  cGroup.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.4, 0.3), skin);
  head.position.set(0, 1.9, 0.02);
  cGroup.add(head);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3a22 });
  for (const sx of [-0.075, 0.075]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), eyeMat);
    e.position.set(sx, 1.93, -0.15);
    cGroup.add(e);
  }
  creature.arms = [];
  for (const sx of [-0.34, 0.34]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.05, 0.13), skin);
    arm.position.set(sx, 1.12, 0);
    arm.geometry.translate(0, -0.5, 0);
    arm.position.y = 1.62;
    cGroup.add(arm);
    creature.arms.push(arm);
  }
  creature.legs = [];
  for (const sx of [-0.14, 0.14]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 0.16), skin);
    leg.geometry.translate(0, -0.475, 0);
    leg.position.set(sx, 0.95, 0);
    cGroup.add(leg);
    creature.legs.push(leg);
  }
  const eyeGlow = new THREE.PointLight(0xff2a12, 0.35, 1.7, 2);
  eyeGlow.position.set(0, 1.9, -0.22);
  cGroup.add(eyeGlow);
  cGroup.position.copy(creature.pos);
  scene.add(cGroup);
}

// ---------- غبار في الهوا ----------
const dustN = 120;
const dustPos = new Float32Array(dustN * 3);
const dustVel = [];
for (let i = 0; i < dustN; i++) {
  dustPos[i * 3] = (Math.random() - 0.5) * 12;
  dustPos[i * 3 + 1] = Math.random() * 2.8;
  dustPos[i * 3 + 2] = (Math.random() - 0.5) * 12;
  dustVel.push({ x: (Math.random() - 0.5) * 0.06, y: -0.02 - Math.random() * 0.05, z: (Math.random() - 0.5) * 0.06 });
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
  color: 0x8e97a6, size: 0.013, transparent: true, opacity: 0.15, depthWrite: false, sizeAttenuation: true,
}));
dust.frustumCulled = false;
scene.add(dust);
function updateDust(dt) {
  const a = dustGeo.attributes.position.array;
  for (let i = 0; i < dustN; i++) {
    a[i * 3] += dustVel[i].x * dt;
    a[i * 3 + 1] += dustVel[i].y * dt;
    a[i * 3 + 2] += dustVel[i].z * dt;
    if (a[i * 3 + 1] < 0.02) a[i * 3 + 1] = 2.9;
    if (Math.abs(a[i * 3]) > 6.2) a[i * 3] *= -0.98;
    if (Math.abs(a[i * 3 + 2]) > 6.2) a[i * 3 + 2] *= -0.98;
  }
  dustGeo.attributes.position.needsUpdate = true;
  dust.position.set(player.pos.x, 0, player.pos.z);
}

// ---------- الصوت ----------
const sound = new Sound();

// ---------- مساعدة ----------
function resolveCollisions(pos, radius) {
  for (const c of colliders) {
    const dx = pos.x - c.x;
    const dz = pos.z - c.z;
    const ox = Math.abs(dx) - (c.hw + radius);
    const oz = Math.abs(dz) - (c.hd + radius);
    if (ox < 0 && oz < 0) {
      if (ox > oz) pos.x = c.x + (dx >= 0 ? 1 : -1) * (c.hw + radius);
      else pos.z = c.z + (dz >= 0 ? 1 : -1) * (c.hd + radius);
    }
  }
}

function blocked(x1, z1, x2, z2, pad) {
  const steps = 14;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = x1 + (x2 - x1) * t;
    const z = z1 + (z2 - z1) * t;
    for (const c of colliders) {
      if (Math.abs(x - c.x) < c.hw + (pad || 0) && Math.abs(z - c.z) < c.hd + (pad || 0)) return true;
    }
  }
  return false;
}

const roomIdx = (x, z) => level.roomAt(x, z);
const NEI = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function pathRooms(fromIdx, toIdx) {
  if (fromIdx === toIdx) return [];
  const prev = new Array(9).fill(-1);
  const q = [fromIdx];
  prev[fromIdx] = fromIdx;
  while (q.length) {
    const cur = q.shift();
    const ci = cur % 3;
    const cj = Math.floor(cur / 3);
    for (const [di, dj] of NEI) {
      const ni = ci + di;
      const nj = cj + dj;
      if (ni < 0 || ni > 2 || nj < 0 || nj > 2) continue;
      const n = nj * 3 + ni;
      if (prev[n] !== -1) continue;
      prev[n] = cur;
      if (n === toIdx) {
        const out = [];
        let k = n;
        while (k !== fromIdx) {
          out.push(k);
          k = prev[k];
        }
        out.reverse();
        return out;
      }
      q.push(n);
    }
  }
  return [];
}

function computeCreaturePath() {
  const from = roomIdx(creature.pos.x, creature.pos.z);
  const to = roomIdx(player.pos.x, player.pos.z);
  const seq = pathRooms(from, to);
  const pts = [];
  let prev = level.rooms[from];
  for (const ri of seq) {
    const r = level.rooms[ri];
    pts.push(new THREE.Vector2((prev.cx + r.cx) / 2, (prev.cz + r.cz) / 2));
    prev = r;
  }
  creature.path = pts;
}

// ---------- الإدخال ----------
const keys = new Set();
let moveVec = { x: 0, y: 0 };
let stickId = null;
let lookId = null;
let lookLast = { x: 0, y: 0 };
let stickOrigin = { x: 0, y: 0 };

window.addEventListener('keydown', (e) => {
  keys.add(e.key.toLowerCase());
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
  if (e.key.toLowerCase() === 'e') tryInteract();
  if (e.key === 'Escape' && document.pointerLockElement) document.exitPointerLock();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

canvas.addEventListener('pointerdown', (e) => {
  sound.start();
  if (state !== 'playing') return;
  if (e.pointerType === 'mouse') {
    if (!document.pointerLockElement) canvas.requestPointerLock();
    return;
  }
  if (e.clientX < window.innerWidth * 0.48 && stickId === null) {
    stickId = e.pointerId;
    stickOrigin = { x: e.clientX, y: e.clientY };
    ui.stick.style.display = 'block';
    ui.stick.style.left = e.clientX + 'px';
    ui.stick.style.top = e.clientY + 'px';
    ui.knob.style.transform = 'translate(-50%,-50%)';
  } else if (lookId === null) {
    lookId = e.pointerId;
    lookLast = { x: e.clientX, y: e.clientY };
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId === stickId) {
    let dx = e.clientX - stickOrigin.x;
    let dy = e.clientY - stickOrigin.y;
    const max = 58;
    const len = Math.hypot(dx, dy);
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    moveVec.x = dx / max;
    moveVec.y = dy / max;
    ui.knob.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))';
  } else if (e.pointerId === lookId) {
    const dx = e.clientX - lookLast.x;
    const dy = e.clientY - lookLast.y;
    lookLast = { x: e.clientX, y: e.clientY };
    player.yaw -= dx * 0.0042;
    player.pitch = Math.max(-1.2, Math.min(1.2, player.pitch - dy * 0.0038));
  }
});

function endPointer(e) {
  if (e.pointerId === stickId) {
    stickId = null;
    moveVec.x = 0;
    moveVec.y = 0;
    ui.stick.style.display = 'none';
  }
  if (e.pointerId === lookId) lookId = null;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas || state !== 'playing') return;
  player.yaw -= e.movementX * 0.0022;
  player.pitch = Math.max(-1.2, Math.min(1.2, player.pitch - e.movementY * 0.002));
});

ui.act.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  tryInteract();
});

// ---------- التفاعل ----------
function nearestFuse() {
  let best = null;
  let bestD = 2.0;
  for (const f of fuseMeshes) {
    if (f.taken) continue;
    const d = Math.hypot(f.group.position.x - player.pos.x, f.group.position.z - player.pos.z);
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

function tryInteract() {
  if (state !== 'playing') return;
  const f = nearestFuse();
  if (!f) return;
  f.taken = true;
  scene.remove(f.group);
  fusesTaken++;
  sound.pickup();
  ui.fuses.textContent = fusesTaken + '/3';
  if (fusesTaken >= 3) powerOn();
}

function powerOn() {
  powered = true;
  sound.power();
  setTimeout(() => sound.door(), 400);
  for (const b of level.bulbs) {
    b.mesh.material.emissive = new THREE.Color(0xffd9a0);
    b.mesh.material.emissiveIntensity = 1;
    b.light.intensity = 5;
    scene.add(b.light);
  }
  hemi.intensity = 0.4;
}

// ---------- شاشات ----------
function startRun() {
  state = 'playing';
  time = 0;
  runStart = performance.now();
  fusesTaken = 0;
  powered = false;
  doorOpen = 0;
  ui.fuses.textContent = '0/3';
  ui.start.hidden = true;
  ui.dead.hidden = true;
  ui.win.hidden = true;
  ui.hud.hidden = false;
  ui.flash.style.opacity = 0;
  player.pos.set(level.spawn.x, 0, level.spawn.z);
  player.yaw = level.spawn.yaw;
  player.pitch = 0;
  player.vel.set(0, 0);
  creature.pos.set(level.creatureSpawn.x, 0, level.creatureSpawn.z);
  creature.state = 'wander';
  creature.alert = 0;
  creature.path = [];
  creature.repath = 0;
  // الفيوزات ترجع لو كانت اتاخدت في جولة سابقة
  for (const f of fuseMeshes) {
    if (f.taken) {
      f.taken = false;
      scene.add(f.group);
    }
  }
  for (const b of level.bulbs) {
    b.mesh.material.emissive = new THREE.Color(0x000000);
    b.light.intensity = 0;
    scene.remove(b.light);
  }
  hemi.intensity = 0.14;
  level.door.panel.position.y = 1.25;
  if (!colliders.includes(level.door.collider)) colliders.push(level.door.collider);
  sound.start();
}

function die() {
  if (state !== 'playing') return;
  state = 'dead';
  sound.scare();
  ui.flash.style.opacity = 0.85;
  setTimeout(() => (ui.flash.style.opacity = 0), 220);
  if (document.pointerLockElement) document.exitPointerLock();
  const secs = ((performance.now() - runStart) / 1000).toFixed(1);
  ui.deadLine.textContent = 'قعدت ' + secs + ' ثانية في القبو، وجمعت ' + fusesTaken + '/3 فيوز.';
  ui.dead.hidden = false;
  ui.hud.hidden = true;
  ui.stick.style.display = 'none';
}

function winRun() {
  if (state !== 'playing') return;
  state = 'win';
  const secs = ((performance.now() - runStart) / 1000).toFixed(1);
  ui.winLine.textContent = 'طلعت من الباب في ' + secs + ' ثانية.';
  ui.win.hidden = false;
  ui.hud.hidden = true;
  ui.stick.style.display = 'none';
  if (document.pointerLockElement) document.exitPointerLock();
}

ui.play.addEventListener('click', startRun);
ui.again.addEventListener('click', startRun);
ui.again2.addEventListener('click', startRun);

// ---------- حلقة اللعبة ----------
const clock = new THREE.Clock();
let beatAcc = 0;

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (state === 'playing') time += dt;
  updateDust(dt);

  // حركة اللاعب
  let ix = 0;
  let iz = 0;
  if (state === 'playing') {
    if (keys.has('w') || keys.has('arrowup')) iz += 1;
    if (keys.has('s') || keys.has('arrowdown')) iz -= 1;
    if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
    if (keys.has('d') || keys.has('arrowright')) ix += 1;
    ix += moveVec.x;
    iz -= moveVec.y;
  }
  const mag = Math.hypot(ix, iz);
  if (mag > 1) {
    ix /= mag;
    iz /= mag;
  }
  const running = keys.has('shift') || mag > 0.85;
  const speed = running ? 4.7 : 3.0;
  const sinY = Math.sin(player.yaw);
  const cosY = Math.cos(player.yaw);
  const wantX = (-sinY * iz + cosY * ix) * speed;
  const wantZ = (-cosY * iz - sinY * ix) * speed;
  const accel = 1 - Math.exp(-dt * 12);
  player.vel.x += (wantX - player.vel.x) * accel;
  player.vel.y += (wantZ - player.vel.y) * accel;
  player.pos.x += player.vel.x * dt;
  player.pos.z += player.vel.y * dt;
  resolveCollisions(player.pos, RADIUS);
  player.pos.x = Math.max(-MAP_HALF + 0.6, Math.min(MAP_HALF - 0.6, player.pos.x));
  player.pos.z = Math.max(-MAP_HALF + 0.6, Math.min(MAP_HALF - 0.6, player.pos.z));

  const moving = Math.hypot(player.vel.x, player.vel.y);
  player.bob += moving * dt * 3.1;
  player.stepAcc += moving * dt;
  if (player.stepAcc > 1.9) {
    player.stepAcc = 0;
    if (state === 'playing') sound.playerStep();
  }

  camera.position.set(player.pos.x, EYE + Math.sin(player.bob) * 0.025, player.pos.z);
  camera.rotation.set(player.pitch, player.yaw, 0);

  // الكشاف
  const dir = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);
  torch.position.copy(camera.position);
  torchTarget.position.copy(camera.position).addScaledVector(dir, 8);
  const flick = 0.86 + Math.sin(time * 23.3) * 0.03 + Math.sin(time * 7.1) * 0.04 + Math.random() * 0.05;
  torch.intensity = 42 * (state === 'dead' ? 0.15 : flick);
  spill.position.copy(camera.position).addScaledVector(dir, 0.7);
  spill.intensity = state === 'dead' ? 0.1 : 0.9;

  // الفيوزات: دوران وخفقان
  for (const f of fuseMeshes) {
    if (f.taken) continue;
    f.group.rotation.y += dt * 1.6;
    f.group.position.y = f.spot.y + Math.sin(time * 2.2) * 0.06;
    f.light.intensity = 1.3 + Math.sin(time * 5.5) * 0.5;
  }

  // الباب
  if (powered && doorOpen < 1) {
    doorOpen = Math.min(1, doorOpen + dt * 0.35);
    level.door.panel.position.y = 1.25 + doorOpen * 2.5;
    if (doorOpen >= 1) {
      const i = colliders.indexOf(level.door.collider);
      if (i >= 0) colliders.splice(i, 1);
    }
  }
  level.door.sign.material.emissiveIntensity = powered ? 2.4 : 0.6 + Math.sin(time * 2) * 0.3;

  // ---------- المخلوق ----------
  if (state === 'playing') {
    const dist = Math.hypot(creature.pos.x - player.pos.x, creature.pos.z - player.pos.z);
    const canSee = dist < 15 && !blocked(creature.pos.x, creature.pos.z, player.pos.x, player.pos.z, 0.15);
    const heard = dist < 7.5 && moving > 3.6;
    if (canSee || heard) {
      if (creature.state !== 'hunt') {
        sound.stinger();
        sound.setDrone(0.85);
      }
      creature.state = 'hunt';
      creature.alert = 6;
      creature.seen = canSee;
    } else if (creature.alert > 0) {
      creature.alert -= dt;
      if (creature.alert <= 0) {
        creature.state = 'wander';
        creature.path = [];
        sound.setDrone(0.3);
      }
    }

    creature.repath -= dt;
    if (creature.repath <= 0) {
      creature.repath = creature.state === 'hunt' ? 0.5 : 1.6;
      computeCreaturePath();
    }

    let target = null;
    if (creature.path.length) {
      const wp = creature.path[0];
      if (Math.hypot(wp.x - creature.pos.x, wp.y - creature.pos.z) < 0.8) creature.path.shift();
      else target = new THREE.Vector2(wp.x, wp.y);
    }
    if (!target && creature.state === 'hunt') target = new THREE.Vector2(player.pos.x, player.pos.z);

    const cSpeed = creature.state === 'hunt' ? (powered ? 3.9 : 3.4) : 1.15;
    if (target) {
      const dx = target.x - creature.pos.x;
      const dz = target.y - creature.pos.z;
      const len = Math.hypot(dx, dz) || 1;
      const beforeX = creature.pos.x;
      const beforeZ = creature.pos.z;
      creature.pos.x += (dx / len) * cSpeed * dt;
      creature.pos.z += (dz / len) * cSpeed * dt;
      resolveCollisions(creature.pos, 0.4);
      const moved = Math.hypot(creature.pos.x - beforeX, creature.pos.z - beforeZ);
      creature.stepAcc += moved;
      creature.bob += moved * 3.4;
      creature.yaw = Math.atan2(-dx, -dz);
      const stride = creature.state === 'hunt' ? 0.95 : 1.35;
      if (creature.stepAcc > stride) {
        creature.stepAcc = 0;
        const vol = Math.max(0.05, Math.min(0.5, 1 - dist / 24)) * (creature.state === 'hunt' ? 1 : 0.6);
        const rightX = Math.cos(player.yaw);
        const rightZ = -Math.sin(player.yaw);
        const toX = creature.pos.x - player.pos.x;
        const toZ = creature.pos.z - player.pos.z;
        const tl = Math.hypot(toX, toZ) || 1;
        const pan = ((toX / tl) * rightX + (toZ / tl) * rightZ) * 0.9;
        sound.step(pan, vol, creature.state === 'hunt');
      }
    }

    cGroup.position.set(creature.pos.x, 0, creature.pos.z);
    cGroup.rotation.y = creature.yaw;
    const sw = Math.sin(creature.bob * 2.2) * (creature.state === 'hunt' ? 0.75 : 0.4);
    creature.legs[0].rotation.x = sw;
    creature.legs[1].rotation.x = -sw;
    creature.arms[0].rotation.x = -sw * 0.8;
    creature.arms[1].rotation.x = sw * 0.8;
    cGroup.position.y = Math.abs(Math.sin(creature.bob * 2.2)) * 0.05;

    // نبض القلب حسب القرب
    const prox = Math.max(0, 1 - dist / 15);
    sound.setDrone(creature.state === 'hunt' ? 0.8 : 0.15 + prox * 0.5);
    if (dist < 16) {
      const bpm = 62 + prox * 78;
      beatAcc += dt;
      if (beatAcc > 60 / bpm) {
        beatAcc = 0;
        sound.heartbeat(prox);
      }
    }

    if (dist < 1.15) die();

    // الوين
    if (powered && doorOpen > 0.9 && player.pos.x > MAP_HALF - 0.75 && Math.abs(player.pos.z) < 1.4) winRun();
  }

  // الواجهة
  if (state === 'playing') {
    const f = nearestFuse();
    if (f) {
      ui.prompt.hidden = false;
      ui.act.hidden = false;
      ui.act.textContent = 'خد الفيوز';
    } else if (powered && player.pos.x > MAP_HALF - 5) {
      ui.prompt.hidden = false;
      ui.prompt.textContent = 'الباب اتفتح — اطلع بره';
      ui.act.hidden = true;
    } else {
      ui.prompt.hidden = true;
      ui.act.hidden = true;
    }
    if (powered && fusesTaken >= 3 && ui.prompt.hidden) ui.prompt.hidden = true;
  }

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);

