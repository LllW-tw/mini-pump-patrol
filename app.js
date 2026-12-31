import { PumpRoomScene } from './scene.js';

/* Independent mini pump-room inspection logic. No turbine-hall data is used. */
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rad = (d) => d * Math.PI / 180;
const smoothstep = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtClock = (sec) => { sec = Math.max(0, Math.floor(sec)); return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`; };
const fmtNum = (x, d = 1) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(d);
const PUBLIC_STATIC = /\.github\.io$/i.test(location.hostname) || location.protocol === 'file:' || new URLSearchParams(location.search).get('readonly') === '1';
function approachAngle(current, target, dt, rate) {
  let d = ((target - current + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return current + d * (1 - Math.exp(-rate * dt));
}

const state = {
  phase: 'boot', showingHistory: false, inspecting: null, inspectT: 0, inspectProgress: 0,
  legIndex: 0, legS: 0, routeDist: 0, simTime: 0, speedMul: 1, speedNow: 0, battery: 96,
  completed: [], findings: {}, logs: [], lastReport: null, lastActiveId: null,
  pose: { x: 0, y: 0, z: 0, heading: 0 }, visualHeading: 0, camera: null, cameraFree: false, orbit: null, drag: null,
  progress: 0, planDuration: 1, runStartedWall: null, runEndedWall: null, saveOk: null, readOnly: false,
};
let mission = null, scene = null, ready = false, lastFrame = performance.now(), lastHudPaint = 0;
let stopEls = {}, mapStopEls = [], mapGroups = [];

function getStop(id) { return mission.stops.find(s => s.id === id); }
function getLeg(i) { return mission.legs[Math.min(i, mission.legs.length - 1)]; }
function sampleLeg(leg, s) {
  const pts = leg._pts, cum = leg._cum, total = cum[cum.length - 1];
  s = clamp(s, 0, total);
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  const span = Math.max(1e-9, cum[hi] - cum[lo]), t = (s - cum[lo]) / span;
  return { x: lerp(pts[lo][0], pts[hi][0], t), y: lerp(pts[lo][1], pts[hi][1], t), heading: Math.atan2(pts[hi][1] - pts[lo][1], pts[hi][0] - pts[lo][0]) };
}
function preprocessMission() {
  for (const leg of mission.legs) {
    leg._pts = leg.points; const cum = [0];
    for (let i = 1; i < leg.points.length; i++) cum.push(cum[i - 1] + Math.hypot(leg.points[i][0] - leg.points[i - 1][0], leg.points[i][1] - leg.points[i - 1][1]));
    leg._cum = cum;
  }
  state.planDuration = mission.stops.reduce((sum, s) => sum + s.dwell, 0) + mission.legs.reduce((sum, l) => sum + l.length / mission.robot.nominalSpeed, 0);
}
function mapXY(x, y) {
  const m = mission.map;
  return [(x - m.xMin) / (m.xMax - m.xMin) * m.imageW, (m.yMax - y) / (m.yMax - m.yMin) * m.imageH];
}
function addLog(text, cls = '') {
  state.logs.push({ t: state.simTime, text, cls }); renderLogs();
}
function renderLogs() {
  const list = $('#log-list'); list.innerHTML = '';
  for (const e of state.logs) {
    const item = document.createElement('div'); item.className = `log-item ${e.cls || ''}`;
    const tm = document.createElement('span'); tm.className = 'log-time'; tm.textContent = fmtClock(e.t || 0);
    const tx = document.createElement('div'); tx.className = 'log-copy'; tx.textContent = e.text;
    item.append(tm, tx); list.appendChild(item);
  }
  list.scrollTop = list.scrollHeight; $('#log-count').textContent = `${state.logs.length} 条`;
}

function buildStopList() {
  const list = $('#stop-list'); list.innerHTML = '';
  mission.stops.forEach((stop, idx) => {
    const el = document.createElement('div'); el.className = 'stop-card'; el.dataset.id = stop.id;
    el.innerHTML = `<div class="stop-rail"><span>${String(idx + 1).padStart(2, '0')}</span></div><div class="stop-body"><div class="stop-head"><span class="stop-code">${escapeHtml(stop.id)} · ${escapeHtml(stop.code)}</span><span class="outcome-pill"></span></div><div class="stop-name">${escapeHtml(stop.name)}</div><div class="stop-state">等待巡检</div><div class="stop-mini-track"><div class="stop-mini-fill"></div></div></div>`;
    list.appendChild(el);
    stopEls[stop.id] = { root: el, pill: el.querySelector('.outcome-pill'), state: el.querySelector('.stop-state'), mini: el.querySelector('.stop-mini-fill'), name: el.querySelector('.stop-name') };
  });
}
function buildMap() {
  mapGroups = mission.mapStops; const g = $('#map-stops'); g.innerHTML = ''; mapStopEls = [];
  for (const grp of mapGroups) {
    const [px, py] = mapXY(grp.xy[0], grp.xy[1]);
    const ng = document.createElementNS('http://www.w3.org/2000/svg', 'g'); ng.setAttribute('class', 'map-stop pending'); ng.setAttribute('transform', `translate(${px.toFixed(1)} ${py.toFixed(1)})`);
    ng.innerHTML = `<circle class="stop-halo" r="29"/><circle class="stop-dot" r="22"/><text>${escapeHtml(grp.label)}</text>`;
    g.appendChild(ng); mapStopEls.push({ el: ng, grp });
  }
  const parts = []; let first = true;
  for (const leg of mission.legs) for (let i = 0; i < leg.points.length; i++) {
    const p = leg.points[i]; const [x, y] = mapXY(p[0], p[1]);
    parts.push(`${first && i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`); first = false;
  }
  const d = parts.join(' '); $('#route-planned').setAttribute('d', d); $('#route-progress').setAttribute('d', d);
  $('#map-total').textContent = `${mission.totalLength.toFixed(1)} m`; $('#map-clearance').textContent = mission.minPlannedClearance.toFixed(2);
}

function resetMission(silent = false) {
  state.phase = 'idle'; state.showingHistory = false; state.inspecting = null; state.inspectT = 0; state.inspectProgress = 0;
  state.legIndex = 0; state.legS = 0; state.routeDist = 0; state.simTime = 0; state.speedNow = 0; state.battery = mission.robot.startBattery;
  state.completed = []; state.findings = {}; state.logs = []; state.lastReport = null; state.lastActiveId = null;
  state.runStartedWall = null; state.runEndedWall = null; state.saveOk = null; state.readOnly = false;
  state.pose = { x: mission.start.x, y: mission.start.y, z: 0, heading: rad(mission.start.heading) }; state.visualHeading = rad(mission.start.heading);
  state.cameraFree = false; state.orbit = null; state.camera = { ...mission.start.heroCamera, eye: [...mission.start.heroCamera.eye], target: [...mission.start.heroCamera.target] };
  if (scene) scene.setCamera(state.camera.eye, state.camera.target, state.camera.fov);
  document.body.classList.remove('finished', 'scanning', 'has-alerts'); $('#target-tag').classList.remove('visible');
  if (!silent) { addLog(`独立泵房任务 ${mission.missionId} 已就绪 · 等待启动`, 'ok'); addLog('自建 12×8 m 场景校验通过 · 6 台设备 / 25.2 m 闭环', ''); }
  renderLogs(); updateHud(performance.now(), true);
}
function startMission() {
  if (state.phase !== 'idle') return;
  if (state.showingHistory) resetMission(true);
  state.phase = 'running'; state.showingHistory = false; state.lastReport = null; state.runStartedWall = performance.now(); state.runEndedWall = null; state.saveOk = null; state.readOnly = false;
  state.cameraFree = false; state.speedNow = 0; document.body.classList.remove('finished');
  addLog(`巡检任务已下发 · Go2 进入自主设备巡检模式`, 'ok');
  addLog(`独立小型泵房：6 台设备 / 7 段闭合路线 / ${mission.totalLength.toFixed(1)} m`, '');
}
function primaryAction() {
  if (state.phase === 'idle') { if (state.showingHistory) resetMission(true); startMission(); }
  else if (state.phase === 'running') { state.phase = 'paused'; state.speedNow = 0; addLog('任务已暂停 · Go2 驻停，进度已保留', 'warn'); }
  else if (state.phase === 'paused') { state.phase = 'running'; state.lastFrame = performance.now(); addLog('继续执行设备巡检任务', ''); }
  else if (state.phase === 'complete') { resetMission(); startMission(); }
  updateHud(performance.now(), true);
}
function setSpeed(mult) {
  state.speedMul = Number(mult) || 1;
  document.querySelectorAll('.speed-group button').forEach(b => b.classList.toggle('active', Number(b.dataset.speed) === state.speedMul));
}
function setCameraFree(free) {
  state.cameraFree = !!free;
  if (free) {
    const target = [0.15, -0.25, 1.0], eye = state.camera.eye;
    const dx = eye[0] - target[0], dy = eye[1] - target[1], dz = eye[2] - target[2];
    state.orbit = { target, radius: clamp(Math.hypot(dx, dy, dz), 2.2, 6.3), theta: Math.atan2(dy, dx), phi: clamp(Math.asin(dz / Math.max(.1, Math.hypot(dx, dy, dz))), .08, 1.18) };
  }
  const btn = $('#btn-camera'); btn.classList.toggle('free', state.cameraFree); $('#camera-label').textContent = state.cameraFree ? '恢复自动镜头' : '自动镜头';
  updateHud(performance.now(), true);
}
function applyFreeCamera() {
  const o = state.orbit; if (!o) return;
  o.phi = clamp(o.phi, .08, 1.18); o.radius = clamp(o.radius, 2.0, 6.4);
  const cp = Math.cos(o.phi);
  const eye = [clamp(o.target[0] + o.radius * cp * Math.cos(o.theta), -5.78, 5.78), clamp(o.target[1] + o.radius * cp * Math.sin(o.theta), -3.80, 3.80), clamp(o.target[2] + o.radius * Math.sin(o.phi), .34, 3.85)];
  state.camera = { eye, target: [...o.target], fov: 58 };
}

function beginInspection(stop) {
  state.inspecting = stop.id; state.inspectT = 0; state.inspectProgress = 0; state.speedNow = 0;
  state.pose.x = stop.xy[0]; state.pose.y = stop.xy[1];
  addLog(`到达停靠点 · ${stop.id} ${stop.name}，开始实景取证`, '');
  updateHud(performance.now(), true);
}
function completeInspection(stop) {
  const rec = { id: stop.id, code: stop.code, name: stop.name, zone: stop.zone, outcome: stop.outcome, outcomeLabel: stop.outcomeLabel, finding: stop.finding, limits: stop.limits, action: stop.action, checks: [...stop.checks], scannedAtSimSec: Number(state.simTime.toFixed(2)), evidence: `./outputs/stills/${stop.id}.jpg` };
  state.findings[stop.id] = rec; state.completed.push(stop.id);
  addLog(`${stop.id} 取证完成 · ${stop.outcomeLabel}`, stop.outcome === 'verify' ? 'warn' : stop.outcome === 'abnormal' ? 'alert' : 'ok');
  state.inspecting = null; state.inspectT = 0; state.inspectProgress = 0; state.speedNow = 0; state.legIndex++;
  if (state.legIndex >= mission.legs.length) { finishMission(); return; }
  state.legS = 0;
  const nextLeg = mission.legs[state.legIndex];
  if (nextLeg.stopId) addLog(`下一台设备 · ${nextLeg.stopId} ${getStop(nextLeg.stopId).name}（${getStop(nextLeg.stopId).code}）`, '');
  else addLog('6 台设备取证完成 · Go2 沿规划通道自动返航', 'ok');
  updateHud(performance.now(), true);
}
function finishMission() {
  state.phase = 'complete'; state.inspecting = null; state.inspectT = 0; state.inspectProgress = 0; state.speedNow = 0; state.routeDist = mission.totalLength; state.battery = estimatedBattery();
  state.runEndedWall = performance.now();
  state.pose = { x: mission.start.x, y: mission.start.y, z: 0, heading: rad(mission.start.heading) };
  addLog('Go2 已安全返回待命点 · 设备巡检任务完成', 'ok');
  const report = buildReport(); state.lastReport = report;
  if (PUBLIC_STATIC) {
    state.saveOk = true; state.readOnly = true;
    PATROL.lastSave = { ok: true, readonly: true, note: '公开静态站点：本次结果只保留在当前页面，不写回正式报告。' };
    updateHud(performance.now(), true);
    return;
  }
  updateHud(performance.now(), true);
  fetch('./api/save_run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report) })
    .then(r => r.json()).then(j => { state.saveOk = !!j.ok; state.readOnly = !!j.readonly; PATROL.lastSave = j; updateHud(performance.now(), true); })
    .catch(err => { state.saveOk = false; state.readOnly = true; PATROL.lastSave = { ok: false, error: String(err) }; updateHud(performance.now(), true); });
}
function estimatedBattery() { return Number(Math.max(65, mission.robot.startBattery - state.routeDist * .105 - state.simTime * .0125).toFixed(1)); }
function advanceMission(dt) {
  if (state.phase !== 'running') return;
  state.simTime += dt;
  if (state.inspecting) {
    const stop = getStop(state.inspecting); state.inspectT += dt; state.inspectProgress = clamp(state.inspectT / stop.dwell, 0, 1); state.speedNow = 0;
    if (state.inspectT >= stop.dwell) completeInspection(stop);
    return;
  }
  if (state.legIndex >= mission.legs.length) { finishMission(); return; }
  let remaining = mission.robot.nominalSpeed * dt; state.speedNow = mission.robot.nominalSpeed;
  while (remaining > 0 && state.phase === 'running' && state.legIndex < mission.legs.length && !state.inspecting) {
    const leg = mission.legs[state.legIndex], left = Math.max(0, leg.length - state.legS);
    if (remaining < left) { state.legS += remaining; state.routeDist += remaining; remaining = 0; }
    else {
      state.routeDist += left; state.legS = leg.length; remaining -= left;
      if (leg.stopId) { beginInspection(getStop(leg.stopId)); remaining = 0; }
      else { state.legIndex++; state.legS = 0; if (state.legIndex >= mission.legs.length) finishMission(); }
    }
  }
  state.battery = estimatedBattery();
}
function computeProgress() {
  if (state.phase === 'idle') return state.showingHistory ? 100 : 0;
  if (state.phase === 'complete') return 100;
  const speed = mission.robot.nominalSpeed;
  let done = 0;
  for (const id of state.completed) done += getStop(id).dwell;
  for (let i = 0; i < state.legIndex && i < mission.legs.length; i++) done += mission.legs[i].length / speed;
  if (state.legIndex < mission.legs.length) {
    const leg = mission.legs[state.legIndex];
    const frac = state.inspecting || state.legS >= leg.length ? 1 : clamp(state.legS / leg.length, 0, 1);
    done += leg.length / speed * frac;
  }
  if (state.inspecting) done += clamp(state.inspectT, 0, getStop(state.inspecting).dwell);
  return clamp(done / state.planDuration * 100, 0, 99.6);
}

function updatePose(dt) {
  if (state.phase === 'running' && state.legIndex < mission.legs.length) {
    const leg = mission.legs[state.legIndex];
    if (!state.inspecting) {
      const p = sampleLeg(leg, state.legS), ahead = sampleLeg(leg, Math.min(leg.length, state.legS + .16));
      let h = Math.atan2(ahead.y - p.y, ahead.x - p.x);
      if (Math.hypot(ahead.x - p.x, ahead.y - p.y) < 1e-4) h = state.pose.heading;
      state.pose = { x: p.x, y: p.y, z: 0, heading: h };
      state.visualHeading = approachAngle(state.visualHeading, h, dt, 10);
    } else {
      const stop = getStop(state.inspecting); state.pose.x = stop.xy[0]; state.pose.y = stop.xy[1];
      const hr = Math.atan2(stop.anchor[1] - state.pose.y, stop.anchor[0] - state.pose.x);
      state.pose.heading = hr; state.visualHeading = approachAngle(state.visualHeading, hr, dt, 4.2);
    }
  } else if (state.phase === 'idle' || state.phase === 'complete') {
    state.pose = { x: mission.start.x, y: mission.start.y, z: 0, heading: rad(mission.start.heading) };
    state.visualHeading = approachAngle(state.visualHeading, rad(mission.start.heading), dt, 3.0);
  }
}
function trackingCamera() {
  const leg = mission.legs[state.legIndex];
  const trail = sampleLeg(leg, Math.max(0, state.legS - 1.2));
  const look = sampleLeg(leg, Math.min(leg.length, state.legS + .42));
  return { eye: [trail.x, trail.y, 1.38], target: [look.x, look.y, .58], fov: 58 };
}
function updateCamera(dt) {
  if (!scene) return;
  if (state.cameraFree) { applyFreeCamera(); scene.setCamera(state.camera.eye, state.camera.target, state.camera.fov); return; }
  let desired = null, rate = 1.8;
  if (state.inspecting) { desired = getStop(state.inspecting).camera; rate = 2.6; }
  else if (state.phase === 'running' && state.legIndex < mission.legs.length) { desired = trackingCamera(); rate = 3.2; }
  else if (state.phase === 'idle' || state.phase === 'complete') { desired = mission.start.heroCamera; rate = 1.75; }
  if (!desired) { scene.setCamera(state.camera.eye, state.camera.target, state.camera.fov); return; }
  if (!state.camera) state.camera = { eye: [...desired.eye], target: [...desired.target], fov: desired.fov };
  const a = 1 - Math.exp(-rate * dt);
  state.camera.eye = lerp3(state.camera.eye, desired.eye, a); state.camera.target = lerp3(state.camera.target, desired.target, a); state.camera.fov = lerp(state.camera.fov, desired.fov, a);
  scene.setCamera(state.camera.eye, state.camera.target, state.camera.fov);
}
function updateTargetTag() {
  const tag = $('#target-tag');
  if (!state.inspecting || state.phase !== 'running') { tag.classList.remove('visible'); return; }
  const stop = getStop(state.inspecting); const v = new (scene.camera.position.constructor)(stop.anchor[0], stop.anchor[1], stop.anchor[2]).project(scene.camera);
  if (v.z > 1 || v.x < -1.05 || v.x > 1.05 || v.y < -1.05 || v.y > 1.05) { tag.classList.remove('visible'); return; }
  const x = (v.x * .5 + .5) * window.innerWidth, y = (-v.y * .5 + .5) * window.innerHeight;
  tag.style.left = `${x}px`; tag.style.top = `${Math.max(90, y)}px`; $('#target-tag-text').textContent = `${stop.id} · ${stop.short} · 实景定位`; tag.classList.add('visible');
}

function updateHud(now, force = false) {
  if (!mission) return;
  const pct = computeProgress(); state.progress = pct;
  const activeId = state.phase === 'running' ? (state.inspecting || getLeg(state.legIndex)?.stopId || null) : null;
  let ok = 0, verify = 0, alerts = 0, done = 0;
  for (const stop of mission.stops) {
    const found = state.findings[stop.id], completed = !!found, isActive = stop.id === activeId;
    if (found) { if (found.outcome === 'abnormal') alerts++; else if (found.outcome === 'verify') verify++; else ok++; }
    done += completed ? 1 : 0;
    const el = stopEls[stop.id]; el.root.classList.toggle('done', completed); el.root.classList.toggle('active', isActive && !completed); el.root.classList.toggle('verify', completed && found.outcome === 'verify'); el.root.classList.toggle('abnormal', completed && found.outcome === 'abnormal');
    el.pill.classList.remove('ok', 'verify', 'abnormal'); el.pill.textContent = '';
    if (completed) { const cls = found.outcome === 'verify' ? 'verify' : found.outcome === 'abnormal' ? 'abnormal' : 'ok'; el.pill.classList.add(cls); el.pill.textContent = found.outcome === 'verify' ? '需复核' : found.outcome === 'abnormal' ? '异常' : '正常'; el.state.textContent = `取证完成 · ${found.outcomeLabel}`; }
    else if (isActive) { el.state.textContent = state.inspecting === stop.id ? `正在取证 · ${Math.round(state.inspectProgress * 100)}%` : '正向停靠点移动'; el.mini.style.width = state.inspecting === stop.id ? `${Math.round(state.inspectProgress * 100)}%` : `${clamp((state.legS || 0) / Math.max(.01, getLeg(state.legIndex).length), 0, 1) * 100}%`; }
    else { el.state.textContent = '等待巡检'; el.mini.style.width = '0%'; }
  }
  if (activeId && activeId !== state.lastActiveId) { state.lastActiveId = activeId; stopEls[activeId]?.root?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  else if (!activeId) state.lastActiveId = null;
  $('#done-count').textContent = done; $('#ok-count').textContent = ok; $('#verify-count').textContent = verify; $('#alert-count').textContent = alerts;
  $('#progress-pct').textContent = Math.round(pct); $('#progress-ring').style.setProperty('--p', pct.toFixed(1)); $('#progress-ring').classList.toggle('complete', pct >= 99.6);
  $('#overall-fill').style.width = `${pct}%`; $('#time-value').textContent = fmtClock(state.simTime); $('#dist-value').textContent = state.routeDist.toFixed(1); $('#speed-value').textContent = state.speedNow.toFixed(2); $('#battery-value').textContent = state.battery.toFixed(0);
  $('#pose-readout').textContent = `X ${fmtNum(state.pose.x, 2)}   Y ${fmtNum(state.pose.y, 2)}`;
  const frac = clamp(state.routeDist / mission.totalLength, 0, 1); $('#route-progress').setAttribute('stroke-dasharray', `${(frac * 100).toFixed(2)} 100.2`);
  for (const m of mapStopEls) {
    const id = m.grp.ids[0], found = state.findings[id], isActive = id === activeId && !found;
    m.el.setAttribute('class', `map-stop ${found ? 'done' : isActive ? 'active' : 'pending'}${found && found.outcome === 'verify' ? ' verify' : ''}${found && found.outcome === 'abnormal' ? ' abnormal' : ''}`);
  }
  const [rx, ry] = mapXY(state.pose.x, state.pose.y); $('#robot-marker').setAttribute('transform', `translate(${rx.toFixed(1)} ${ry.toFixed(1)}) rotate(${(-state.visualHeading * 180 / Math.PI).toFixed(1)})`);
  const badge = $('#phase-badge'), action = $('#hero-action'), sub = $('#hero-sub');
  badge.className = 'phase-badge';
  let scanning = false;
  if (state.phase === 'idle') {
    badge.classList.add(state.showingHistory ? 'complete' : 'idle'); badge.textContent = state.showingHistory ? '上轮完成' : '待命';
    action.textContent = state.showingHistory ? '上轮巡检完成 · 已返航' : '等待启动';
    sub.textContent = state.showingHistory ? `${ok} 台正常 · ${verify} 台复核 · ${alerts} 台异常 · 地图与报告已加载` : '自建小型泵房 · 仅检查设备本体与可见附件';
  } else if (state.phase === 'running' && state.inspecting) {
    scanning = true; badge.classList.add('scanning'); badge.textContent = '设备取证'; const stop = getStop(state.inspecting), prog = clamp(state.inspectProgress, 0, 1);
    action.textContent = `正在取证 · ${stop.id} ${stop.short}`; sub.textContent = `检查：${stop.checks[Math.min(stop.checks.length - 1, Math.floor(prog * stop.checks.length))]}`;
    $('#scan-code').textContent = stop.id; $('#scan-name').textContent = stop.name; $('#scan-pct').textContent = `${Math.round(prog * 100)}%`;
    $('#scan-check').textContent = `正在检查：${stop.checks[Math.min(stop.checks.length - 1, Math.floor(prog * stop.checks.length))]}`; $('#scan-fill').style.width = `${prog * 100}%`;
  } else if (state.phase === 'running') {
    badge.classList.add('running'); badge.textContent = '巡检中'; const next = getStop(getLeg(state.legIndex)?.stopId) || mission.stops[0];
    action.textContent = `前往 ${next.id} · ${next.short}`; sub.textContent = `Trot 巡航 ${state.speedNow.toFixed(2)} m/s · 下一站 ${next.code}`;
  } else if (state.phase === 'paused') {
    badge.classList.add('paused'); badge.textContent = '已暂停'; action.textContent = '任务已暂停'; sub.textContent = 'Go2 驻停 · 当前位置与进度已保留';
  } else if (state.phase === 'complete') {
    badge.classList.add('complete'); badge.textContent = '任务完成'; action.textContent = '设备巡检完成 · 已返航'; sub.textContent = `${mission.stops.length} / ${mission.stops.length} 台设备已取证 · ${state.readOnly ? '公开演示 · 本次结果仅保留于本页' : '报告已保存至本地'}`;
  } else { badge.textContent = '载入中'; }
  const finished = state.phase === 'complete' || (state.phase === 'idle' && state.showingHistory);
  document.body.classList.toggle('scanning', scanning); document.body.classList.toggle('finished', finished); document.body.classList.toggle('has-alerts', finished && alerts > 0);
  $('#complete-title').textContent = alerts > 0 ? `巡检完成 · 发现 ${alerts} 台异常设备` : '6 台设备巡检完成，Go2 已返航';
  $('#complete-summary').textContent = `${ok} 台正常 · ${verify} 台需人工复核 · ${alerts} 台异常 · 独立自建小型泵房`;
  const primary = $('#btn-primary'); primary.classList.toggle('paused', state.phase === 'paused');
  $('#primary-icon').textContent = state.phase === 'running' ? 'Ⅱ' : '▶';
  $('#primary-label').textContent = state.phase === 'running' ? '暂停巡检' : state.phase === 'paused' ? '继续巡检' : state.phase === 'complete' ? '重新巡检' : state.showingHistory ? '重新巡检' : '开始巡检';
  $('#btn-reset').disabled = state.phase === 'idle' && !state.showingHistory;
  if (now - lastHudPaint > 70 || force) { updateTargetTag(); lastHudPaint = now; }
}

function buildReport() {
  const findings = mission.stops.map(s => state.findings[s.id]).filter(Boolean);
  const okCount = findings.filter(f => f.outcome === 'normal').length, verifyCount = findings.filter(f => f.outcome === 'verify').length, alertCount = findings.filter(f => f.outcome === 'abnormal').length;
  return {
    schema: 'pump-room-report/v1', status: 'completed', generatedAt: new Date().toISOString(), generatedAtLocal: new Date().toLocaleString('zh-CN', { hour12: false }),
    missionId: mission.missionId, edition: mission.edition, title: mission.title, subtitle: mission.subtitle, scene: mission.scene,
    robot: { model: mission.robot.model, mode: 'digital-twin', gait: mission.robot.gait, nominalSpeed: mission.robot.nominalSpeed, note: '自建小型泵房中的官方 Go2 网格数字孪生体；未连接实体机器人。' },
    runtime: {
      missionClockSec: Number(state.simTime.toFixed(2)), missionClock: fmtClock(state.simTime),
      wallClockSec: state.runStartedWall != null ? Number((((state.runEndedWall || performance.now()) - state.runStartedWall) / 1000).toFixed(2)) : null,
      demoTimeMultiplier: state.speedMul, distanceM: Number(state.routeDist.toFixed(2)), batteryStartPct: mission.robot.startBattery, batteryEndPct: Number(state.battery.toFixed(1)),
      completedStops: findings.length, totalStops: mission.stops.length, okCount, verifyCount, alerts: alertCount, minPlannedClearanceM: mission.minPlannedClearance, physicalStops: mission.stops.length,
      resultLine: `${okCount} 台设备可见外观正常，发现 ${alertCount} 台异常设备，${verifyCount} 台需人工复核。`, mobilityScope: mission.robot.mobilityScope,
    },
    route: {
      plannedLengthM: mission.totalLength, traveledLengthM: Number(state.routeDist.toFixed(2)), requiredClearanceM: mission.clearanceRule.plannerMinClearance, bodyRadiusM: mission.clearanceRule.robotBodyRadius,
      clearancesMentionedAre: '合成场景中按设备外廓、墙体内缘与巡检中心线逐点计算，仅用于演示，不是现场安全验收距离。',
      legs: mission.legs.map((l, i) => ({ sequence: i + 1, from: l.from, to: l.to, stopId: l.stopId, stopIds: l.stopId ? [l.stopId] : [], lengthM: l.length, minClearanceM: l.minClearance })),
      stopOrder: mission.stops.map(s => ({ id: s.id, code: s.code, routeStop: s.routeStop, name: s.name, x: s.xy[0], y: s.xy[1] })),
    },
    summary: mission.conclusions.summary,
    caveat: mission.conclusions.caveat, methodology: [...mission.methodology], limitations: [...mission.limitations], findings,
    timeline: state.logs.map((l, i) => ({ seq: i + 1, simSec: Number((l.t || 0).toFixed(2)), missionClock: fmtClock(l.t || 0), kind: l.cls || 'info', message: l.text })),
    artifacts: { routePlan: './outputs/route_plan.png', reportMarkdown: './outputs/inspection_report.md', reportJson: './outputs/inspection_report.json', reportPdf: './outputs/inspection_report.pdf', video: './outputs/demo_patrol.mp4' },
  };
}
function presentSavedReport(report) {
  state.phase = 'idle'; state.showingHistory = true; state.lastReport = report;
  state.findings = Object.fromEntries((report.findings || []).map(f => [f.id, f])); state.completed = (report.findings || []).map(f => f.id);
  state.logs = (report.timeline || []).map(e => ({ t: e.simSec ?? 0, text: e.message, cls: e.kind === 'info' ? '' : e.kind }));
  state.simTime = report.runtime?.missionClockSec || 0; state.routeDist = report.runtime?.distanceM || mission.totalLength; state.battery = report.runtime?.batteryEndPct ?? mission.robot.startBattery;
  state.pose = { x: mission.start.x, y: mission.start.y, z: 0, heading: rad(mission.start.heading) }; state.visualHeading = rad(mission.start.heading);
  state.camera = { ...mission.start.heroCamera, eye: [...mission.start.heroCamera.eye], target: [...mission.start.heroCamera.target] }; state.cameraFree = false;
  if (scene) scene.setCamera(state.camera.eye, state.camera.target, state.camera.fov);
  renderLogs(); updateHud(performance.now(), true);
}
function openReport(report = state.lastReport) { if (!report) return; renderReport(report); $('#modal').hidden = false; $('#btn-close-modal').focus(); }
function renderReport(r) {
  const rt = r.runtime || {}, alertCount = rt.alerts ?? r.findings.filter(f => f.outcome === 'abnormal').length;
  const cards = r.findings.map((f, i) => `<article class="report-finding ${f.outcome === 'abnormal' ? 'abnormal' : ''} ${f.outcome === 'verify' ? 'wide' : ''}"><div class="finding-photo"><img src="${escapeHtml(f.evidence)}" alt="${escapeHtml(f.name)}取证画面"></div><div class="finding-copy"><div class="finding-top"><span class="fcode">${escapeHtml(f.id)} · ${escapeHtml(f.code)}</span><span class="fname">${escapeHtml(f.name)}</span><span class="pill ${f.outcome === 'verify' ? 'verify' : f.outcome === 'abnormal' ? 'abnormal' : 'ok'}">${escapeHtml(f.outcomeLabel)}</span></div><p><b>检查项</b>${escapeHtml(f.checks.join(' / '))}</p><p><b>观察事实</b>${escapeHtml(f.finding)}</p><p class="flimit"><b>边界</b>${escapeHtml(f.limits)}</p><p class="faction"><b>建议</b>${escapeHtml(f.action)}</p></div></article>`).join('');
  const timeline = (r.timeline || []).map(e => `<div class="rt-item"><time>${escapeHtml(e.missionClock || '')}</time><span>${escapeHtml(e.message)}</span></div>`).join('');
  $('#report-title').textContent = r.title || '循环水泵房设备巡检报告';
  $('#report-body').innerHTML = `
    <div class="report-hero"><div class="report-lead"><div class="status-line ${alertCount ? 'alerted' : ''}"><i></i>设备巡检完成${alertCount ? ` · 发现 ${alertCount} 台异常` : ''} · Go2 已安全返航</div><p>${escapeHtml(r.summary || '')}</p></div><div class="report-counters"><div class="rcard ok"><strong>${rt.okCount ?? 0}</strong><span>设备外观正常</span></div><div class="rcard alert"><strong>${alertCount}</strong><span>发现异常</span></div><div class="rcard warn"><strong>${rt.verifyCount ?? 0}</strong><span>需人工复核</span></div><div class="rcard"><strong>${rt.completedStops ?? 0}/${rt.totalStops ?? 0}</strong><span>设备完成</span></div></div></div>
    <div class="report-stats"><span>任务 <strong>${escapeHtml(r.missionId)}</strong></span><span>场景 <strong>${escapeHtml(r.scene?.title || '')}</strong></span><span>尺寸 <strong>${r.scene?.room?.width || 12} × ${r.scene?.room?.depth || 8} m</strong></span><span>任务计时 <strong>${escapeHtml(rt.missionClock || '')}</strong></span><span>行驶 <strong>${Number(rt.distanceM || 0).toFixed(1)} m</strong></span><span>最小净距 <strong>${Number(rt.minPlannedClearanceM || 0).toFixed(2)} m</strong></span><span>生成时间 <strong>${escapeHtml(r.generatedAtLocal || '')}</strong></span></div>
    <div class="report-note"><strong>独立场景声明　</strong>${escapeHtml(r.scene?.note || '')} ${escapeHtml(r.caveat || '')}</div>
    <h3 class="report-section-title">设备现场取证与判定（${r.findings.length} 项）</h3><div class="report-findings">${cards}</div>
    <div class="report-note"><strong>结论边界　</strong>本报告是合成三维模型的固定规则外观演示，也不是真实设备检测；三处异常是本次场景预设的可见外观缺陷，不对应真实在用设备。压力、温度、振动、流量、绝缘、内漏及内部缺陷均未测量。</div>
    <h3 class="report-section-title">任务时间线</h3><div class="report-timeline">${timeline}</div>
    <div class="report-links"><a href="./outputs/inspection_report.pdf" target="_blank" rel="noopener">PDF 报告 ↗</a><a href="./outputs/inspection_report.md" target="_blank" rel="noopener">Markdown 报告 ↗</a><a href="./outputs/inspection_report.json" target="_blank" rel="noopener">JSON 记录 ↗</a><a href="./outputs/route_plan.png" target="_blank" rel="noopener">巡检路线图 ↗</a><a href="./outputs/demo_patrol.mp4" target="_blank" rel="noopener">巡检视频 ↗</a></div>`;
}

function bindUI() {
  $('#btn-primary').addEventListener('click', primaryAction); $('#btn-reset').addEventListener('click', () => { resetMission(); });
  $('#btn-again').addEventListener('click', () => { if (state.phase === 'complete' || state.showingHistory) { resetMission(); startMission(); } });
  $('#btn-open-report').addEventListener('click', () => openReport()); $('#btn-close-modal').addEventListener('click', () => { $('#modal').hidden = true; });
  $('#modal').addEventListener('click', (e) => { if (e.target.dataset.close) $('#modal').hidden = true; });
  document.querySelectorAll('.speed-group button').forEach(b => b.addEventListener('click', () => setSpeed(Number(b.dataset.speed))));
  $('#btn-camera').addEventListener('click', () => setCameraFree(!state.cameraFree));
  $('#btn-reload').addEventListener('click', () => location.reload());
  const cv = $('#scene-canvas');
  cv.addEventListener('pointerdown', (e) => { if (!ready || e.button !== 0) return; if (!state.cameraFree) setCameraFree(true); state.drag = { x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (_) { } });
  cv.addEventListener('pointermove', (e) => { if (!state.drag || !state.cameraFree || !state.orbit) return; const dx = e.clientX - state.drag.x, dy = e.clientY - state.drag.y; state.drag.x = e.clientX; state.drag.y = e.clientY; state.orbit.theta -= dx * .006; state.orbit.phi = clamp(state.orbit.phi + dy * .004, .08, 1.18); });
  const endDrag = () => { state.drag = null; }; cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
  cv.addEventListener('wheel', (e) => { if (!ready) return; e.preventDefault(); if (!state.cameraFree) setCameraFree(true); if (state.orbit) state.orbit.radius = clamp(state.orbit.radius * Math.exp(e.deltaY * .001), 2.0, 6.4); }, { passive: false });
  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (e.code === 'Escape') { $('#modal').hidden = true; return; }
    if (e.code === 'Space' && !['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(tag)) { e.preventDefault(); if (state.phase === 'running' || state.phase === 'paused' || state.phase === 'idle') primaryAction(); }
  });
  window.addEventListener('resize', () => { if (scene) { scene.resize(); scene.render(); } });
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); showFallback('三维渲染上下文丢失，巡检记录不受影响；请重新加载画面。'); });
}
function showFallback(detail) { $('#fallback-detail').textContent = detail; $('#fallback').hidden = false; }

async function boot() {
  bindUI(); $('#boot-fill').style.width = '28%';
  mission = await fetch('./mission.json', { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('mission.json 加载失败'); return r.json(); }); PATROL.mission = mission;
  preprocessMission(); buildStopList(); buildMap();
  $('#meta-task').textContent = mission.missionId; $('#total-count').textContent = mission.stops.length;
  $('#boot-msg').textContent = '创建独立三维泵房 · 装配设备模型与 Go2 数字孪生'; $('#boot-fill').style.width = '64%';
  await new Promise(r => setTimeout(r, 40));
  scene = new PumpRoomScene($('#scene-canvas'), mission); await scene.init(); PATROL.scene = scene;
  $('#boot-fill').style.width = '92%'; $('#boot-msg').textContent = '场景已就绪 · 载入设备清单与地图';
  let previous = null;
  try { const res = await fetch('./outputs/latest_run.json', { cache: 'no-store' }); if (res.ok) previous = await res.json(); } catch (_) { }
  if (previous) { const ids = new Set((previous.findings || []).map(f => f.id)); if (previous.status !== 'completed' || previous.missionId !== mission.missionId || !mission.stops.every(s => ids.has(s.id))) previous = null; }
  if (previous) for (const f of previous.findings || []) { if (typeof f.evidence === 'string' && f.evidence.startsWith('/outputs/')) f.evidence = '.' + f.evidence; }
  resetMission(true);
  if (previous) presentSavedReport(previous);
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  $('#boot-fill').style.width = '100%'; $('#boot-pct').textContent = '100%'; $('#boot').classList.add('done'); $('#boot').setAttribute('aria-hidden', 'true');
  ready = true; PATROL.ready = true; PATROL.scene = scene; lastFrame = performance.now(); requestAnimationFrame(frame);
  if (new URLSearchParams(location.search).get('autoplay') === '1') { resetMission(true); startMission(); }
}
function frame(now) {
  requestAnimationFrame(frame); if (!ready) return;
  const dt = clamp((now - lastFrame) / 1000, 0.001, 0.1); lastFrame = now;
  if (state.phase === 'running') advanceMission(dt * state.speedMul);
  updatePose(dt); updateCamera(dt);
  const moving = state.phase === 'running' && !state.inspecting && state.speedNow > .025;
  scene.updateRobot({ x: state.pose.x, y: state.pose.y, z: 0, heading: state.visualHeading }, moving, state.speedNow, dt);
  scene.render();
  if (now - lastHudPaint > 70) { updateHud(now); }
}

const PATROL = {
  mission: null, scene: null, ready: false, lastSave: null, state,
  start: () => primaryAction(), pause: () => { if (state.phase === 'running') primaryAction(); }, reset: () => resetMission(), setSpeed,
  setCameraFree, openReport, getLiveReport: () => state.lastReport,
  getLiveSnapshot() {
    return {
      phase: state.phase, inspecting: state.inspecting, inspectT: state.inspectT, inspectProgress: state.inspectProgress,
      completedStops: [...state.completed], legIndex: state.legIndex, legS: state.legS, routeDist: state.routeDist, simTime: state.simTime,
      speedMul: state.speedMul, speedNow: state.speedNow, battery: state.battery, progress: computeProgress(),
      pose: { x: state.pose.x, y: state.pose.y, z: 0, heading: state.pose.heading }, cameraFree: state.cameraFree, saveOk: state.saveOk,
      logs: state.logs.map(l => ({ t: l.t, text: l.text, cls: l.cls })), speed: state.speedMul,
    };
  },
  _debug: {
    setPose(eye, target, fov) { state.cameraFree = true; state.camera = { eye: [...eye], target: [...target], fov }; scene.setCamera(eye, target, fov); scene.render(); },
    autoCamera() { state.cameraFree = false; },
    scene: () => scene,
  },
};
window.__patrol = PATROL;
boot().catch(err => { console.error(err); $('#boot').classList.add('done'); showFallback(`场景启动失败：${err?.message || err}`); });
