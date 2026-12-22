// Photo references: https://rmm-designs.com/auditoriums/ and the Hyderabad
// convocation gallery. Aisle lengths and the two service exits are estimates.
import { hallFront, hallRear, hallWalk } from '../../academic-doors.js';
import { THREE, Room, mat, glow, shell, door, downlight, xf } from '../core-kit.js';
import { sign } from '../core-furniture.js';

const X = 16, Z = 22, H = 14, rise = 0.15, rows = 26;
const landing = rows * rise;
const steps = 6, tread = 0.32, stairX = 8, stairW = 1.8;
const portals = [
  { ...hallFront, at: [0, Z], spawn: { x: 0, y: landing, z: 20, yaw: 0 } },
  { ...hallRear, at: [X, -13], spawn: { x: 14, z: -13, yaw: 1.18 } },
  { ...hallWalk, at: [-X, -13], spawn: { x: -14, z: -13, yaw: -1.18 } },
];

export function auditoriumFloor(x, z) {
  if (z <= -16) return 1;
  if (Math.abs(Math.abs(x) - stairX) < stairW / 2 && z < -16 + steps * tread) {
    return (steps - Math.floor((z + 16) / tread)) / steps;
  }
  return rise * Math.max(0, Math.min(rows, Math.floor(z + 10) + 1));
}

function seat(b, color) {
  const cloth = mat('leather', color), frame = mat('plastic', '#211e1f');
  b.box(frame, 0.13, 0.4, 0.34, 0, 0.2, 0);
  b.box(cloth, 0.52, 0.13, 0.45, 0, 0.46, -0.04, { bevel: 0.04 });
  b.box(cloth, 0.52, 0.76, 0.14, 0, 0.73, 0.21, { rx: 0.13, bevel: 0.065 });
  for (const s of [-1, 1]) {
    b.box(frame, 0.042, 0.36, 0.42, s * 0.28, 0.46, 0);
    b.box(frame, 0.05, 0.055, 0.48, s * 0.28, 0.65, -0.01);
  }
}

function house(room, wood, carpet) {
  const b = room.b;
  // Leave the central and two side aisles clear all the way to the front.
  function bank(i, y, z, balcony) {
    for (const s of [-1, 1]) for (let j = 0; j < 19; j++) {
      const x = s * (1.28 + j * 0.64 + (j >= 9 ? 1.42 : 0));
      const red = balcony ? i === 0 : (j >= 5 && j <= 8) || (j >= 9 && j <= 11);
      room.put(red ? 'red' : 'olive', x, y, z - 0.24 * (x / 14) ** 2, x * 0.017);
    }
    if (!balcony) for (const s of [-1, 1]) for (const x of [3.84, 11.34]) room.solid(s * x, z - 0.12, x < 4 ? 5.8 : 6.45, 0.84);
  }
  for (let i = 0; i < rows; i++) {
    const y = (i + 1) * rise, z = -9.5 + i;
    b.boxOn(carpet, 32, y, 1, 0, 0, z);
    bank(i, y, z + 0.08, false);
  }
  b.boxOn(carpet, 32, landing, 6, 0, 0, 19);
  for (const s of [-1, 1]) {
    b.box(wood, 0.12, 1, 4, s * 1.5, landing + 0.5, 20);
    b.box(mat('metal', '#aa8043'), 0.16, 0.07, 4, s * 1.5, landing + 1, 20);
    room.solid(s * 1.5, 20, 0.12, 4);
  }
  // Balcony and the downlights above the upper cross aisle.
  b.box(wood, 32, 0.48, 9, 0, 7.95, 17.5);
  b.box(wood, 32, 1.05, 0.18, 0, 8.64, 13);
  for (let i = 0; i < 7; i++) {
    b.boxOn(carpet, 32, 0.22 * (i + 1), 1, 0, 8.19, 14.5 + i);
    bank(i, 8.19 + 0.22 * (i + 1), 14.5 + i, true);
  }
  for (let x = -14; x <= 14; x += 2) for (const z of [14, 19]) downlight(b, x, 7.71, z, { r: 0.135 });
}

function stage(room, wood) {
  const b = room.b;
  room.solid(-6, -17.3, 0.98, 0.69);
  room.solid(0, -21.5, 25, 0.36);
  for (const s of [-1, 1]) {
    room.solid(s * 11.85, -17.8, 4.1, 0.48);
    for (let i = 0; i < steps; i++) {
      const z = -16 + (i + 0.5) * tread, h = (steps - i) / steps;
      b.boxOn(wood, stairW, h, tread, s * stairX, 0, z);
      b.box(mat('metal', '#c69552'), stairW, 0.024, 0.042, s * stairX, h, z + tread / 2);
    }
  }
  const velvet = mat('fabric', '#34202a'), black = mat('fabric', '#18151b');
  b.boxOn(wood, 32, 1, 6, 0, 0, -19);
  b.box(wood, 32, 0.1, 0.1, 0, 0.95, -16);
  for (let i = 0; i < 94; i++) b.cyl(velvet, 0.18, 10, (i - 46.5) * 0.26, 6, -21.5, { seg: 10 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 14; i++) b.cyl(black, 0.21, 10, s * (10.1 + i * 0.27), 6, -17.8, { seg: 10 });
    for (let i = 0; i < 8; i++) b.box(black, 0.65, 0.32, 0.68, s * 9.65, 10 - i * 0.34, -16.3, { rx: -i * 0.045 });
  }
  b.box(black, 27, 1.3, 0.6, 0, 10.5, -17.8);
  b.box(wood, 32, 2.8, 0.6, 0, 12.6, -17.7);
  b.boxOn(wood, 0.84, 1.07, 0.56, -6, 1, -17.3);
  b.box(wood, 0.98, 0.09, 0.69, -6, 2.1, -17.3, { rx: 0.13 });
  b.cyl(black, 0.013, 0.39, -6, 2.31, -17.2, { rx: -0.52 });
  for (let x = -9; x <= 9; x += 1.5) downlight(b, x, 10, -18.5, { r: 0.23, power: 46 });
}

function acoustics(b, wood) {
  const gold = mat('paint', '#c8aa73'), cream = mat('paint', '#fff1d4');
  const colors = ['#dd992a', '#be572e', '#e3b641'].map(c => mat('fabric', c));
  for (const s of [-1, 1]) b.at(s * X, 0, 0, -s * Math.PI / 2, () => {
    b.box(wood, 27, 5, 0.08, s * 2.5, 2.5, 0.04);
    for (let i = -4; i < 14; i++) {
      const x = s * (i * 1.95 - 9.9);
      for (const [y, h, m] of [[7.7, 4.5, colors[(i + 6) % 3]], [12.05, 3.2, cream]]) {
        const panel = new THREE.Shape();
        panel.moveTo(0, h / 2); panel.lineTo(0.88, h / 2 - 0.86); panel.lineTo(0.88, 0.86 - h / 2);
        panel.lineTo(0, -h / 2); panel.lineTo(-0.88, 0.86 - h / 2); panel.lineTo(-0.88, h / 2 - 0.86);
        b.add(gold, new THREE.ShapeGeometry(panel), xf(x, y, 0.11));
        b.add(m, new THREE.ShapeGeometry(panel), xf(x, y, 0.13, 0, 0, 0, 0.84));
      }
      b.box(gold, 0.81, 0.81, 0.12, x + s * 0.975, 10.2, 0.08, { rz: Math.PI / 4 });
    }
  });
  // Short diagonals and inset black coffers between the illuminated nodes.
  for (let i = -8; i <= 8; i++) for (let j = -9; j <= 10; j++) {
    const x = 1.86 * i, z = 2 * j;
    b.box(gold, 1.86, 0.13, 0.18, x, H - 0.1, z);
    b.box(gold, 0.17, 0.13, 2, x - 0.93, H - 0.1, z + 1);
    b.box(gold, 2.49, 0.12, 0.14, x, H - 0.1, z + 1, { ry: i < 0 ? 0.82 : -0.82 });
    b.cyl(glow('#fff3d9', 34), 0.1, 0.055, x - 0.93, H - 0.2, z, { seg: 8 });
  }
}

export default {
  id: 'auditorium', name: 'Auditorium', entrance: hallFront.wall, portals,
  build() {
    const room = new Room({ olive: b => seat(b, '#968458'), red: b => seat(b, '#ab353a') });
    const b = room.b, wood = mat('wood', '#b47742'), carpet = mat('carpet', '#aa9379');
    const walls = shell(b, { w: 2 * X, d: 2 * Z, h: H, floor: carpet, ceiling: mat('flat', '#262127'),
      walls: { all: mat('paint', '#727747'), s: wood } });
    house(room, wood, carpet);
    stage(room, wood);
    acoustics(b, wood);
    for (const [i, side, at] of [[0, walls.s, X], [1, walls.e, 9], [2, walls.w, 35]]) {
      const y = i === 0 ? landing : 0, p = side.place(at, y + 2.75, 0.14);
      b.at(0, y, 0, 0, () => door(b, side, { at, w: 2.3, h: 2.4, leaves: 2, out: 0.08, handle: 'bar' }));
      b.picture(sign('EXIT   /   ' + portals[i].name.toUpperCase(), { bg: '#116447', power: 1 }), 2.35, 0.43, p.x, p.y, p.z, p.ry);
    }
    return room.finish({
      bounds: [-15.8, -Z, 15.8, Z], floorAt: auditoriumFloor, spawn: portals[0].spawn,
      // Automatic exposure samples at desk height, inside the seating risers.
      exposure: 0.06, probe: [0, 4, 3], mirror: false, exits: [],
      links: portals.map(portal => ({ portal, at: portal.at, outside: portal.name, r: 2.8 })),
    });
  },
};
