import { stick } from './touch.js';
import * as THREE from 'three';
import * as modelsInitial from './player-models.js';
import * as realAvatarsInitial from './real-avatars.js';
import * as legendsInitial from './legends.js';
import { drive, newDrive, WALK, RUN } from './buggy.js';
import { floorAt, stuck, cartHitsWall } from './solid.js';
import { clampToBarrier } from './barrier.js';
import { plantedTrees } from './plants.js';
import { pip } from './geo.js';
import { createNameTag, mountNameField, openModal } from './player-name.js';

// Live module references updated in place by Vite HMR so edits to characters/rides
// never trigger a full page reload or regenerate the campus world.
let modelsMod = modelsInitial;
let realAvatarsMod = realAvatarsInitial;
let legendsMod = legendsInitial;
let activeHmrReload = null;

if (import.meta.hot) {
  import.meta.hot.accept(['./legends.js', './real-avatars.js', './player-models.js'], (mods) => {
    const [nextLegends, nextReal, nextModels] = mods;
    if (nextLegends) legendsMod = nextLegends;
    if (nextReal) realAvatarsMod = nextReal;
    if (nextModels) modelsMod = nextModels;
    activeHmrReload?.();
  });
}

const storageKey = 'bits-student';
const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const $ = id => document.getElementById(id);

const DEFAULT_STYLE = {
  legend: 'student',
  avatarId: realAvatarsMod.REAL_AVATARS[0].id,
  cap: 0,
  capColor: 0,
  glasses: 0,
  bagStyle: 1,
  bag: 0,
  buggyColor: 0,
};

function wardrobe() {
  const style = { ...DEFAULT_STYLE };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    const legend = legendsMod.LEGENDS.find(l => l.id === saved?.legend);
    if (legend && (!legend.prize || legendsMod.astronautUnlocked())) style.legend = legend.id;
    // one of the students of earlier versions: the closer of the two that are left
    const people = realAvatarsMod.REAL_AVATARS;
    const person = people.find(a => a.id === saved?.avatarId) || people.find(a => String(saved?.avatarId).includes(`_${a.gender}_`));
    if (person) style.avatarId = person.id;
    for (const k of ['cap', 'capColor', 'glasses', 'bagStyle', 'bag', 'buggyColor']) {
      if (Number.isInteger(saved?.[k]) && modelsMod.looks[k]?.[saved[k]]) style[k] = saved[k];
    }
    // what was saved can no longer be worn (a removed student, a prize not won yet): forget it for good
    if (saved && (saved.legend !== style.legend || saved.avatarId !== style.avatarId)) localStorage.setItem(storageKey, JSON.stringify(style));
  } catch { /* browser storage unavailable */ }
  return style;
}

function portrait() {
  const canvas = $('portrait');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setSize(480, 600, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 480 / 600, 0.1, 20);
  const key = new THREE.DirectionalLight(0xfff1dc, 2.3);
  key.position.set(-2.5, 4.2, 4);
  const fill = new THREE.DirectionalLight(0xc2dcf5, 1.0);
  fill.position.set(3.2, 2.2, 2.5);
  const rim = new THREE.DirectionalLight(0xffe7c2, 1.4);
  rim.position.set(0.4, 2.8, -3.5);
  scene.add(key, fill, rim, new THREE.HemisphereLight(0xf6f9ff, 0x3b3532, 1.35));
  let angle = Math.PI - 0.35, zoom = false, model, dragging = false, lastX = 0;
  const frame = () => {
    if (zoom) {
      camera.position.set(0, 1.56, 1.25);
      camera.lookAt(0, 1.5, 0);
    } else {
      camera.position.set(0, 1.05, 4.15);
      camera.lookAt(0, 0.9, 0);
    }
  };
  const draw = () => {
    if (!model) return;
    frame();
    model.rotation.y = angle;
    renderer.render(scene, camera);
  };
  $('rotateStudent').onclick = () => { angle += Math.PI / 2; draw(); };
  const zoomBtn = $('zoomStudent');
  if (zoomBtn) {
    zoomBtn.onclick = () => {
      zoom = !zoom;
      zoomBtn.textContent = zoom ? 'Full Body' : 'Close-Up';
      draw();
    };
  }
  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    angle += (e.clientX - lastX) * 0.012;
    lastX = e.clientX;
    draw();
  });
  const endDrag = () => { dragging = false; canvas.style.cursor = 'grab'; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  return root => {
    if (model) scene.remove(model);
    model = realAvatarsMod.cloneSkinned(root);
    model.position.set(0, 0, 0);
    scene.add(model); draw();
  };
}

function obstacles() {
  const { trees, data } = plantedTrees(), trunks = new Map();
  const water = data.areas.filter(a => a.kind === 'water');
  const cell = (i, j) => i * 8192 + j;
  for (const tree of trees) {
    if (['scrub','tecoma','bougain','cycad'].includes(tree.species) || tree.s < 0.45) continue;
    const id = cell(Math.floor(tree.x / 5), Math.floor(tree.z / 5));
    if (!trunks.has(id)) trunks.set(id, []);
    trunks.get(id).push(tree);
  }
  return (x, z, yaw) => {
    if (water.some(a => pip(x, z, a.pts))) return true;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = Math.floor((x - 2) / 5); i <= Math.floor((x + 2) / 5); i++)
      for (let j = Math.floor((z - 2) / 5); j <= Math.floor((z + 2) / 5); j++) {
        const list = trunks.get(cell(i, j));
        if (list) for (const t of list) {
          const dx = x - t.x, dz = z - t.z;
          const u = Math.max(0, Math.abs(dx * c - dz * s) - .79);
          const v = Math.max(0, Math.abs(dx * s + dz * c) - 1.35);
          if (u*u + v*v < Math.min(.42, .16*t.w) ** 2) return true;
        }
      }
    return false;
  };
}

export function createStudent({ scene, camera, player, ground, keys }) {
  const style = wardrobe(), root = new THREE.Group(), eye = new THREE.Vector3();
  root.name = 'Student'; root.visible = false; scene.add(root);
  let avatar, vehicle, shadow, preview, blocked, phase = 0, motion = 0, facing = player.yaw;
  let lastMode, first = false, distance = 0, message, braking = false;
  let parked = null;
  let loadSeq = 0, rideSeq = 0, activeRideId = null;
  const cockpitLocal = new THREE.Vector3(), cockpitEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  const currentLegend = () => legendsMod.LEGENDS.find(l => l.id === style.legend) || legendsMod.LEGENDS[0];
  const currentSeating = () => legendsMod.RIDE_SEATING[currentLegend().rideType] || legendsMod.RIDE_SEATING.buggy;

  const accessoriesFor = () => ({
    cap: style.cap,
    capHex: modelsMod.looks.capColor[style.capColor],
    glasses: style.glasses,
    bagStyle: style.bagStyle,
    bagHex: modelsMod.looks.bag[style.bag],
  });

  function swapRide(legendId, force = false) {
    const lg = legendsMod.LEGENDS.find(l => l.id === legendId) || legendsMod.LEGENDS[0];
    if (!force && lg.rideType === activeRideId && vehicle) return;
    const seq = ++rideSeq;
    const prevPos = vehicle ? vehicle.root.position.clone() : null;
    const prevRot = vehicle ? vehicle.root.rotation.clone() : null;
    const prevParent = vehicle ? vehicle.root.parent : null;
    const prevVis = vehicle ? vehicle.root.visible : false;
    const applyNext = (next) => {
      if (seq !== rideSeq || !next) return;
      if (vehicle && vehicle.root.parent) vehicle.root.parent.remove(vehicle.root);
      vehicle = next;
      activeRideId = lg.rideType;
      if (player.cart) {
        root.add(vehicle.root);
        vehicle.root.position.set(0, 0, 0);
        vehicle.root.rotation.set(0, 0, 0);
        vehicle.root.visible = true;
      } else if (prevParent === scene && parked) {
        scene.add(vehicle.root);
        vehicle.root.position.set(parked.x, parked.y, parked.z);
        vehicle.root.rotation.set(0, parked.yaw, 0, 'YXZ');
        vehicle.root.visible = true;
      } else if (prevParent && prevPos) {
        prevParent.add(vehicle.root);
        vehicle.root.position.copy(prevPos);
        vehicle.root.rotation.copy(prevRot);
        vehicle.root.visible = prevVis;
      }
      vehicle.animate({ steer: 0, roll: 0, speed: 0 }, false);
    };
    if (lg.rideType === 'buggy') {
      applyNext(modelsMod.buggy(style.buggyColor));
    } else {
      legendsMod.loadLegendRide(legendId).then(applyNext).catch((err) => {
        console.warn('Could not load ride for', legendId, err);
      });
    }
  }

  function parkAtGate(px, pz, pyaw) {
    const rx = Math.cos(pyaw), rz = -Math.sin(pyaw);
    const bx = px + rx * 2.55, bz = pz + rz * 2.55;
    const by = floor(bx, bz);
    parked = { x: bx, z: bz, y: by, yaw: pyaw };
    if (!vehicle) {
      vehicle = modelsMod.buggy(style.buggyColor);
      activeRideId = 'buggy';
      scene.add(vehicle.root);
    } else if (vehicle.root.parent !== scene) {
      scene.add(vehicle.root);
    }
    vehicle.root.position.set(bx, by, bz);
    vehicle.root.rotation.set(0, pyaw, 0, 'YXZ');
    vehicle.root.visible = true;
    vehicle.animate({ steer: 0, roll: 0, speed: 0 }, false);
    swapRide(style.legend);
  }

  function setAvatar(next, disposeOld = true) {
    if (avatar && disposeOld) {
      root.remove(avatar.root);
      if (!avatar.entry && !avatar.legend) avatar.root.traverse(m => m.geometry?.dispose());
    } else if (avatar) {
      root.remove(avatar.root);
    }
    avatar = next;
    root.add(avatar.root);
  }

  function rebuild(reloadModel = true, forceRide = false) {
    swapRide(style.legend, forceRide);
    if (!reloadModel && style.legend === 'student' && avatar?.applyAccessories) {
      avatar.applyAccessories(accessoriesFor());
      avatar.pose(0, 0, 0, false, 0);
      if (preview) preview(avatar.root);
      return;
    }
    const seq = ++loadSeq;
    if (!avatar) setAvatar(modelsMod.student({}), false);
    const p = style.legend === 'student'
      ? realAvatarsMod.loadRealStudent(style.avatarId, accessoriesFor())
      : legendsMod.loadLegendCharacter(style.legend);
    p.then((real) => {
      if (seq !== loadSeq || !real) return;
      setAvatar(real, true);
      if (preview) { real.pose(0, 0, 0, false, 0); preview(real.root); }
    }).catch((err) => {
      console.warn('Could not load character:', style.legend, err);
    });
  }

  function showPreview() {
    if (!avatar) rebuild(true);
    preview ||= portrait();
    avatar.pose(0, 0, 0, false, 0);
    preview(avatar.root);
  }

  const saveStyle = () => {
    try { localStorage.setItem(storageKey, JSON.stringify(style)); } catch { /* session only */ }
  };

  function buildWardrobeUI() {
    const wardrobeEl = $('wardrobe');
    wardrobeEl.innerHTML = '';
    const heading = (text) => {
      const h = document.createElement('div');
      h.className = 'wardrobe-group caps'; h.textContent = text;
      return h;
    };
    const studentSection = document.createElement('div');
    const paintRow = document.createElement('div');
    paintRow.className = 'setting compact';

    // One row of cards: the two students, and the Astronaut once it has been won.
    const choices = [
      ...realAvatarsMod.REAL_AVATARS.map((a) => ({ legend: 'student', avatarId: a.id, name: a.name, thumb: a.thumb })),
      ...legendsMod.LEGENDS.filter((l) => l.prize).map((l) => ({ legend: l.id, name: l.name, thumb: l.thumb, locked: !legendsMod.astronautUnlocked() })),
    ].map((c) => ({ ...c, ride: legendsMod.LEGENDS.find((l) => l.id === c.legend).ride }));
    const cards = document.createElement('div');
    cards.className = 'character-grid';
    const syncMode = () => {
      for (const c of choices) {
        c.card.setAttribute('aria-pressed', c.legend === style.legend && (!c.avatarId || c.avatarId === style.avatarId));
      }
      studentSection.hidden = style.legend !== 'student';
      paintRow.hidden = currentLegend().rideType !== 'buggy';
    };
    for (const c of choices) {
      const card = c.card = document.createElement('button');
      card.className = 'character-card';
      const img = document.createElement('img'), name = document.createElement('strong'), sub = document.createElement('small');
      img.src = c.thumb; img.alt = ''; img.draggable = false;
      name.textContent = c.name;
      sub.textContent = c.locked ? 'Win a game of chess to unlock' : c.ride;
      card.append(img, name, sub);
      if (c.locked) {
        card.classList.add('locked');
        card.setAttribute('aria-disabled', 'true');
        card.insertAdjacentHTML('beforeend', '<svg class="lock" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2"/><rect x="4.5" y="11" width="15" height="10" fill="currentColor"/></svg>');
      } else {
        card.onclick = () => {
          style.legend = c.legend;
          if (c.avatarId) style.avatarId = c.avatarId;
          saveStyle(); syncMode(); rebuild(true); card.blur();
        };
      }
      cards.appendChild(card);
    }
    wardrobeEl.appendChild(cards);

    const buttonMaps = new Map();
    const syncButtons = () => {
      for (const [key, btns] of buttonMaps) btns.forEach((b, i) => b.setAttribute('aria-pressed', i === style[key]));
    };
    for (const [groupTitle, items] of [
      ['Headwear & Eyewear', [['cap', 'Cap / Hat'], ['capColor', 'Hat color'], ['glasses', 'Eyewear']]],
      ['Backpack & Bag', [['bagStyle', 'Bag'], ['bag', 'Bag color']]],
    ]) {
      studentSection.appendChild(heading(groupTitle));
      for (const [key, label] of items) {
        const row = document.createElement('div'), options = document.createElement('div');
        row.className = 'setting compact'; options.className = 'choices';
        const title = document.createElement('strong'); title.textContent = label;
        row.append(title, options); studentSection.appendChild(row);
        const btns = [];
        modelsMod.looks[key].forEach((value, i) => {
          const b = document.createElement('button');
          if (value.startsWith('#')) { b.style.background = value; b.className = 'swatch'; b.setAttribute('aria-label', label + ' ' + (i + 1)); }
          else b.textContent = value;
          b.setAttribute('aria-pressed', i === style[key]);
          b.onclick = () => { style[key] = i; saveStyle(); syncButtons(); rebuild(false); b.blur(); };
          btns.push(b); options.appendChild(b);
        });
        buttonMaps.set(key, btns);
      }
    }
    wardrobeEl.appendChild(studentSection);

    const paintTitle = document.createElement('strong');
    paintTitle.textContent = 'Buggy paint';
    const paintOpts = document.createElement('div');
    paintOpts.className = 'choices';
    const paintBtns = [];
    modelsMod.looks.buggyColor.forEach((value, i) => {
      const b = document.createElement('button');
      b.style.background = value; b.className = 'swatch';
      b.setAttribute('aria-label', 'Buggy paint ' + (i + 1));
      b.setAttribute('aria-pressed', i === style.buggyColor);
      b.onclick = () => {
        style.buggyColor = i; saveStyle();
        paintBtns.forEach((o, k) => o.setAttribute('aria-pressed', k === i));
        if (vehicle?.setPaint) vehicle.setPaint(i);
        b.blur();
      };
      paintBtns.push(b); paintOpts.appendChild(b);
    });
    paintRow.append(paintTitle, paintOpts);
    wardrobeEl.appendChild(paintRow);
    syncMode();

    const randomBtn = $('randomStudent');
    if (randomBtn) {
      randomBtn.onclick = () => {
        style.avatarId = realAvatarsMod.REAL_AVATARS[Math.floor(Math.random() * realAvatarsMod.REAL_AVATARS.length)].id;
        for (const k of ['cap', 'capColor', 'glasses', 'bagStyle', 'bag', 'buggyColor']) {
          style[k] = Math.floor(Math.random() * modelsMod.looks[k].length);
        }
        style.legend = 'student';
        saveStyle(); syncMode(); syncButtons();
        paintBtns.forEach((o, k) => o.setAttribute('aria-pressed', k === style.buggyColor));
        if (vehicle?.setPaint) vehicle.setPaint(style.buggyColor);
        rebuild(true);
      };
    }
  }
  buildWardrobeUI();
  mountNameField($('studentName'), $('studentNameNote'));

  // ---- the prize for beating the chess engine. The win is announced while the board is still on screen.
  function wearAstronaut() {
    style.legend = 'armstrong';
    saveStyle(); buildWardrobeUI(); rebuild(true);
  }
  addEventListener('chess:won', () => {
    if (!legendsMod.unlockAstronaut()) return;
    buildWardrobeUI();
    const qs = new URLSearchParams(location.search), dialog = $('rewardDialog');
    if (qs.has('shot') || qs.has('ui')) return;
    $('rewardWear').onclick = () => { dialog.close(); wearAstronaut(); };
    $('rewardLater').onclick = () => dialog.close();
    setTimeout(() => { if (!dialog.open) openModal(dialog); }, 1700);      // let the king fall first
  });

  activeHmrReload = () => {
    buildWardrobeUI();
    rebuild(true, true);
    notify('Hot-reloaded character & ride');
  };

  function notify(text) {
    clearTimeout(message); $('playerNotice').textContent = text;
    message = setTimeout(() => { $('playerNotice').textContent = ''; }, 2400);
  }
  const floor = (x, z) => {
    const y = ground(x, z);
    return floorAt(x, z, y, y, 0.21);
  };
  function clear(x, z, yaw) {
    const [bx, bz] = clampToBarrier(x, z);
    if (bx !== x || bz !== z || blocked(x, z, yaw)) return false;
    const y = ground(x, z);
    if (cartHitsWall(x, z, yaw, y)) return false;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const u of [-.66, .66]) for (const v of [-.84, .84]) {
      if (Math.abs(ground(x + u*c + v*s, z - u*s + v*c) - y) > .31) return false;
    }
    return true;
  }
  function dismiss() {
    if (player.cart) {
      const p = camera.position;
      const py = floor(p.x, p.z);
      parked = { x: p.x, z: p.z, y: py, yaw: player.cart.yaw };
      if (vehicle) {
        if (vehicle.root.parent !== scene) scene.add(vehicle.root);
        vehicle.root.position.set(parked.x, parked.y, parked.z);
        vehicle.root.rotation.set(0, parked.yaw, 0, 'YXZ');
        vehicle.root.visible = true;
        vehicle.animate({ steer: 0, roll: player.cart.roll, speed: 0 }, false);
      }
      const rx = Math.cos(player.cart.yaw), rz = -Math.sin(player.cart.yaw);
      camera.position.x = p.x + rx * 1.45;
      camera.position.z = p.z + rz * 1.45;
      facing = player.yaw = player.cart.yaw;
      player.cart = null;
      player.vel.set(0, 0, 0); player.feet = null;
    }
  }
  function toggleBuggy() {
    if (player.cart) { dismiss(); return; }
    const { x, y, z } = camera.position;
    blocked ||= obstacles();
    if (parked && Math.hypot(x - parked.x, z - parked.z) < 6.5) {
      camera.position.set(parked.x, parked.y + 1.7, parked.z);
      player.yaw = parked.yaw;
      swapRide(style.legend);
      if (vehicle && vehicle.root.parent !== root) root.add(vehicle.root);
      if (vehicle) { vehicle.root.position.set(0, 0, 0); vehicle.root.rotation.set(0, 0, 0); }
      player.cart = newDrive(parked.yaw);
      parked = null;
      distance = 0; braking = false;
      player.pitch = -0.08;
      player.vel.set(0, 0, 0); player.hop = 0;
      return;
    }
    if (Math.abs(y - 1.7 - floor(x, z)) > 0.6 || !clear(x, z, player.yaw)) {
      notify('Find a flat, open space to summon your ride');
      return;
    }
    if (!vehicle) { vehicle = modelsMod.buggy(style.buggyColor); activeRideId = 'buggy'; root.add(vehicle.root); }
    else if (vehicle.root.parent !== root) root.add(vehicle.root);
    vehicle.root.position.set(0, 0, 0);
    vehicle.root.rotation.set(0, 0, 0);
    swapRide(style.legend);
    parked = null;
    player.cart = newDrive(player.yaw);
    distance = 0; braking = false;
    player.pitch = -0.08;
    player.vel.set(0, 0, 0); player.hop = 0;
  }
  function driveFrame(dt, paused) {
    const p = camera.position, cart = player.cart;
    if (!paused) {
      const held = (a, b) => Number(keys.has(a) || keys.has(b));
      braking = keys.has('Space') || (cart.speed > 0 && (held('KeyS', 'ArrowDown') || stick.y < -0.3));
      const previousYaw = cart.yaw;
      drive(dt, cart, p, {
        throttle: THREE.MathUtils.clamp(held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown') + stick.y, -1, 1),
        turn: THREE.MathUtils.clamp(held('KeyA', 'ArrowLeft') - held('KeyD', 'ArrowRight') - stick.x, -1, 1),
        brake: keys.has('Space'),
      }, clear);
      player.yaw += cart.yaw - previousYaw;
      player.yaw += turn(player.yaw, cart.yaw) * (1 - Math.exp(-dt * Math.min(5, Math.abs(cart.speed))));
    }
    const c = Math.cos(cart.yaw), s = Math.sin(cart.yaw);
    const wheel = (u,v) => floor(p.x + u*c + v*s, p.z - u*s + v*c);
    const fl = wheel(-.66,-.84), fr = wheel(.66,-.84), bl = wheel(-.66,.84), br = wheel(.66,.84);
    const y = (fl + fr + bl + br) * .25, ease = 1 - Math.exp(-dt * 18);
    player.feet = THREE.MathUtils.lerp(player.feet ?? y, y, ease);
    cart.pitch = THREE.MathUtils.lerp(cart.pitch ?? 0, Math.atan((fl+fr-bl-br)/3.36), ease);
    cart.bank = THREE.MathUtils.lerp(cart.bank ?? 0, Math.atan((fr+br-fl-bl)/2.64), ease);
    p.y = player.feet + 1.7;
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  }
  let swaying = false, tagged = false;
  function follow(dt, natural = false) {
    const p = camera.position, cart = player.cart;
    root.visible = tagged = false;
    const onFoot = player.mode === 'person';
    const speed = onFoot ? player.vel.length() : 0;
    const modeLabel = onFoot ? 'Walk' : 'Fly';
    if ($('travel').textContent !== modeLabel) $('travel').textContent = modeLabel;
    const speedo = $('speedo');
    if (speedo) {
      speedo.hidden = !cart;
      if (cart) {
        const kmh = Math.round(Math.abs(cart.speed) * 3.6);
        const gear = Math.abs(cart.speed) < 0.15 ? 'N' : cart.speed < 0 ? 'R' : 'D';
        const valEl = $('speedoVal'), gearEl = $('speedoGear'), arcEl = $('speedoArc');
        if (valEl && valEl.textContent !== String(kmh)) valEl.textContent = String(kmh);
        if (gearEl && gearEl.textContent !== gear) gearEl.textContent = gear;
        if (arcEl) {
          const frac = THREE.MathUtils.clamp(kmh / 94, 0, 1);
          arcEl.style.strokeDashoffset = String(220 * (1 - frac));
          arcEl.style.stroke = braking ? '#ff5f4c' : kmh > 65 ? '#f5a623' : '#38bdf8';
        }
      }
    }
    const mode = cart ? 'drive' : player.mode;
    if (lastMode !== mode) {
      lastMode = mode;
      $('summon').hidden = !onFoot;
      $('brakeHint').hidden = !cart;
      $('viewHint').hidden = !onFoot;
      $('buggyAction').textContent = cart ? 'Exit' : 'Ride';
      $('runHint').hidden = !onFoot || !!cart;
    }
    swaying = false;
    if (!onFoot) { distance = 0; return; }
    const seatCfg = currentSeating();
    if (first && cart) {
      distance = 0;
      if (!avatar) rebuild(true);
      if (!shadow) { shadow = modelsMod.contactShadow(); root.add(shadow); }
      eye.copy(p);
      const feet = player.feet ?? p.y - 1.7;
      if (vehicle && vehicle.root.parent !== root) { root.add(vehicle.root); vehicle.root.position.set(0, 0, 0); vehicle.root.rotation.set(0, 0, 0); }
      root.position.set(p.x, feet, p.z);
      root.rotation.set(cart.pitch ?? 0, cart.yaw, cart.bank ?? 0, 'YXZ');
      if (avatar) avatar.root.visible = false;
      if (vehicle) { vehicle.root.visible = true; vehicle.animate(cart, braking); }
      shadow.scale.set(2.65, 4, 1);
      shadow.position.y = feet > ground(p.x, p.z) + 0.025 ? 0.014 : 0.108;
      root.visible = true;
      cockpitEuler.set(cart.pitch ?? 0, cart.yaw, cart.bank ?? 0, 'YXZ');
      cockpitLocal.set(...seatCfg.eye).applyEuler(cockpitEuler);
      p.set(p.x + cockpitLocal.x, feet + cockpitLocal.y, p.z + cockpitLocal.z);
      camera.rotation.set(THREE.MathUtils.clamp(player.pitch, -0.45, 0.35), player.yaw, 0, 'YXZ');
      return;
    }
    if (avatar) avatar.root.visible = true;
    if (first && !cart) {
      distance = 0;
      if (natural && !player.hop) {
        motion += (Math.min(1,speed/1.8)-motion)*(1-Math.exp(-dt*12));
        phase += dt*speed*(4.4-1.6*THREE.MathUtils.smoothstep(speed,WALK,RUN));
        if (motion > .005) {
          swaying = true;
          eye.copy(p);
          const sway = Math.sin(phase)*motion*.017;
          p.x += Math.cos(player.yaw)*sway;
          p.z -= Math.sin(player.yaw)*sway;
          p.y += Math.cos(phase*2)*motion*.014;
        }
      }
      return;
    }
    if (!avatar) rebuild(true);
    if (!shadow) { shadow = modelsMod.contactShadow(); root.add(shadow); }
    eye.copy(p);
    const feet = player.feet ?? p.y - 1.7;
    const y = player.hop > 0.01 ? Math.max(feet, p.y - 1.7) : feet;
    const run = THREE.MathUtils.smoothstep(speed, WALK, RUN);
    motion += (Math.min(1, speed / WALK) - motion) * (1 - Math.exp(-dt * 14));
    phase += dt * speed * (4.4 - run * 1.6);
    if (speed > 0.1) facing += turn(facing, Math.atan2(-player.vel.x, -player.vel.z)) * (1 - Math.exp(-dt * 18));
    const hop = player.hop > 0.01 ? Math.sin(player.hop * Math.PI / 0.6) : 0;
    avatar.pose(phase, motion, run, cart ? seatCfg.seatedPose : false, hop, cart?.steer ?? 0);
    if (cart) avatar.root.position.set(...seatCfg.rider);
    else avatar.root.position.set(0, 0, 0);
    root.position.set(p.x, y, p.z); root.rotation.set(cart?.pitch ?? 0, cart ? cart.yaw : facing, cart?.bank ?? 0, 'YXZ');
    if (vehicle) {
      if (cart) {
        if (vehicle.root.parent !== root) root.add(vehicle.root);
        vehicle.root.position.set(0, 0, 0);
        vehicle.root.rotation.set(0, 0, 0);
        vehicle.root.visible = true;
        vehicle.animate(cart, braking);
      } else if (!parked) {
        vehicle.root.visible = false;
      }
    }
    shadow.scale.set(cart ? 2.65 : 1.1, cart ? 4 : 0.89, 1);
    shadow.position.y = feet - y + (feet > ground(p.x, p.z) + 0.025 ? 0.014 : 0.108);
    const pitch = THREE.MathUtils.clamp(player.pitch - 0.17, -1.22, 0.51);
    const aim = p.y - 1.7 + (cart ? 1.55 : 1.18), max = cart ? 5.9 : 3.35;
    const dx = Math.sin(player.yaw) * Math.cos(pitch), dz = Math.cos(player.yaw) * Math.cos(pitch), dy = -Math.sin(pitch);
    let limit = max;
    for (let t = 0.28; t <= max + 0.25; t += 0.26) {
      const x = p.x + dx * t, z = p.z + dz * t, h = aim + dy * t;
      if (h < ground(x, z) + 0.25 || stuck(x, z, h, null)) { limit = t - 0.28; break; }
    }
    distance = !distance || limit < distance ? limit : THREE.MathUtils.lerp(distance, limit, 1 - Math.exp(-dt * 8));
    if (distance < (cart ? 2 : 0.82)) return;
    root.visible = tagged = true;
    p.set(eye.x + dx * distance, aim + dy * distance, eye.z + dz * distance);
    camera.rotation.set(pitch, player.yaw, 0, 'YXZ');
  }
  // The name floats over the head on foot, and over the driver's side of the roof in the buggy or the rover.
  const nameTag = createNameTag(camera), tagAt = new THREE.Vector3();
  function followTagged(dt, natural) {
    follow(dt, natural);
    if (!tagged) { nameTag.hide(); return; }
    if (player.cart) {
      const { rider, tag } = currentSeating();
      tagAt.set(rider[0], tag, rider[2]).applyQuaternion(root.quaternion);
    } else tagAt.set(0, (avatar.height ?? 1.78) + (style.legend === 'student' && style.cap ? 0.14 : 0.08), 0);
    tagAt.add(root.position);
    nameTag.show(tagAt.x, tagAt.y, tagAt.z);
  }
  function restore() {
    if (!root.visible && !swaying) return;
    camera.position.copy(eye); camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
    camera.updateMatrixWorld();
  }
  /** Run f with the parked ride out of the scene: baked in as a wall, it could never be driven off its first spot. */
  function withoutRide(f) {
    const ride = vehicle?.root, home = ride?.parent;
    home?.remove(ride);
    try { return f(); } finally { home?.add(ride); }
  }
  return { withoutRide, follow: followTagged, hideTag: nameTag.hide, restore, driveFrame, dismiss, toggleBuggy, parkAtGate, showPreview,
    reset() { dismiss(); clearTimeout(message); $('playerNotice').textContent = ''; facing = player.yaw; distance = motion = 0; },
    firstPerson() { first = true; },
    thirdPerson() { first = false; },
    toggleView() { first = !first; notify(first ? 'First person' : 'Third person'); },
  };
}
