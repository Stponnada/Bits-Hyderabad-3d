// The chess courtyard: the HUD button that takes you there, the prompt at the board, and the game's lifetime.
import { CHESS } from './venues.js';
import { startChess3D } from './chess3d.js';

const $ = (id) => document.getElementById(id);

function playerName() {
  try { return localStorage.getItem('bits-player-name') || 'You'; } catch { return 'You'; }
}

export function createGamesManager({ scene, camera, renderer, teleportTo, onEnterGame, onExitGame }) {
  let game = null, near = false, lastCheck = 0;
  const prompt = $('venuePrompt'), hud = $('liveGameHud');
  const goToCourtyard = () => teleportTo(CHESS.tp.x, CHESS.tp.z, CHESS.tp.yaw);

  prompt.innerHTML = `
    <span class="vp-title">${CHESS.emoji} <strong>${CHESS.name}</strong> <small>${CHESS.tagline}</small></span>
    <button class="g-btn sm" id="vpPlay">Play chess</button>`;
  const showPrompt = () => { prompt.hidden = !near || game !== null; };

  function startMatch() {
    if (game) return;
    goToCourtyard();
    onEnterGame?.();
    document.body.classList.add('in-3d-game');
    game = startChess3D({
      scene, camera, renderer, hudEl: hud,
      match: { role: 'solo', game: 'chess', hostName: playerName() },
      onExit: exitMatch,
    });
    showPrompt();
  }

  function exitMatch() {
    if (!game) return;
    game.destroy?.();
    game = null;
    hud.hidden = true;
    hud.innerHTML = '';
    document.body.classList.remove('in-3d-game');
    onExitGame?.();
    showPrompt();
  }

  $('vpPlay').onclick = startMatch;
  $('gamesBtn').onclick = (e) => { e.currentTarget.blur(); goToCourtyard(); };

  function update(now, dt = 0.016) {
    if (game) { game.update?.(dt); return; }
    if (now - lastCheck < 250) return;
    lastCheck = now;
    near = Math.hypot(camera.position.x - CHESS.x, camera.position.z - CHESS.z) <= CHESS.radius;
    showPrompt();
  }

  return {
    update,
    get inGame() { return game !== null; },
    exitMatch,
  };
}
