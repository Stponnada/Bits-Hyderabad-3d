// Metres, seconds, radians. Positive yaw turns left in the campus frame.
export const WALK = 2.35, RUN = 6.2, TOP_SPEED = 26;
export const newDrive = yaw => ({ yaw, speed: 0, steer: 0, roll: 0 });
const approach = (x, goal, delta) => x + Math.sign(goal - x) * Math.min(delta, Math.abs(goal - x));

export function drive(dt, cart, position, { throttle, turn, brake }, canMove) {
  const reversing = throttle * cart.speed < 0;
  const target = brake ? 0 : throttle > 0 ? TOP_SPEED : throttle < 0 ? -6 : 0;
  const rate = brake ? 26 : reversing ? 17 : throttle ? 10.5 : 4;
  cart.speed = approach(cart.speed, target, rate * dt);
  // Limit lateral acceleration at speed without sacrificing parking lock.
  const lock = 0.61 / (1 + .024 * cart.speed * cart.speed);
  cart.steer = approach(cart.steer, turn * lock, (0.46 + 3.7 * lock) * dt);
  const distance = cart.speed * dt;
  if (!distance) return;
  const n = Math.ceil(Math.abs(distance) / 0.14);
  let ds = distance / n;

  for (let i = 0; i < n; i++) {
    const angle = ds * Math.tan(cart.steer) / 1.68;
    const heading = cart.yaw + angle / 2;
    let x = position.x - Math.sin(heading) * ds;
    let z = position.z - Math.cos(heading) * ds;
    let travelled = ds;
    if (canMove(x, z, cart.yaw + angle)) {
      cart.yaw += angle;
    } else {
      // Lose the component into a glancing contact. Hold yaw if turning
      // would swing a bumper into the wall. Head-on impacts still stop.
      let found = false;
      for (const deflection of [0, .12, -.12, .32, -.32, .57, -.57]) {
        const along = ds / Math.cos(deflection);
        x = position.x - Math.sin(cart.yaw + deflection) * along;
        z = position.z - Math.cos(cart.yaw + deflection) * along;
        if (!canMove(x, z, cart.yaw)) continue;
        found = true;
        cart.speed *= Math.cos(deflection);
        travelled = ds;
        ds *= Math.cos(deflection);
        break;
      }
      if (!found) { cart.speed = 0; break; }
    }
    position.x = x;
    position.z = z;
    cart.roll -= travelled / 0.255;
  }
}
