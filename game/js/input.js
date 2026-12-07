// input.js — keyboard and mouse, with edge detection (pressed-this-frame).
// One clear job: read the player's hands and hand the game clean signals.

export function makeInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: new Set(),
    mouse: { x: 0, y: 0, down: false, clicked: false, rightClicked: false },
    canvas,
  };
  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'shoot',
    KeyX: 'pass',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
    KeyP: 'pause',
    KeyM: 'mute',
    Enter: 'confirm',
  };

  window.addEventListener('keydown', (e) => {
    const name = KEYMAP[e.code];
    if (name) {
      if (['up', 'down', 'left', 'right', 'shoot'].includes(name)) e.preventDefault();
      if (!input.keys.has(name)) input.pressed.add(name);
      input.keys.add(name);
    }
  });
  window.addEventListener('keyup', (e) => {
    const name = KEYMAP[e.code];
    if (name) input.keys.delete(name);
  });
  window.addEventListener('blur', () => {
    // Losing focus must never leave a key stuck down: clear everything.
    input.keys.clear();
    input.pressed.clear();
    input.mouse.down = false;
  });

  const toGameCoords = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  canvas.addEventListener('mousemove', (e) => {
    const p = toGameCoords(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toGameCoords(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    if (e.button === 0) { input.mouse.down = true; input.mouse.clicked = true; }
    if (e.button === 2) input.mouse.rightClicked = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) input.mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  return input;
}

// Held-down movement as a unit vector (or zero when no key is held).
export function moveVector(input) {
  let x = 0, y = 0;
  if (input.keys.has('left')) x -= 1;
  if (input.keys.has('right')) x += 1;
  if (input.keys.has('up')) y -= 1;
  if (input.keys.has('down')) y += 1;
  if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
  return { x, y };
}

export function isDown(input, name) {
  return input.keys.has(name);
}

// True only on the frame the key went down — use for one-shot actions.
export function wasPressed(input, name) {
  return input.pressed.has(name);
}

// Call once per frame, after the game has read the inputs.
export function endFrame(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
  input.mouse.rightClicked = false;
}
