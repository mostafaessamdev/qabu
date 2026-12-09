import * as THREE from './vendor/three.module.min.js';

export const CELL = 12;
export const MAP_HALF = 18;
export const WALL_H = 3.2;
export const WALL_T = 0.4;
export const DOOR_W = 2.6;

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTex(draw, repeatX, repeatY) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  draw(g, c);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  return t;
}

function noise(g, size, amount, alpha) {
  for (let i = 0; i < amount; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * 3 + 0.4;
    g.fillStyle = 'rgba(0,0,0,' + (Math.random() * alpha).toFixed(3) + ')';
    g.beginPath();
    g.arc(x, y, r, 0, 6.3);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,' + (Math.random() * alpha * 0.5).toFixed(3) + ')';
    g.beginPath();
    g.arc(size - x, size - y, r * 0.7, 0, 6.3);
    g.fill();
  }
}

function concreteTex() {
  return canvasTex((g, c) => {
    g.fillStyle = '#2b2b2e';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 34; i++) {
      g.fillStyle = 'rgba(0,0,0,' + (0.03 + Math.random() * 0.07).toFixed(3) + ')';
      const w = 24 + Math.random() * 80;
      g.beginPath();
      g.arc(Math.random() * 256, Math.random() * 256, w * 0.5, 0, 6.3);
      g.fill();
    }
    for (let i = 0; i < 14; i++) {
      g.fillStyle = 'rgba(255,255,255,0.025)';
      g.beginPath();
      g.arc(Math.random() * 256, Math.random() * 256, 10 + Math.random() * 26, 0, 6.3);
      g.fill();
    }
    noise(g, 256, 1100, 0.07);
    g.strokeStyle = 'rgba(0,0,0,0.28)';
    g.lineWidth = 1;
    for (let y = 32; y < 256; y += 64) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(256, y);
      g.stroke();
    }
    // شقوق
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      let x = Math.random() * 256;
      let y = Math.random() * 256;
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += (Math.random() - 0.5) * 40;
        y += (Math.random() - 0.5) * 40;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }, 3, 1.2);
}

function floorTex() {
  return canvasTex((g, c) => {
    g.fillStyle = '#1f1f22';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = 'rgba(0,0,0,' + (0.04 + Math.random() * 0.09).toFixed(3) + ')';
      g.fillRect(Math.random() * 256, Math.random() * 256, 30 + Math.random() * 90, 30 + Math.random() * 90);
    }
    noise(g, 256, 1200, 0.08);
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.lineWidth = 2;
    g.strokeRect(0, 0, 256, 256);
    g.beginPath();
    g.moveTo(128, 0);
    g.lineTo(128, 256);
    g.moveTo(0, 128);
    g.lineTo(256, 128);
    g.stroke();
  }, 9, 9);
}

function woodTex() {
  return canvasTex((g) => {
    g.fillStyle = '#31241a';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 20; i++) {
      g.fillStyle = 'rgba(0,0,0,' + (0.05 + Math.random() * 0.12).toFixed(3) + ')';
      g.fillRect(0, Math.random() * 256, 256, 4 + Math.random() * 10);
    }
    noise(g, 256, 500, 0.12);
  }, 1, 1);
}

function metalTex() {
  return canvasTex((g) => {
    g.fillStyle = '#252a30';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = 'rgba(96,62,40,' + (0.04 + Math.random() * 0.12) + ')';
      g.beginPath();
      g.arc(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 14, 0, 6.3);
      g.fill();
    }
    noise(g, 256, 700, 0.1);
  }, 1, 1);
}

export function buildLevel(scene, seed) {
  const rand = mulberry32(seed || 7);
  const colliders = [];
  const group = new THREE.Group();
  scene.add(group);

  const mats = {
    wall: new THREE.MeshLambertMaterial({ map: concreteTex() }),
    floor: new THREE.MeshLambertMaterial({ map: floorTex() }),
    wood: new THREE.MeshLambertMaterial({ map: woodTex() }),
    metal: new THREE.MeshLambertMaterial({ map: metalTex() }),
    pipe: new THREE.MeshLambertMaterial({ color: 0x3a4048 }),
    dark: new THREE.MeshLambertMaterial({ color: 0x101216 }),
    ceiling: new THREE.MeshLambertMaterial({ color: 0x141416 }),
  };

  // ---------- الأرضية والسقف ----------
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(MAP_HALF * 2, MAP_HALF * 2), mats.floor);
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(MAP_HALF * 2, MAP_HALF * 2), mats.ceiling);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = WALL_H;
  group.add(ceil);

  // ---------- الحيطة ----------
  const wallGeo = new THREE.BoxGeometry(1, WALL_H, 1);
  function addWallBox(cx, cz, hw, hd) {
    const m = new THREE.Mesh(wallGeo, mats.wall);
    m.scale.set(hw * 2, 1, hd * 2);
    m.position.set(cx, WALL_H / 2, cz);
    group.add(m);
    colliders.push({ x: cx, z: cz, hw, hd });
  }

  // سور بفتحات (أبواب)
  function wallRun(axis, fixed, from, to, gaps) {
    const cuts = gaps.slice().sort((a, b) => a - b);
    let start = from;
    const segs = [];
    for (const g of cuts) {
      segs.push([start, g - DOOR_W / 2]);
      start = g + DOOR_W / 2;
    }
    segs.push([start, to]);
    for (const [a, b] of segs) {
      if (b - a < 0.2) continue;
      const mid = (a + b) / 2;
      const half = (b - a) / 2;
      if (axis === 'x') addWallBox(fixed, mid, WALL_T / 2, half);
      else addWallBox(mid, fixed, half, WALL_T / 2);
    }
  }

  // حواجز داخلية
  for (const x of [-6, 6]) wallRun('x', x, -MAP_HALF, MAP_HALF, [-12, 0, 12]);
  for (const z of [-6, 6]) wallRun('z', z, -MAP_HALF, MAP_HALF, [-12, 0, 12]);

  // السور الخارجي — الباب في الحيطة الشرقية
  wallRun('z', -MAP_HALF, -MAP_HALF, MAP_HALF, []);
  wallRun('z', MAP_HALF, -MAP_HALF, MAP_HALF, []);
  wallRun('x', -MAP_HALF, -MAP_HALF, MAP_HALF, []);
  wallRun('x', MAP_HALF, -MAP_HALF, MAP_HALF, [0]);

  // ---------- أوض ----------
  const rooms = [];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      rooms.push({ i, j, cx: (i - 1) * CELL, cz: (j - 1) * CELL });
    }
  }
  const roomAt = (x, z) => {
    const i = Math.max(0, Math.min(2, Math.round(x / CELL) + 1));
    const j = Math.max(0, Math.min(2, Math.round(z / CELL) + 1));
    return j * 3 + i;
  };

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  function propBox(x, z, w, h, d, mat, ry) {
    const m = new THREE.Mesh(boxGeo, mat || mats.wood);
    m.scale.set(w, h, d);
    m.position.set(x, h / 2, z);
    if (ry) m.rotation.y = ry;
    group.add(m);
    colliders.push({ x, z, hw: w / 2, hd: d / 2 });
    return m;
  }

  function propCrate(x, z) {
    const s = 0.8 + rand() * 0.5;
    propBox(x, z, s, s, s, mats.wood, rand() * 0.6);
    if (rand() > 0.45) propBox(x + 0.1, z + 0.1, s * 0.8, s * 0.8, s * 0.8, mats.wood, rand() * 0.8).position.y = s + s * 0.4;
  }

  function propShelf(x, z, ry) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry || 0;
    const back = new THREE.Mesh(boxGeo, mats.metal);
    back.scale.set(2.0, 2.1, 0.12);
    back.position.set(0, 1.05, 0);
    g.add(back);
    for (let k = 0; k < 3; k++) {
      const shelf = new THREE.Mesh(boxGeo, mats.metal);
      shelf.scale.set(2.0, 0.06, 0.55);
      shelf.position.set(0, 0.5 + k * 0.72, 0.22);
      g.add(shelf);
    }
    group.add(g);
    const c = Math.abs(Math.cos(ry || 0));
    colliders.push({ x, z, hw: c > 0.5 ? 1.0 : 0.32, hd: c > 0.5 ? 0.32 : 1.0 });
  }

  function propBoiler(x, z) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 2.3, 14), mats.metal);
    b.position.set(x, 1.15, z);
    group.add(b);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.16, 14), mats.pipe);
    cap.position.set(x, 2.32, z);
    group.add(cap);
    colliders.push({ x, z, hw: 0.85, hd: 0.85 });
  }

  function propBarrel(x, z) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.05, 12), mats.metal);
    b.position.set(x, 0.52, z);
    group.add(b);
    colliders.push({ x, z, hw: 0.45, hd: 0.45 });
  }

  function propPillar(x, z) {
    propBox(x, z, 0.7, WALL_H, 0.7, mats.wall);
  }

  function propPuddle(x, z) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(1.1 + rand() * 0.8, 16), new THREE.MeshBasicMaterial({
      color: 0x0b0f14, transparent: true, opacity: 0.9,
    }));
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, 0.012, z);
    group.add(p);
  }

  // أنابيب على السقف
  function propPipes(x, z, ry) {
    const g = new THREE.Group();
    g.position.set(x, WALL_H - 0.28, z);
    g.rotation.y = ry || 0;
    for (let k = 0; k < 3; k++) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 9, 8), mats.pipe);
      p.rotation.z = Math.PI / 2;
      p.position.set(0, -k * 0.22, k * 0.34);
      g.add(p);
    }
    group.add(g);
  }

  // لمبات معلّقة (بتنوّر لما الكهرباء ترجع)
  const bulbs = [];
  function propBulb(x, z) {
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 5), mats.dark);
    wire.position.set(x, WALL_H - 0.25, z);
    group.add(wire);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshLambertMaterial({
      color: 0x1a1a1e, emissive: 0x000000,
    }));
    b.position.set(x, WALL_H - 0.52, z);
    group.add(b);
    const light = new THREE.PointLight(0xffd9a0, 0, 12, 2);
    light.position.set(x, WALL_H - 0.6, z);
    bulbs.push({ mesh: b, light });
  }

  // ---------- توزيع الأوض ----------
  for (const r of rooms) {
    propPipes(r.cx, r.cz - 2, rand() > 0.5 ? 0 : Math.PI / 2);
    propPuddle(r.cx + (rand() - 0.5) * 5, r.cz + (rand() - 0.5) * 5);
    propPillar(r.cx - 4.2, r.cz - 4.2);
    propPillar(r.cx + 4.2, r.cz + 4.2);
    propBulb(r.cx, r.cz);

    const count = 2 + Math.floor(rand() * 2);
    for (let k = 0; k < count; k++) {
      const a = rand() * Math.PI * 2;
      const dist = 2.6 + rand() * 2.6;
      const x = r.cx + Math.cos(a) * dist;
      const z = r.cz + Math.sin(a) * dist;
      if (Math.hypot(x + 12, z + 12) < 3.6) continue;      // سيب مكان البداية فاضي
      if (Math.hypot(x - 12, z - 12) < 3.0) continue;      // ومكان بداية المخلوق
      const pick = rand();
      if (pick < 0.34) propCrate(x, z);
      else if (pick < 0.52) propShelf(x, z, rand() > 0.5 ? 0 : Math.PI / 2);
      else if (pick < 0.64) propBarrel(x, z);
      else if (pick < 0.74) propBoiler(x, z);
      else propCrate(x, z);
    }
  }

  // ---------- الفيوزات ----------
  const fuseSpots = [];
  const fuseRooms = [1, 3, 5, 7, 8].sort(() => rand() - 0.5).slice(0, 3);
  for (const ri of fuseRooms) {
    const r = rooms[ri];
    for (let tries = 0; tries < 40; tries++) {
      const a = rand() * Math.PI * 2;
      const d = 2.2 + rand() * 3.2;
      const x = r.cx + Math.cos(a) * d;
      const z = r.cz + Math.sin(a) * d;
      let blocked = false;
      for (const c of colliders) {
        if (Math.abs(x - c.x) < c.hw + 0.8 && Math.abs(z - c.z) < c.hd + 0.8) { blocked = true; break; }
      }
      if (blocked) continue;
      fuseSpots.push(new THREE.Vector3(x, 0.55, z));
      break;
    }
  }

  // ---------- الباب ----------
  const doorGroup = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W, 2.5, 0.22), mats.metal);
  panel.position.set(MAP_HALF, 1.25, 0);
  doorGroup.add(panel);
  const frameMat = new THREE.MeshLambertMaterial({ color: 0x8a2b2b, emissive: 0x220000 });
  for (const z of [-DOOR_W / 2 - 0.1, DOOR_W / 2 + 0.1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.7, 0.22), frameMat);
    post.position.set(MAP_HALF - 0.1, 1.35, z);
    doorGroup.add(post);
  }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.32), new THREE.MeshBasicMaterial({
    color: 0xff3b2a, transparent: true, opacity: 0.85,
  }));
  sign.position.set(MAP_HALF - 0.14, 2.35, 0);
  sign.rotation.y = -Math.PI / 2;
  doorGroup.add(sign);
  group.add(doorGroup);

  const doorCollider = { x: MAP_HALF, z: 0, hw: 0.3, hd: DOOR_W / 2 };
  colliders.push(doorCollider);

  return {
    group,
    colliders,
    rooms,
    roomAt,
    fuseSpots,
    door: { group, panel, collider: doorCollider, sign },
    bulbs,
    spawn: { x: -12, z: -12, yaw: Math.PI },
    creatureSpawn: { x: 12, z: 12 },
    exitPoint: new THREE.Vector3(MAP_HALF + 1.2, 0, 0),
  };
}
