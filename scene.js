import * as THREE from 'three';
import { GLTFLoader } from './vendor/three/GLTFLoader.js';

/* ------------------------------------------------------------------ *
 *  Mini Pump Room — independent procedural PBR scene (Z-up world)
 *  Nothing here reads the turbine-hall scene, point cloud, map or UI.
 * ------------------------------------------------------------------ */

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

function canvasTexture(w, h, painter) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  painter(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function floorTexture(mission) {
  return canvasTexture(2048, 1408, (g, W, H) => {
    const X0 = -6.4, X1 = 6.4, Y0 = -4.4, Y1 = 4.4;
    const P = (x, y) => [(x - X0) / (X1 - X0) * W, (Y1 - y) / (Y1 - Y0) * H];
    const grd = g.createLinearGradient(0, 0, W, H);
    grd.addColorStop(0, '#526a75'); grd.addColorStop(.48, '#687f89'); grd.addColorStop(1, '#4d626c');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    g.save();
    // speckled epoxy texture
    let seed = 76231;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 16000; i++) {
      const a = .014 + rnd() * .04;
      g.fillStyle = rnd() > .5 ? `rgba(224,238,240,${a})` : `rgba(10,25,34,${a})`;
      const r = .4 + rnd() * 1.8; g.beginPath(); g.arc(rnd() * W, rnd() * H, r, 0, TAU); g.fill();
    }
    // expansion joints / epoxy tile seams
    g.lineWidth = 2;
    for (let x = -6; x <= 6; x += .8) {
      g.strokeStyle = 'rgba(15,33,43,.19)'; g.beginPath(); const a = P(x, -4); const b = P(x, 4); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    }
    for (let y = -4; y <= 4; y += .8) {
      g.strokeStyle = 'rgba(15,33,43,.17)'; g.beginPath(); const a = P(-6, y); const b = P(6, y); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    }
    // equipment safety zones
    mission.stops.forEach(st => {
      const b = st.footprint, m = .22;
      const a = P(b.x - b.w / 2 - m, b.y + b.d / 2 + m), c = P(b.x + b.w / 2 + m, b.y - b.d / 2 - m);
      g.fillStyle = 'rgba(247,187,65,.075)'; g.fillRect(a[0], a[1], c[0] - a[0], c[1] - a[1]);
      g.strokeStyle = 'rgba(244,193,83,.92)'; g.lineWidth = 6; g.strokeRect(a[0], a[1], c[0] - a[0], c[1] - a[1]);
      g.strokeStyle = 'rgba(24,34,38,.35)'; g.lineWidth = 2; g.strokeRect(a[0] + 7, a[1] + 7, c[0] - a[0] - 14, c[1] - a[1] - 14);
    });
    // south entrance threshold
    const d0 = P(-5.18, 3.86), d1 = P(-3.70, 4.0);
    g.fillStyle = '#d5a63c'; g.fillRect(d0[0], d0[1], d1[0] - d0[0], d1[1] - d0[1]);
    g.fillStyle = 'rgba(19,29,35,.65)';
    for (let x = d0[0] - 30; x < d1[0]; x += 34) {
      g.save(); g.translate(x, d0[1]); g.transform(1, 0, -.55, 1, 0, 0); g.fillRect(0, 0, 15, d1[1] - d0[1]); g.restore();
    }
    // large low-contrast floor stencil
    g.font = '700 62px Bahnschrift, "Segoe UI", sans-serif'; g.fillStyle = 'rgba(223,238,243,.14)'; g.textBaseline = 'middle';
    g.fillText('CIRCULATING WATER PUMP ROOM', P(-3.9, 2.35)[0], P(-3.9, 2.35)[1]);
    g.font = '600 26px Bahnschrift, "Segoe UI", sans-serif'; g.fillStyle = 'rgba(223,238,243,.16)';
    g.fillText('PUMP ROOM 01  ·  PROCESS & UTILITY EQUIPMENT', P(-3.85, 2.05)[0], P(-3.85, 2.05)[1]);
    g.restore();
  });
}

function dialTexture() {
  return canvasTexture(256, 256, (g, W) => {
    g.clearRect(0, 0, W, W);
    g.beginPath(); g.arc(128, 128, 122, 0, TAU); g.fillStyle = '#e6ebea'; g.fill();
    g.lineWidth = 10; g.strokeStyle = '#26343c'; g.stroke();
    g.beginPath(); g.arc(128, 128, 100, 0, TAU); g.strokeStyle = '#8a9ba1'; g.lineWidth = 3; g.stroke();
    g.strokeStyle = '#14262e';
    for (let i = 0; i <= 30; i++) {
      const a = (210 + i * 240 / 30) * Math.PI / 180, len = i % 5 === 0 ? 20 : 11;
      g.lineWidth = i % 5 === 0 ? 5 : 3; g.beginPath();
      g.moveTo(128 + Math.cos(a) * 90, 128 + Math.sin(a) * 90); g.lineTo(128 + Math.cos(a) * (90 - len), 128 + Math.sin(a) * (90 - len)); g.stroke();
    }
    g.font = '600 22px Bahnschrift, sans-serif'; g.fillStyle = '#27404c'; g.textAlign = 'center'; g.fillText('MPa', 128, 193);
    g.save(); g.translate(128, 128); g.rotate(-1.95); g.strokeStyle = '#bf352f'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 12); g.lineTo(0, -72); g.stroke(); g.restore();
    g.beginPath(); g.arc(128, 128, 13, 0, TAU); g.fillStyle = '#1b2c35'; g.fill();
  });
}

function rustTexture() {
  return canvasTexture(512, 640, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    // irregular blister of coating loss / rust bloom
    const blot = (cx, cy, rx, ry, color, alpha) => {
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry));
      gr.addColorStop(0, color.replace('ALPHA', alpha)); gr.addColorStop(.6, color.replace('ALPHA', alpha * .8)); gr.addColorStop(1, color.replace('ALPHA', 0));
      g.save(); g.translate(cx, cy); g.scale(1, ry / rx); g.translate(-cx, -cy); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rx, 0, TAU); g.fill(); g.restore();
    };
    for (let i = 0; i < 24; i++) {
      const a = i * 2.399, r = 22 + (i * 17 % 82);
      blot(260 + Math.cos(a) * r * 1.45, 250 + Math.sin(a) * r * .9, 35 + (i * 11 % 42), 25 + (i * 7 % 35), 'rgba(116,49,19,ALPHA)', .27 + (i % 4) * .04);
    }
    for (let i = 0; i < 16; i++) blot(250 + Math.cos(i * 1.9) * (38 + i * 3), 245 + Math.sin(i * 2.3) * 39, 15 + (i % 5) * 6, 13 + (i % 4) * 5, 'rgba(181,88,28,ALPHA)', .42);
    for (let i = 0; i < 10; i++) blot(246 + (i - 5) * 9, 225 + (i % 3) * 18, 8, 20, 'rgba(67,31,18,ALPHA)', .42);
    // run-off streaks down the shell
    for (const [x, len, w, a] of [[205, 245, 12, .44], [242, 285, 17, .5], [279, 225, 11, .42], [313, 180, 9, .34], [172, 150, 8, .3]]) {
      const gr = g.createLinearGradient(0, 330, 0, 330 + len); gr.addColorStop(0, `rgba(137,66,25,${a})`); gr.addColorStop(.45, `rgba(161,84,37,${a * .75})`); gr.addColorStop(1, 'rgba(151,82,38,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - w / 2, 322); g.bezierCurveTo(x - w * .72, 322 + len * .35, x - w * .3, 322 + len * .7, x - w * .12, 322 + len); g.lineTo(x + w * .14, 322 + len); g.bezierCurveTo(x + w * .38, 322 + len * .65, x + w * .62, 322 + len * .35, x + w / 2, 322); g.closePath(); g.fill();
    }
  });
}

function screenTexture(id, label) {
  return canvasTexture(384, 240, (g, W, H) => {
    const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#071a28'); bg.addColorStop(1, '#0b2838');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#17465c'; g.lineWidth = 4; g.strokeRect(5, 5, W - 10, H - 10);
    g.fillStyle = '#61dff3'; g.font = '700 24px Bahnschrift, sans-serif'; g.fillText('VFD · ' + id, 22, 38);
    g.fillStyle = '#90d7e5'; g.font = '18px "Microsoft YaHei", sans-serif'; g.fillText(label, 22, 65);
    g.strokeStyle = 'rgba(91,206,228,.25)'; g.lineWidth = 1;
    for (let y = 92; y <= 170; y += 26) { g.beginPath(); g.moveTo(22, y); g.lineTo(W - 22, y); g.stroke(); }
    g.strokeStyle = '#59edc3'; g.lineWidth = 5; g.beginPath();
    const wave = [0, -7, 4, -15, -2, -22, 2, -10, -5, -17, 3, -6, 0];
    wave.forEach((dy, i) => { const x = 24 + i * 28, y = 133 + dy; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
    g.fillStyle = '#59efb8'; g.beginPath(); g.arc(30, 207, 8, 0, TAU); g.fill();
    g.fillStyle = '#c7f6ef'; g.font = '600 19px "Microsoft YaHei", sans-serif'; g.fillText('READY  运行指示', 48, 213);
    g.fillStyle = '#779eb2'; g.font = '16px Bahnschrift, sans-serif'; g.fillText('37.0 Hz', W - 113, 213);
  });
}

function plaqueTexture(line1, line2) {
  return canvasTexture(640, 220, (g, W, H) => {
    const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, '#dce9ed'); grad.addColorStop(1, '#b7cdd5');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#506773'; g.lineWidth = 10; g.strokeRect(9, 9, W - 18, H - 18);
    g.fillStyle = '#17313f'; g.font = '700 66px "Microsoft YaHei", "Segoe UI", sans-serif'; g.textAlign = 'center'; g.fillText(line1, W / 2, 96);
    g.fillStyle = '#334f5c'; g.font = '600 39px Bahnschrift, "Microsoft YaHei", sans-serif'; g.fillText(line2, W / 2, 164);
  });
}

export class PumpRoomScene {
  constructor(canvas, mission) {
    this.canvas = canvas; this.mission = mission;
    this.renderer = null; this.scene = null; this.camera = null;
    this.robotRoot = null; this.robotHolder = null; this.robotJoints = {}; this.robotBase = null; this.robotLift = 0; this.robot = null;
    this.halo = null; this.haloOuter = null; this.gaitPhase = 0; this.gaitWeight = 0;
    this.shadowSize = 2048;
  }

  async init() {
    const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.renderer = renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0a151f');
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.08, 80);
    this.camera.up.set(0, 0, 1);
    this.buildEnvironment();
    this.buildMaterials();
    this.buildRoom();
    this.buildPipesAndCeiling();
    this.buildAllEquipment();
    await this.loadRobot();
    this.resize();
    const h = this.mission.start.heroCamera;
    this.setCamera(h.eye, h.target, h.fov);
    this.render();
    return this;
  }

  buildEnvironment() {
    const envTex = canvasTexture(1024, 512, (g, W, H) => {
      const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, '#b9d0db'); grad.addColorStop(.42, '#4c6673'); grad.addColorStop(.56, '#2b3941'); grad.addColorStop(1, '#0d1419');
      g.fillStyle = grad; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,250,232,.95)';
      for (let x = 90; x < 930; x += 170) { g.fillRect(x, 58, 98, 18); g.fillStyle = 'rgba(255,250,232,.55)'; g.fillRect(x + 12, 82, 74, 7); g.fillStyle = 'rgba(255,250,232,.95)'; }
      g.fillStyle = 'rgba(115,190,215,.35)'; g.fillRect(0, 195, W, 42);
      g.fillStyle = 'rgba(34,45,50,.9)'; g.fillRect(0, 300, W, 212);
    });
    envTex.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromEquirectangular(envTex).texture;
    envTex.dispose(); pmrem.dispose();
    this.scene.add(new THREE.HemisphereLight(0xe2f4ff, 0x26353f, 0.95));
    const key = new THREE.DirectionalLight(0xfff2e2, 2.35);
    key.position.set(-3.4, 4.6, 6.8); key.target.position.set(0.2, -0.8, 0.8);
    key.castShadow = true; key.shadow.mapSize.set(this.shadowSize, this.shadowSize);
    key.shadow.camera.left = -7.5; key.shadow.camera.right = 7.5; key.shadow.camera.top = 7; key.shadow.camera.bottom = -7;
    key.shadow.camera.near = 0.5; key.shadow.camera.far = 25; key.shadow.bias = -0.00035; key.shadow.normalBias = 0.025;
    key.shadow.radius = 3;
    this.scene.add(key, key.target);
    const fill = new THREE.DirectionalLight(0x89c9ee, 0.85); fill.position.set(5.2, -2.8, 4.6); fill.target.position.set(0, 0, 1); this.scene.add(fill, fill.target);
    const rim = new THREE.DirectionalLight(0xffd9a7, 0.38); rim.position.set(-5, -4, 3.2); rim.target.position.set(0, 0, 0.8); this.scene.add(rim, rim.target);
    this.lights = { key, fill, rim };
  }

  buildMaterials() {
    const std = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
    this.M = {
      blue: new THREE.MeshPhysicalMaterial({ color: 0x0a7fbe, metalness: .52, roughness: .28, clearcoat: .48, clearcoatRoughness: .24, envMapIntensity: 1.05 }),
      blueDark: std(0x075b88, .55, .34), blueLight: std(0x23a9de, .42, .3), bluePipe: std(0x1589c2, .5, .28),
      green: new THREE.MeshPhysicalMaterial({ color: 0x12775b, metalness: .48, roughness: .34, clearcoat: .38, clearcoatRoughness: .3 }),
      greenDark: std(0x0b4f44, .45, .42),
      steel: std(0xc5d0d6, .88, .26), steelSatin: std(0xaab7bf, .78, .38), steelDark: std(0x475965, .72, .38), cast: std(0x2b363d, .6, .5),
      black: std(0x171f25, .25, .55), blackRubber: std(0x111619, .05, .86),
      insulation: std(0xe2e7e4, .08, .7), insulationDark: std(0xc1c9c5, .15, .72),
      red: new THREE.MeshPhysicalMaterial({ color: 0xc9342c, metalness: .38, roughness: .34, clearcoat: .4 }), yellow: std(0xf0ae24, .35, .4),
      concrete: std(0x969fa2, .03, .92), concreteDark: std(0x697579, .04, .86), floorEdge: std(0x222d33, .1, .8),
      wall: std(0xb3c0c4, .05, .82), dado: std(0x2f595a, .12, .68), trim: std(0x273b42, .55, .45), ceiling: std(0x1e2d36, .25, .72),
      lamp: new THREE.MeshStandardMaterial({ color: 0xf4fbff, emissive: 0xd8f0ff, emissiveIntensity: 2.3, roughness: .4 }),
      screenDark: new THREE.MeshPhysicalMaterial({ color: 0x07131e, metalness: .25, roughness: .16, clearcoat: .8 }),
      greenLed: new THREE.MeshStandardMaterial({ color: 0x4df1b0, emissive: 0x2ee69d, emissiveIntensity: 2.2, roughness: .3 }),
      redLed: new THREE.MeshStandardMaterial({ color: 0x7b2624, emissive: 0x4c1110, emissiveIntensity: .35, roughness: .35 }),
      amberLed: new THREE.MeshStandardMaterial({ color: 0x9c6d19, emissive: 0x6a440b, emissiveIntensity: .4, roughness: .35 }),
      oil: new THREE.MeshPhysicalMaterial({ color: 0x241b15, roughness: .2, metalness: .12, clearcoat: .85, clearcoatRoughness: .14, transparent: true, opacity: .76, depthWrite: false }),
      oilSheen: new THREE.MeshPhysicalMaterial({ color: 0x302a22, roughness: .2, metalness: .08, clearcoat: 1, clearcoatRoughness: .1, transparent: true, opacity: .46, depthWrite: false }),
      leak: new THREE.MeshPhysicalMaterial({ color: 0x197f97, roughness: .1, metalness: .06, clearcoat: 1, clearcoatRoughness: .06, transparent: true, opacity: .78, depthWrite: false }),
      leakDrop: new THREE.MeshPhysicalMaterial({ color: 0x66d9e8, roughness: .08, metalness: .05, clearcoat: 1, clearcoatRoughness: .05, transparent: true, opacity: .84 }),
      rustDecal: new THREE.MeshBasicMaterial({ map: rustTexture(), transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    };
    this.dialTex = dialTexture();
  }

  add(geo, mat, x, y, z, parent = this.scene, cast = true, receive = true) {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = receive; parent.add(m); return m;
  }
  box(w, d, h, x, y, z, mat, parent = this.scene, cast = true, receive = true) { return this.add(new THREE.BoxGeometry(w, d, h), mat, x, y, z, parent, cast, receive); }
  sphere(r, x, y, z, mat, parent = this.scene, sx = 1, sy = 1, sz = 1, seg = 28) {
    const m = this.add(new THREE.SphereGeometry(r, seg, Math.max(12, Math.round(seg * .65))), mat, x, y, z, parent); m.scale.set(sx, sy, sz); return m;
  }
  cylZ(rTop, rBot, h, x, y, z, mat, parent = this.scene, seg = 28) {
    const m = this.add(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat, x, y, z, parent); m.rotation.x = Math.PI / 2; return m;
  }
  cylX(rTop, rBot, len, x, y, z, mat, parent = this.scene, seg = 28) {
    const m = this.add(new THREE.CylinderGeometry(rTop, rBot, len, seg), mat, x, y, z, parent); m.rotation.z = Math.PI / 2; return m;
  }
  cylY(rTop, rBot, len, x, y, z, mat, parent = this.scene, seg = 28) {
    return this.add(new THREE.CylinderGeometry(rTop, rBot, len, seg), mat, x, y, z, parent);
  }
  torus(radius, tube, x, y, z, mat, parent = this.scene, normal = [0, 0, 1], seg = 36) {
    const m = this.add(new THREE.TorusGeometry(radius, tube, 10, seg), mat, x, y, z, parent, false);
    m.quaternion.setFromUnitVectors(V3(0, 0, 1), V3(...normal).normalize()); return m;
  }
  tube(points, radius, mat, parent = this.scene, radial = 12, tubular = null, closed = false) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => V3(...p)), closed, 'centripetal');
    const geo = new THREE.TubeGeometry(curve, tubular || Math.max(24, points.length * 10), radius, radial, closed);
    return this.add(geo, mat, 0, 0, 0, parent);
  }
  planeLabel(texture, w, h, pos, normal, parent = this.scene) {
    const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, side: THREE.DoubleSide, depthWrite: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.up.set(0, 0, 1); m.position.copy(V3(...pos)); m.lookAt(V3(...pos).add(V3(...normal))); parent.add(m); m.renderOrder = 5; return m;
  }
  addPlaque(text1, text2, w, h, pos, normal, parent = this.scene) {
    return this.planeLabel(plaqueTexture(text1, text2), w, h, pos, normal, parent);
  }
  addGauge(x, y, z, normal, radius = .12, parent = this.scene) {
    const n = V3(...normal).normalize();
    const body = this.cylX(radius * .9, radius * .9, .075, x, y, z, this.M.steelSatin, parent, 24);
    body.quaternion.setFromUnitVectors(V3(1, 0, 0), n);
    const ring = this.torus(radius, radius * .13, x + n.x * .044, y + n.y * .044, z + n.z * .044, this.M.steel, parent, normal, 32);
    const face = new THREE.Mesh(new THREE.CircleGeometry(radius * .87, 32), new THREE.MeshBasicMaterial({ map: this.dialTex, toneMapped: false }));
    face.up.set(0, 0, 1); face.position.copy(V3(x, y, z).add(n.clone().multiplyScalar(.046))); face.lookAt(face.position.clone().add(n)); parent.add(face);
    return { body, ring, face };
  }
  addWheel(x, y, z, axis = 'z', radius = .105, parent = this.scene, color = null) {
    const m = this.torus(radius, radius * .14, x, y, z, color || this.M.red, parent, axis === 'z' ? [0, 0, 1] : axis === 'x' ? [1, 0, 0] : [0, 1, 0], 24);
    // spokes in the wheel plane (local XY before orientation)
    const axisV = axis === 'z' ? V3(0, 0, 1) : axis === 'x' ? V3(1, 0, 0) : V3(0, 1, 0);
    for (let k = 0; k < 2; k++) {
      const g = new THREE.BoxGeometry(radius * 1.75, radius * .11, radius * .11);
      const s = new THREE.Mesh(g, color || this.M.red); s.position.copy(V3(x, y, z));
      s.quaternion.setFromUnitVectors(V3(0, 0, 1), axisV); s.rotateZ(k * Math.PI / 2); s.castShadow = false; parent.add(s);
    }
    return m;
  }
  boltRingZ(x, y, z, r, n, mat = this.M.steelDark, parent = this.scene) {
    for (let i = 0; i < n; i++) { const a = i / n * TAU; this.cylZ(.022, .022, .032, x + Math.cos(a) * r, y + Math.sin(a) * r, z, mat, parent, 8); }
  }
  boltRingX(x, y, z, r, n, mat = this.M.steelDark, parent = this.scene) {
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, yy = y + Math.cos(a) * r, zz = z + Math.sin(a) * r;
      const b = this.cylX(.022, .022, .035, x, yy, zz, mat, parent, 8); b.castShadow = false;
    }
  }

  addPlinth(x, y, w, d, h = .12) {
    this.box(w, d, h, x, y, h / 2, this.M.concrete, this.scene, true, true);
    this.box(w + .035, d + .035, .022, x, y, .013, this.M.concreteDark, this.scene, false, true);
    return h;
  }

  buildRoom() {
    const { width: W, depth: D, height: H } = this.mission.scene.room;
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTexture(this.mission), roughness: .46, metalness: .22, envMapIntensity: .75 });
    const floor = this.add(new THREE.PlaneGeometry(12.8, 8.8), floorMat, 0, 0, 0, this.scene, false, true); floor.receiveShadow = true;
    // perimeter curb / floor edge shadow line
    this.box(W + .24, .055, .06, 0, D / 2 - .02, .03, this.M.trim, this.scene, false);
    this.box(W + .24, .055, .06, 0, -D / 2 + .02, .03, this.M.trim, this.scene, false);
    this.box(.055, D + .12, .06, W / 2 - .02, 0, .03, this.M.trim, this.scene, false);
    this.box(.055, D + .12, .06, -W / 2 + .02, 0, .03, this.M.trim, this.scene, false);
    // four wall slabs and inner decorative skin
    const t = .16, h2 = H / 2;
    this.box(t, D + .3, H, -W / 2 - t / 2, 0, h2, this.M.wall, this.scene, false, true);
    this.box(t, D + .3, H, W / 2 + t / 2, 0, h2, this.M.wall, this.scene, false, true);
    this.box(W + .3, t, H, 0, -D / 2 - t / 2, h2, this.M.wall, this.scene, false, true);
    this.box(W + .3, t, H, 0, D / 2 + t / 2, h2, this.M.wall, this.scene, false, true);
    // dado bands
    const dz = .52, dh = 1.04;
    this.box(.026, D, dh, -W / 2 + .014, 0, dz, this.M.dado, this.scene, false, true);
    this.box(.026, D, dh, W / 2 - .014, 0, dz, this.M.dado, this.scene, false, true);
    this.box(W, .026, dh, 0, -D / 2 + .014, dz, this.M.dado, this.scene, false, true);
    // dado trims
    for (const z of [.05, 1.055]) {
      this.box(.035, D, .035, -W / 2 + .028, 0, z, this.M.trim, this.scene, false);
      this.box(.035, D, .035, W / 2 - .028, 0, z, this.M.trim, this.scene, false);
      this.box(W, .035, .035, 0, -D / 2 + .028, z, this.M.trim, this.scene, false);
    }
    // vertical wall pilasters / panel seams
    for (let x = -4.8; x <= 4.81; x += 1.6) {
      this.box(.10, .065, H - 1.24, x, -D / 2 + .05, 1.18 + (H - 1.24) / 2, this.M.trim, this.scene, false);
    }
    for (let y = -2.8; y <= 2.81; y += 1.4) {
      this.box(.065, .10, H - 1.24, -W / 2 + .05, y, 1.18 + (H - 1.24) / 2, this.M.trim, this.scene, false);
      this.box(.065, .10, H - 1.24, W / 2 - .05, y, 1.18 + (H - 1.24) / 2, this.M.trim, this.scene, false);
    }
    // north louver ventilation band
    this.box(9.3, .025, 1.02, .1, -D / 2 + .034, 2.85, this.M.cast, this.scene, false);
    for (let z = 2.39; z < 3.34; z += .082) this.box(9.12, .036, .046, .1, -D / 2 + .064, z, this.M.steelSatin, this.scene, false);
    // side wall service conduit and emergency box (background only)
    this.box(.06, .46, .64, -W / 2 + .045, 2.3, 1.46, this.M.steelSatin, this.scene, false);
    this.box(.064, .31, .035, -W / 2 + .08, 2.3, 1.54, this.M.red, this.scene, false);
    // front double door and exit sign (behind hero camera; visible in free orbit)
    this.box(1.56, .055, 2.28, -4.38, D / 2 - .035, 1.16, this.M.steelSatin, this.scene, false, true);
    this.box(.032, .062, 2.22, -4.38, D / 2 - .072, 1.16, this.M.trim, this.scene, false);
    for (const x of [-4.72, -4.04]) {
      this.box(.06, .05, .28, x, D / 2 - .078, 1.18, this.M.cast, this.scene, false);
      this.box(.56, .018, .34, x, D / 2 - .068, .53, this.M.steelDark, this.scene, false);
    }
    const exitTex = canvasTexture(512, 160, (g, Wc, Hc) => {
      g.fillStyle = '#082b22'; g.fillRect(0, 0, Wc, Hc); g.strokeStyle = '#2fbf8f'; g.lineWidth = 9; g.strokeRect(7, 7, Wc - 14, Hc - 14);
      g.fillStyle = '#65f2bf'; g.font = '700 66px "Microsoft YaHei", sans-serif'; g.textAlign = 'center'; g.fillText('安全出口  EXIT  →', Wc / 2, 104);
    });
    this.planeLabel(exitTex, 1.1, .34, [-4.38, D / 2 - .087, 2.52], [0, -1, 0]);

    // ceiling slab, steel beams, fixtures
    const ceil = this.add(new THREE.PlaneGeometry(W + .3, D + .3), this.M.ceiling, 0, 0, H, this.scene, false, true); ceil.rotation.x = Math.PI;
    for (const y of [-3.1, -1.55, 0, 1.55, 3.1]) this.box(W, .13, .19, 0, y, H - .13, this.M.trim, this.scene, false, true);
    for (const x of [-4.6, -2.3, 0, 2.3, 4.6]) this.box(.11, D, .15, x, 0, H - .255, this.M.trim, this.scene, false, true);
    for (const x of [-3.4, 0, 3.4]) for (const y of [-1.8, 1.55]) {
      this.box(1.24, .37, .075, x, y, H - .36, this.M.steelDark, this.scene, false);
      this.box(1.13, .28, .024, x, y, H - .40, this.M.lamp, this.scene, false);
      const pl = new THREE.PointLight(0xe8f5ff, 18, 7.5, 2); pl.position.set(x, y, H - .56); this.scene.add(pl);
    }
    // small exhaust fan grille on east wall
    this.torus(.29, .045, W / 2 - .045, -2.4, 3.15, this.M.steelDark, this.scene, [-1, 0, 0], 32);
    this.cylX(.23, .23, .04, W / 2 - .03, -2.4, 3.15, this.M.cast, this.scene, 28);
    for (let k = 0; k < 5; k++) { const bar = this.box(.03, .52, .035, W / 2 - .055, -2.4, 2.94 + k * .105, this.M.steelDark, this.scene, false); }
  }

  buildPipesAndCeiling() {
    const { M } = this;
    // silver duct under ceiling at rear
    this.box(6.8, .42, .30, -1.35, -3.46, 3.63, M.steelSatin, this.scene, false);
    for (const x of [-4.0, -2.3, -.55, 1.2]) this.box(.075, .46, .34, x, -3.46, 3.63, M.steelDark, this.scene, false);
    // parallel insulated headers at rear high level
    this.tube([[-5.55, -3.72, 3.28], [-4.9, -3.72, 3.28], [-4.4, -3.72, 3.14], [2.45, -3.72, 3.14], [2.95, -3.72, 2.98]], .145, M.insulation, this.scene, 14, 90);
    this.tube([[-5.55, -3.36, 3.12], [-4.8, -3.36, 3.12], [4.35, -3.36, 3.12], [4.92, -3.36, 2.88]], .11, M.insulationDark, this.scene, 14, 90);
    // thin blue/steel lines and hangers
    this.tube([[-5.6, -3.9, 2.98], [5.1, -3.9, 2.98]], .05, M.bluePipe, this.scene, 10, 80);
    for (const x of [-4.6, -2.8, -.9, 1.0, 2.9, 4.6]) {
      this.cylZ(.022, .022, .88, x, -3.72, 3.7, M.steelDark, this.scene, 10);
      this.box(.08, .43, .055, x, -3.52, 3.31, M.steelDark, this.scene, false);
    }
    // cable tray along east upper wall
    this.box(.28, 4.9, .075, 5.74, .0, 3.63, M.steelDark, this.scene, false);
    for (let i = 0; i < 3; i++) this.cylY(.035, .035, 4.7, 5.67 + i * .065, 0, 3.70, i === 1 ? M.black : M.bluePipe, this.scene, 10);
    // hanging valve tags / line markers near rear
    const tag = canvasTexture(360, 130, (g, W, H) => { g.fillStyle = '#e6edf0'; g.fillRect(0, 0, W, H); g.strokeStyle = '#31515d'; g.lineWidth = 7; g.strokeRect(6, 6, W - 12, H - 12); g.fillStyle = '#163644'; g.font = '700 48px "Microsoft YaHei", sans-serif'; g.textAlign = 'center'; g.fillText('循环水回水母管', W / 2, 84); });
    this.planeLabel(tag, .86, .31, [-.65, -3.88, 3.18], [0, -1, 0]);
  }

  buildAllEquipment() {
    const byId = Object.fromEntries(this.mission.stops.map(s => [s.id, s]));
    this.buildPump(byId.P01, 'P-101A', '1# 循环水泵', 2.82);
    this.buildPump(byId.P02, 'P-101B', '2# 循环水泵', 2.60, byId.P02.anomaly === 'guard_oil');
    this.buildTank(byId.P03);
    this.buildFilters(byId.P04);
    this.buildExchanger(byId.P05);
    this.buildVFD(byId.P06);
  }

  buildPump(st, code, label, riserZ, guardMissing = false) {
    const { M } = this;
    const g = new THREE.Group(); this.scene.add(g);
    const cx = st.footprint.x, cy = st.footprint.y;
    g.position.set(cx, cy, 0);
    // base
    this.addPlinth(cx, cy, 2.26, 1.13, .12);
    this.box(2.04, .86, .085, 0, 0, .163, M.steelDark, g);
    for (const x of [-.82, .72]) for (const y of [-.31, .31]) this.cylZ(.032, .032, .035, x, y, .215, M.steelSatin, g, 10);
    // motor (west end)
    const mz = .605, mx = -.58;
    this.cylX(.245, .245, .74, mx, 0, mz, M.green, g, 32);
    for (let i = 0; i < 10; i++) this.cylX(.282, .282, .028, -.90 + i * .071, 0, mz, M.greenDark, g, 28);
    this.cylX(.24, .24, .045, -1.0, 0, mz, M.cast, g, 28);
    this.cylX(.13, .20, .095, -1.045, 0, mz, M.steelDark, g, 24);
    this.box(.26, .22, .13, -.60, 0, mz + .27, M.greenDark, g);
    this.box(.17, .165, .025, -.60, 0, mz + .343, M.steelDark, g, false);
    this.box(.055, .035, .27, -.83, -.245, mz, M.steelSatin, g);
    // coupling area: normal pumps keep the red guard; the abnormal pump has it removed
    if (!guardMissing) {
      this.cylX(.195, .195, .33, -.105, 0, mz, M.red, g, 28);
      for (const x of [-.27, .06]) this.torus(.198, .027, x, 0, mz, M.red, g, [1, 0, 0], 28);
    } else {
      this.cylX(.095, .095, .34, -.105, 0, mz, M.steelDark, g, 24);       // exposed shaft / coupling
      for (const x of [-.20, -.105, -.015]) this.torus(.145, .024, x, 0, mz, M.steelSatin, g, [1, 0, 0], 24);
      this.cylX(.14, .14, .055, -.055, 0, mz, M.cast, g, 24);
      this.boltRingX(-.235, 0, mz, .11, 6, M.steelDark, g);
      // the removed red guard was set down on the floor beside the abnormal pump
      this.cylX(.19, .19, .33, -.70, -.775, .20, M.red, g, 28);
      for (const x of [-.86, -.54]) this.torus(.192, .026, x, -.775, .20, M.red, g, [1, 0, 0], 28);
      // dark oil seepage on the plinth, skid top and floor in front of the coupling
      const oil = (mat, x, y, z, sx, sy) => {
        const p = new THREE.Mesh(new THREE.CircleGeometry(1, 40), mat); p.position.set(x, y, z); p.scale.set(sx, sy, 1); p.renderOrder = 4; g.add(p);
      };
      oil(M.oil, -.08, -.69, .019, .36, .12);
      oil(M.oilSheen, .12, -.66, .016, .31, .1);
      oil(M.oil, -.08, -.365, .209, .27, .05);
      oil(M.oilSheen, -.28, -.72, .015, .16, .07);
    }
    // pump volute and bearing housing (east end)
    this.cylX(.225, .225, .26, .17, 0, mz, M.blueDark, g, 32);
    const vol = this.sphere(.44, .49, 0, mz, M.blue, g, 1.0, .92, .92, 32);
    const ringMat = M.blueDark;
    this.cylX(.385, .385, .21, .61, 0, mz, M.blue, g, 36);
    this.torus(.40, .037, .723, 0, mz, M.blueDark, g, [1, 0, 0], 36);
    this.torus(.40, .027, .507, 0, mz, M.blueDark, g, [1, 0, 0], 36);
    this.cylX(.33, .33, .07, .746, 0, mz, M.blueDark, g, 32);
    this.boltRingX(.787, 0, mz, .305, 10, M.steel, g);
    // casing plugs/bolts around volute front
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU + .35;
      this.sphere(.037, .762, Math.cos(a) * .305, mz + Math.sin(a) * .305, M.steelDark, g, 1, 1, 1, 12);
    }
    // pump feet and bearing pedestal
    this.box(.60, .73, .075, .48, 0, .26, M.blueDark, g);
    this.box(.25, .87, .13, .47, 0, .205, M.steelDark, g);
    this.box(.32, .24, .224, .48, 0, .365, M.blueDark, g);
    for (const y of [-.31, .31]) this.box(.20, .08, .18, .50, y, .31, M.blueDark, g);
    // blue discharge riser & header from pump top
    const bx = cx + .60, by = cy;
    const startZ = mz + .40;
    this.tube([[bx, by, startZ], [bx, by, riserZ - .34], [bx, by - .13, riserZ - .12], [bx, by - .45, riserZ], [bx, -3.42, riserZ], [bx + 2.15, -3.42, riserZ]], .102, M.bluePipe, this.scene, 14, 92);
    this.cylZ(.155, .155, .065, bx, by, startZ + .07, M.blueDark, this.scene, 28);
    this.torus(.114, .025, bx, by, riserZ - .46, M.blueDark, this.scene, [0, 0, 1], 26);
    this.torus(.108, .023, bx, -3.42, riserZ, M.blueDark, this.scene, [1, 0, 0], 26);
    this.addGauge(bx + .15, by + .02, 1.36, [1, 0, .12], .112);
    this.cylX(.035, .035, .2, bx + .065, by + .02, 1.36, M.steelSatin, this.scene, 12);
    // small drain/vent valves
    this.cylZ(.036, .036, .20, .60, -.19, .45, M.blueDark, g, 16);
    this.addWheel(.60, -.19, .56, 'z', .062, g, M.red);
    // nameplate on north-facing base edge
    this.addPlaque(code, label, .62, .215, [cx + .10, cy - .445, .40], [0, -1, 0]);
  }

  buildTank(st) {
    const { M } = this; const g = new THREE.Group(); this.scene.add(g); const cx = st.footprint.x, cy = st.footprint.y;
    g.position.set(cx, cy, 0);
    this.addPlinth(cx, cy, 1.35, 1.25, .12);
    // support skirt / legs
    this.cylZ(.43, .45, .14, 0, 0, .22, M.steelDark, g, 32);
    this.cylZ(.52, .52, .07, 0, 0, .305, M.blueDark, g, 40);
    // vessel barrel and domed ends
    this.cylZ(.53, .53, 1.36, 0, 0, 1.03, M.blue, g, 48);
    const top = this.sphere(.53, 0, 0, 1.71, M.blue, g, 1, 1, .55, 44);
    const bot = this.sphere(.53, 0, 0, .35, M.blue, g, 1, 1, .43, 44);
    for (const z of [.37, .69, 1.43, 1.72]) this.torus(.535, .019, 0, 0, z, M.blueDark, g, [0, 0, 1], 48);
    // weld seams + painted band
    this.cylZ(.538, .538, .035, 0, 0, 1.16, M.blueLight, g, 48);
    // top nozzle & safety valve
    this.cylZ(.12, .12, .19, 0, 0, 2.075, M.blueDark, g, 24);
    this.cylZ(.165, .165, .035, 0, 0, 2.175, M.steelSatin, g, 28);
    this.cylZ(.055, .055, .23, .10, -.02, 2.23, M.steelDark, g, 18);
    this.sphere(.085, .10, -.02, 2.36, M.red, g, 1, 1, 1, 18);
    // front gauge on south face
    const gy = cy - (cy > 0 ? -0.53 : 0.53) * 0; // local: front is +Y
    this.addGauge(.05, .542, 1.46, [.15, 1, .08], .135, g);
    this.cylY(.045, .045, .18, .05, .46, 1.46, M.steelSatin, g, 14);
    // front drain/isolation pipe with blue valve + red handwheel
    this.tube([[.42, .30, .48], [.66, .30, .48], [.78, .30, .48], [.78, .30, .80], [.78, .30, 1.15]], .06, M.bluePipe, g, 12, 34);
    this.sphere(.095, .78, .30, .80, M.blueDark, g, 1, 1, 1, 22);
    this.cylY(.025, .025, .18, .78, .30, .98, M.steelSatin, g, 12);
    this.addWheel(.78, .30, 1.06, 'y', .105, g, M.red);
    const wx = cx + .78, wy = cy + .30;
    this.tube([[wx, wy, 1.15], [wx, wy, 2.44], [wx - .28, wy, 2.60], [cx + .50, -3.28, 2.88]], .062, M.bluePipe, this.scene, 12, 44);
    this.torus(.076, .018, .78, .30, 1.30, M.blueDark, g, [0, 0, 1], 24);
    // bottom side outlet blue elbow to low header
    this.tube([[cx - .46, cy, .52], [cx - .70, cy, .52], [cx - .84, cy, .52], [cx - .84, cy, .38], [cx - .84, -3.18, .38]], .072, M.bluePipe, this.scene, 12, 46);
    this.sphere(.11, -.58, 0, .52, M.blueDark, g, 1, 1, 1, 22);
    this.addPlaque('V-301', '立式稳压罐', .69, .24, [.06, .537, 1.03], [0, 1, 0], g);
    // visible coating failure / rust bloom and run-off streaks on the lower front shell
    const rust = new THREE.Mesh(new THREE.CylinderGeometry(.535, .535, .52, 24, 1, true, Math.PI - .46, .92), M.rustDecal);
    rust.rotation.x = Math.PI / 2; rust.position.set(0, 0, .61); rust.renderOrder = 4; g.add(rust);
    // small tag
    this.box(.22, .015, .14, .28, .52, 1.69, M.steelSatin, g, false);
  }

  buildFilters(st) {
    const { M } = this; const g = new THREE.Group(); this.scene.add(g); const cx = st.footprint.x, cy = st.footprint.y;
    g.position.set(cx, cy, 0);
    this.addPlinth(cx, cy, 1.78, 1.13, .12);
    this.box(1.57, .76, .10, 0, 0, .175, M.steelDark, g);
    const xs = [-.36, .36];
    for (const x of xs) {
      this.cylZ(.285, .285, 1.34, x, .02, 1.01, M.steel, g, 40);
      this.sphere(.285, x, .02, 1.69, M.steel, g, 1, 1, .55, 36);
      this.cylZ(.32, .32, .065, x, .02, .38, M.steelSatin, g, 36);
      this.cylZ(.31, .31, .065, x, .02, 1.66, M.steelSatin, g, 36);
      this.torus(.30, .027, x, .02, 1.48, M.steelDark, g, [0, 0, 1], 36);
      this.torus(.30, .027, x, .02, .56, M.steelDark, g, [0, 0, 1], 36);
      this.boltRingZ(x, .02, 1.70, .265, 10, M.steelDark, g);
      this.cylZ(.075, .075, .09, x, .02, 1.87, M.steelSatin, g, 22);
      for (const fy of [-.12, .16]) this.box(.11, .08, .16, x, fy, .30, M.steelDark, g);
      // level/drain fitting on front
      this.cylY(.048, .048, .13, x, .30, .68, M.steelSatin, g, 16);
      this.sphere(.072, x, .375, .68, M.red, g, 1, 1, 1, 18);
    }
    // lower front header and two blue branch valves
    this.tube([[-.81, .47, .76], [-.62, .47, .64], [0, .47, .64], [.62, .47, .64], [.81, .47, .76]], .073, M.bluePipe, g, 14, 52);
    for (const x of xs) {
      this.tube([[x, .47, .64], [x, .36, .64], [x, .27, .64]], .065, M.bluePipe, g, 12, 16);
      this.torus(.084, .019, x, .38, .64, M.blueDark, g, [0, 1, 0], 24);
      this.sphere(.092, x, .47, .64, M.blueDark, g, 1, 1, 1, 22);
      this.cylY(.025, .025, .18, x, .47, .78, M.steelSatin, g, 12);
      this.addWheel(x, .47, .87, 'y', .085, g, M.red);
      // bottom branches to header
      this.tube([[x, .02, .37], [x, .20, .34], [x, .36, .34]], .058, M.bluePipe, g, 12, 16);
    }
    // top bridging manifold
    this.tube([[-.56, .02, 1.92], [-.36, .02, 2.02], [.36, .02, 2.02], [.56, .02, 1.92]], .072, M.bluePipe, g, 14, 42);
    this.tube([[cx - .52, cy + .02, 2.02], [cx - .52, cy + .02, 2.35], [cx - .52, cy + .02, 2.70], [cx - .52, -3.3, 2.98]], .065, M.bluePipe, this.scene, 12, 40);
    // pressure differential gauge center front
    this.addGauge(0, .48, 1.14, [0, 1, 0], .11, g);
    this.cylY(.035, .035, .10, 0, .42, 1.14, M.steelSatin, g, 14);
    this.addPlaque('F-201', '双联滤水器', .69, .24, [-.36, .316, 1.18], [0, 1, 0], g);
  }

  buildExchanger(st) {
    const { M } = this; const g = new THREE.Group(); this.scene.add(g); const cx = st.footprint.x, cy = st.footprint.y;
    g.position.set(cx, cy, 0);
    this.addPlinth(cx, cy, 1.12, 1.68, .12);
    // saddle beams
    for (const y of [-.53, .53]) this.box(.83, .11, .15, -.06, y, .255, M.steelDark, g);
    // plate pack (stacked along X)
    for (let i = 0; i < 17; i++) {
      const mat = i % 2 ? M.steelSatin : M.steelDark;
      this.box(.018, 1.25, 1.34, -.245 + i * .023, 0, 1.02, mat, g, i % 2 === 0);
    }
    // front pressure plate (west-facing)
    this.box(.125, 1.00, 1.15, -.385, 0, 1.02, M.steel, g);
    this.box(.035, .86, 1.00, -.456, 0, 1.02, M.steelSatin, g);
    // rear frame
    this.box(.095, 1.27, 1.38, -.005, 0, 1.02, M.steelDark, g);
    this.box(.055, 1.08, 1.20, .049, 0, 1.02, M.steelSatin, g);
    // four tie rods with nuts
    for (const y of [-.57, .57]) for (const z of [.46, 1.58]) {
      this.cylX(.035, .035, .93, -.19, y, z, M.steelDark, g, 16);
      this.cylX(.066, .066, .065, -.48, y, z, M.steelSatin, g, 20);
      this.cylX(.066, .066, .065, .10, y, z, M.steelSatin, g, 20);
    }
    // lifting lugs/frame top and bottom
    this.box(.82, .11, .08, -.19, -.64, .31, M.steelDark, g);
    this.box(.82, .11, .08, -.19, .64, .31, M.steelDark, g);
    // front nozzles and blue pipes
    for (const z of [.62, 1.38]) {
      this.cylX(.12, .12, .25, -.54, 0, z, M.bluePipe, g, 28);
      this.torus(.14, .024, -.66, 0, z, M.blueDark, g, [1, 0, 0], 28);
      this.torus(.14, .024, -.50, 0, z, M.blueDark, g, [1, 0, 0], 28);
      this.boltRingX(-.675, 0, z, .112, 8, M.steel, g);
    }
    // world-space process pipes from the exchanger nozzles (group is translated)
    const nx = cx - .67, ny = cy;
    this.tube([[nx, ny, 1.38], [nx - .13, ny, 1.38], [nx - .32, ny, 1.38], [nx - .44, ny, 1.48], [nx - .44, -2.72, 2.82], [nx - .44, -3.12, 2.95]], .085, M.bluePipe, this.scene, 14, 72);
    this.sphere(.108, nx - .31, ny, 1.38, M.blueDark, this.scene, 1, 1, 1, 24);
    this.torus(.108, .022, nx - .44, ny, 1.78, M.blueDark, this.scene, [0, 0, 1], 28);
    this.cylZ(.025, .025, .22, nx - .31, ny, 1.56, M.steelSatin, this.scene, 12);
    this.addWheel(nx - .31, ny, 1.66, 'z', .095, this.scene, M.red);
    this.addGauge(nx - .56, ny + .01, 1.55, [-.35, 0, 1], .115, this.scene);
    this.tube([[nx, ny, .62], [nx - .16, ny, .62], [nx - .32, ny, .62], [nx - .32, ny, .44], [nx - .32, -2.42, .42], [nx - .32, -3.15, .40]], .078, M.bluePipe, this.scene, 14, 52);
    // abnormal condition: visible drips below the lower nozzle flange and a blue-green puddle
    const puddle = (x, y, sx, sy, z = .014) => { const p = new THREE.Mesh(new THREE.CircleGeometry(1, 48), M.leak); p.position.set(x, y, z); p.scale.set(sx, sy, 1); p.renderOrder = 4; this.scene.add(p); };
    puddle(nx - .09, ny + .035, .32, .18);
    puddle(nx - .24, ny + .16, .13, .07, .0135);
    puddle(nx + .03, ny - .16, .10, .05, .0135);
    for (const [dx, dy, z, r, len] of [[-.01, -.01, .535, .021, .045], [-.06, .015, .47, .017, .035], [-.035, -.035, .405, .024, .055], [-.085, .02, .335, .016, .032], [-.02, .01, .262, .019, .038]]) {
      this.sphere(r, nx + dx, ny + dy, z, M.leakDrop, this.scene, .78, .78, len / r * .5, 16);
    }
    // nameplate on west face of cover
    this.addPlaque('E-401', '板式换热器', .68, .235, [-.479, .08, 1.10], [-1, 0, 0], g);
    // tiny tag strip
    this.box(.015, .26, .11, -.48, -.35, 1.60, M.steelSatin, g, false);
  }

  buildVFD(st) {
    const { M } = this; const g = new THREE.Group(); this.scene.add(g);
    const cx = 5.58, cy = 2.14;
    this.addPlinth(cx - .02, cy, .72, 1.56, .10);
    const ys = [cy - .32, cy + .32];
    ys.forEach((y, idx) => {
      const id = idx === 0 ? '01' : '02';
      this.box(.56, .60, 2.02, cx, y, 1.115, M.steelSatin, g);
      this.box(.60, .64, .075, cx, y, 2.16, M.steelDark, g);
      // front west-facing door skin
      this.box(.028, .535, 1.88, cx - .295, y, 1.12, M.steel, g);
      for (const z of [.25, 2.02]) this.box(.038, .54, .035, cx - .30, y, z, M.steelDark, g, false);
      // door seam trim
      this.box(.012, .012, 1.78, cx - .314, y + .262, 1.11, M.steelDark, g, false);
      this.box(.012, .512, .012, cx - .314, y, 2.025, M.steelDark, g, false);
      // hinges
      for (const z of [.55, 1.12, 1.70]) this.box(.026, .055, .13, cx - .32, y - .285, z, M.steelDark, g, false);
      // handle
      this.box(.045, .03, .24, cx - .325, y + .205, 1.13, M.cast, g, false);
      // HMI screen
      this.box(.035, .39, .52, cx - .318, y + .015, 1.64, M.screenDark, g, false);
      const tex = screenTexture(id, idx === 0 ? '1# 循环水泵变频器' : '2# 循环水泵变频器');
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(.335, .435), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      scr.up.set(0, 0, 1); scr.position.set(cx - .339, y + .015, 1.64); scr.lookAt(cx - 2, y + .015, 1.64); g.add(scr);
      // buttons and LEDs under screen
      for (let j = 0; j < 3; j++) this.cylX(.018, .018, .02, cx - .344, y - .065 + j * .065, 1.325, j === 0 ? M.greenLed : j === 1 ? M.redLed : M.amberLed, g, 16);
      this.box(.042, .18, .045, cx - .332, y + .10, 1.32, M.cast, g, false);
      // lower ventilation slots
      for (let j = 0; j < 5; j++) this.box(.012, .38, .018, cx - .314, y, .62 + j * .045, M.steelDark, g, false);
      // cabinet ID plate
      const t = canvasTexture(320, 100, (gc, W, H) => { gc.fillStyle = '#1c2e38'; gc.fillRect(0, 0, W, H); gc.fillStyle = '#bfeaf4'; gc.font = '700 44px Bahnschrift, sans-serif'; gc.textAlign = 'center'; gc.fillText('VFD-' + id, W / 2, 53); gc.font = '20px "Microsoft YaHei", sans-serif'; gc.fillStyle = '#8fc4d6'; gc.fillText('循环水泵变频控制', W / 2, 82); });
      this.planeLabel(t, .30, .094, [cx - .339, y, 1.92], [-1, 0, 0], g);
      // top cable conduit
      this.cylZ(.045, .045, 1.05, cx + .04, y - .12, 2.69, M.steelDark, this.scene, 14);
      this.torus(.055, .013, cx + .04, y - .12, 2.20, M.steelSatin, this.scene, [0, 0, 1], 20);
    });
    // warning label
    const warnTex = canvasTexture(240, 150, (gc, W, H) => { gc.fillStyle = '#e9c23d'; gc.fillRect(0, 0, W, H); gc.strokeStyle = '#1e2528'; gc.lineWidth = 10; gc.strokeRect(7, 7, W - 14, H - 14); gc.fillStyle = '#192226'; gc.beginPath(); gc.moveTo(W / 2, 20); gc.lineTo(W - 50, H - 30); gc.lineTo(50, H - 30); gc.closePath(); gc.fill(); gc.fillStyle = '#e9c23d'; gc.font = '700 56px sans-serif'; gc.textAlign = 'center'; gc.fillText('!', W / 2, H - 44); });
    this.planeLabel(warnTex, .16, .10, [cx - .339, cy - .32, 1.45], [-1, 0, 0], g);
    // bottom cable entries
    for (const y of [cy - .22, cy, cy + .22]) this.cylZ(.032, .032, .10, cx - .08, y, .105, M.blackRubber, g, 12);
  }

  async loadRobot() {
    const root = new THREE.Group(); this.scene.add(root); this.robotRoot = root;
    const holder = new THREE.Group(); holder.rotation.x = Math.PI / 2; holder.scale.setScalar(1.08); root.add(holder); this.robotHolder = holder;
    const gltf = await new GLTFLoader().loadAsync('./assets/go2.glb');
    const dog = gltf.scene; holder.add(dog);
    dog.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) { if (m) { m.envMapIntensity = 1.15; m.needsUpdate = true; } }
    });
    const base = dog.getObjectByName('Go2_base_pose'); this.robotBase = base; this.baseZ = base ? base.position.z : 0.358;
    for (const leg of ['FL', 'FR', 'RL', 'RR']) for (const seg of ['thigh', 'calf']) {
      const n = dog.getObjectByName(`${leg}_${seg}_joint`); if (n) this.robotJoints[`${leg}_${seg}`] = { node: n, base: n.rotation.y };
    }
    // compute foot plane in world Z after transforms
    root.position.set(0, 0, 0); root.rotation.z = 0; this.scene.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(root);
    this.robotLift = -bb.min.z + .012;
    this.robotSize = bb.getSize(new THREE.Vector3());
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x66e9ff, transparent: true, opacity: .48, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
    this.halo = new THREE.Mesh(new THREE.RingGeometry(.42, .44, 64), ringMat); this.halo.position.z = .018; this.halo.renderOrder = 2; this.scene.add(this.halo);
    this.haloOuter = new THREE.Mesh(new THREE.RingGeometry(.48, .495, 64), new THREE.MeshBasicMaterial({ color: 0x66e9ff, transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })); this.haloOuter.position.z = .018; this.scene.add(this.haloOuter);
    const p = this.mission.start;
    this.updateRobot({ x: p.x, y: p.y, heading: p.heading * Math.PI / 180 }, false, 0, 0);
  }

  updateRobot(pose, moving, speed, dt) {
    if (!this.robotRoot) return;
    this.robotRoot.position.set(pose.x, pose.y, pose.z || 0);
    this.robotRoot.rotation.z = pose.heading + Math.PI / 2;
    this.robotRoot.position.z = this.robotLift;
    if (this.halo) { this.halo.position.set(pose.x, pose.y, .018); this.haloOuter.position.set(pose.x, pose.y, .018); }
    const targetW = moving ? 1 : 0; this.gaitWeight += (targetW - this.gaitWeight) * Math.min(1, dt * 6.5);
    if (moving) this.gaitPhase += dt * (7.2 + speed * 2.7);
    const gait = this.gaitWeight * clamp(speed / 0.42, 0, 1), offs = { FL: 0, FR: Math.PI, RL: Math.PI, RR: 0 };
    for (const leg of ['FL', 'FR', 'RL', 'RR']) {
      const ph = this.gaitPhase + offs[leg], th = this.robotJoints[`${leg}_thigh`], ca = this.robotJoints[`${leg}_calf`];
      if (th) th.node.rotation.y = th.base + gait * .32 * Math.sin(ph);
      if (ca) ca.node.rotation.y = ca.base + gait * .24 * Math.sin(ph - .55);
    }
    if (this.robotBase) this.robotBase.position.z = this.baseZ + gait * .011 * Math.sin(this.gaitPhase * 2 + .4) + (1 - gait) * .003 * Math.sin(performance.now() * .0018);
  }

  setCamera(eye, target, fov) {
    this.camera.position.set(eye[0], eye[1], eye[2]); this.camera.up.set(0, 0, 1); this.camera.lookAt(target[0], target[1], target[2]);
    this.camera.fov = fov; this.camera.updateProjectionMatrix();
  }
  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  render() { if (this.renderer && this.scene && this.camera) this.renderer.render(this.scene, this.camera); }
}
