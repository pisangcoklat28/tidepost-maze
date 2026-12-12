// Keyboard and mouse translation. The game state machine in main.js owns
// every rule; this module only turns raw events into intentions.

const DIRECTIONS = {
  ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
};

export function bindInput(canvas, view, handlers) {
  window.addEventListener('keydown', (event) => {
    const dir = DIRECTIONS[event.code];
    if (dir) {
      event.preventDefault();
      handlers.onDirection(dir);
      return;
    }
    if (event.code === 'Space' || event.code === 'Enter') {
      event.preventDefault();
      handlers.onConfirm();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      handlers.onPause();
    } else if (event.code === 'KeyR') {
      handlers.onRestart();
    } else if (event.code === 'KeyM') {
      handlers.onMap();
    }
  });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * view.width;
    const y = ((event.clientY - rect.top) / rect.height) * view.height;
    handlers.onClick(x, y);
  });
}
