export const CONTROL_MODES = { tap: 'Tap', dpad: 'D-Pad', joystick: 'Joystick', off: 'Off' };

export function sanitizeControlMode(value) {
  return Object.hasOwn(CONTROL_MODES, value) ? value : 'tap';
}

export function directionFromAxes(x, y, deadZone = 0.28) {
  if (Math.max(Math.abs(x), Math.abs(y)) < deadZone) return null;
  if (Math.abs(x) > Math.abs(y)) return x < 0 ? 'left' : 'right';
  return y < 0 ? 'up' : 'down';
}

export function readGamepadInput(gamepad) {
  const pressed = index => Boolean(gamepad?.buttons[index]?.pressed);
  const x = Number(pressed(15)) - Number(pressed(14));
  const y = Number(pressed(13)) - Number(pressed(12));
  return {
    dir: directionFromAxes(x, y) || directionFromAxes(gamepad?.axes[0] ?? 0, gamepad?.axes[1] ?? 0, 0.4),
    confirm: pressed(0),
    cancel: pressed(1),
    menu: pressed(9)
  };
}
