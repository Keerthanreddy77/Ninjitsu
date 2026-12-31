/**
 * Gamepad / controller support for the open-world game.
 *
 * DESIGN
 * ------
 * `poll()` is called once per frame from play.ts's animation loop.  It reads
 * the first connected gamepad via `navigator.getGamepads()` and merges its
 * state into the game's existing input model.
 *
 * Continuous keys (WASD, Shift, Space, Q) are written directly to the shared
 * `held` Set WITHOUT synthetic DOM events.  This avoids double-dispatch and
 * the `held.clear()` side-effect in the weave-mode handler.
 *
 * One-shot actions (dodge, kunai, pill, digits, map, pause, crouch) dispatch
 * a synthetic KeyboardEvent so that play.ts's existing `keydown` handler
 * fires — including its side effects such as `moves.press()` for Space and
 * mode toggles for M / Escape.
 *
 * Weave mode (RB) is controlled through `input.startWeave()` / `input.endWeave()`
 * to avoid the `held.clear()` trap in the KeyboardEvent handler.
 *
 * Camera look (right stick) and Attack (RT) write directly to the input
 * adapter's yaw / pitch / clicked properties, bypassing pointer lock
 * entirely.
 *
 * Like the keyboard, blocked input (modal, talk, duel, cutscene) suppresses
 * game actions while the relevant UI is open.
 *
 * STANDARD LAYOUT
 * ---------------
 *   Left stick      →  WASD movement; full deflection → Sprint
 *   Right stick     →  Camera look (yaw / pitch)
 *   A               →  Jump / tree-run (Space)
 *   B               →  Dodge (C)
 *   X               →  Kunai (F)
 *   Y               →  Healing pill (H)
 *   LB / LT         →  Guard (Q)
 *   RB              →  Weave signs (toggle on press / off on release)
 *   RT              →  Attack (left mouse)
 *   D-pad ↑ ↓ ← →  →  Quick slot 1 - 4
 *   Start           →  Pause (Escape)
 *   Select / Back   →  War map (M)
 *   L3 (stick)      →  Crouch toggle (X)
 *   R3              →  (unused)
 *
 * Vibration fires on damage taken (rising edge of `input.hurt > 0.3`).
 */

import { settings } from '../settings.ts';

// ─── Public interface ──────────────────────────────────────────────────

/**
 * Adapter that wraps play.ts's closure-scoped variables so the controller
 * can read and write them through a stable object reference.
 */
export interface ControllerInput {
  readonly held: Set<string>;
  yaw: number;
  pitch: number;
  clicked: number;
  readonly hurt: number;
  readonly mode: string;
  readonly isWeaving: boolean;
  /** `true` when input should be suppressed (cutscene, dialog, duel, etc.). */
  readonly blocked: boolean;
  /** Enter weave mode (called on RB press). */
  startWeave: () => void;
  /** Exit weave mode (called on RB release). */
  endWeave: () => void;
}

// ─── Button indices (Standard Gamepad) ─────────────────────────────────

const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7,
      SELECT = 8, START = 9, L3 = 10, R3 = 11,
      DPAD_UP = 12, DPAD_DOWN = 13, DPAD_LEFT = 14, DPAD_RIGHT = 15;

// ─── Constants ─────────────────────────────────────────────────────────

/** Stick values below this threshold are treated as zero. */
const DEAD_ZONE = 0.15;

/** Stick magnitude above which the hero auto-sprints. */
const SPRINT_THRESHOLD = 0.85;

/** Peak camera rotation rate (rad / s) at full stick deflection. */
const LOOK_SPEED = 3.0;

// ─── Per-frame state ───────────────────────────────────────────────────

/** Keys the controller is currently holding (subset of `held`). */
const ctrlHeld = new Set<string>();

/** Button-down state from the previous frame (indexed by button id). */
const prevDown = new Array<boolean>(20).fill(false);

/** Whether a gamepad was connected the last time `poll()` ran. */
let wasConnected = false;

/** Cached `hurt` from the previous poll, for edge detection. */
let prevHurt = 0;

// ─── Helpers ───────────────────────────────────────────────────────────

/** Apply a dead zone with squared curve for precise low-speed control. */
function dead(v: number): number {
  if (Math.abs(v) < DEAD_ZONE) return 0;
  const a = (Math.abs(v) - DEAD_ZONE) / (1 - DEAD_ZONE);
  return Math.sign(v) * a * a;
}

/** Dispatch a non-repeat KeyboardEvent on `window`. */
function dispatchKey(code: string, type: 'keydown' | 'keyup') {
  window.dispatchEvent(
    new KeyboardEvent(type, {
      code, key: code, bubbles: true, cancelable: true, repeat: false,
    }),
  );
}

/** Attempt vibration on the first connected gamepad.  Silently ignored when unavailable. */
function vibrate(ms: number, weak: number, strong: number) {
  try {
    const gp = navigator.getGamepads?.()?.[0];
    if (!gp) return;
    if (gp.vibrationActuator) {
      gp.vibrationActuator.playEffect('dual-rumble', {
        duration: ms, weakMagnitude: weak, strongMagnitude: strong,
      });
    } else if (gp.hapticActuators?.[0]) {
      (gp.hapticActuators[0] as { pulse: (v: number, t: number) => void }).pulse(weak, ms);
    }
  } catch {
    /* browser may deny when unfocused */
  }
}

// ─── Public API ────────────────────────────────────────────────────────

/**
 * Poll the first connected gamepad and merge its state into the game's
 * input model.  Call at the start of every animation frame so the
 * controller state is available when `control()` runs.
 *
 * @returns `true` when a gamepad was connected and polled.
 */
export function poll(dt: number, input: ControllerInput): boolean {
  const gp = navigator.getGamepads?.()?.[0] ?? null;
  if (!gp?.connected) {
    // ── Clean up on disconnect ─────────────────────────────────────
    if (wasConnected) {
      for (const k of ctrlHeld) input.held.delete(k);
      ctrlHeld.clear();
      if (input.isWeaving) input.endWeave();
      for (let i = 0; i < prevDown.length; i++) prevDown[i] = false;
      prevHurt = 0;
    }
    wasConnected = false;
    return false;
  }
  wasConnected = true;

  const but = gp.buttons;
  const axes = gp.axes;

  // ── 1. Compute desired continuous-key state from hardware ────────
  // Always computed (even when blocked) so ctrlHeld stays in sync
  // and correct keys are restored when the game returns to play.

  const desired = new Set<string>();

  // Left stick → WASD
  const lx = dead(axes[0] ?? 0);
  const ly = dead(axes[1] ?? 0);
  if (ly < -DEAD_ZONE) desired.add('KeyW');
  if (ly >  DEAD_ZONE) desired.add('KeyS');
  if (lx < -DEAD_ZONE) desired.add('KeyA');
  if (lx >  DEAD_ZONE) desired.add('KeyD');

  // Full stick deflection → Sprint
  if (Math.hypot(lx, ly) > SPRINT_THRESHOLD && !input.isWeaving) {
    desired.add('ShiftLeft');
  }

  // LB / LT → Guard (Q)
  if ((but[LB]?.pressed ?? false) || (but[LT]?.pressed ?? false)) {
    desired.add('KeyQ');
  }

  // A → Space (jump / tree-run hold)
  if (but[A]?.pressed ?? false) desired.add('Space');

  // ── 2. Handle panel-toggle keys (always dispatch) ────────────────
  // These must work even while a modal is open so the player can close
  // panels with the controller.  The game's keydown handler processes
  // Escape / M / Tab before its `blocked()` check.

  // Start → Escape (close panels, pause)
  if (but[START]?.pressed && !prevDown[START] && but[START] !== undefined) {
    dispatchKey('Escape', 'keydown');
  }
  // Select → M (toggle map)
  if (but[SELECT]?.pressed && !prevDown[SELECT]) {
    dispatchKey('KeyM', 'keydown');
  }

  // ── 3. Gameplay events (only when not blocked) ──────────────────
  if (!input.blocked) {
    const weaving = input.isWeaving;

    // 3a. Space first-press → dispatch keydown so moves.press() fires
    if (but[A]?.pressed && !prevDown[A]) {
      dispatchKey('Space', 'keydown');
    }

    // 3b. Weave mode (RB)
    if (but[RB]?.pressed && !prevDown[RB]) {
      input.startWeave();
    }
    if (!(but[RB]?.pressed ?? false) && prevDown[RB]) {
      input.endWeave();
    }

    // 3c. One-shot buttons → synthetic keydown
    const oneShot: [number, string][] = [
      [B,           'KeyC'],
      [X,           'KeyF'],
      [Y,           'KeyH'],
      [L3,          'KeyX'],
      [DPAD_UP,     'Digit1'],
      [DPAD_DOWN,   'Digit2'],
      [DPAD_LEFT,   'Digit3'],
      [DPAD_RIGHT,  'Digit4'],
    ];
    for (const [idx, code] of oneShot) {
      if (but[idx]?.pressed && !prevDown[idx]) {
        dispatchKey(code, 'keydown');
      }
    }

    // 3d. RT → Attack
    if ((but[RT]?.pressed ?? false) && !prevDown[RT] && !weaving) {
      input.clicked = 0.25;
    }

    // 3e. Right stick → camera look (applied every frame while deflected)
    const rx = dead(axes[2] ?? 0);
    const ry = dead(axes[3] ?? 0);
    if (rx !== 0 || ry !== 0) {
      const mul = LOOK_SPEED * settings.look * dt * (weaving ? 0.5 : 1);
      input.yaw -= rx * mul;
      input.pitch += ry * mul * (settings.flip ? -1 : 1);
      // Clamp within the limits the keyboard mouse handler establishes.
      if (input.pitch > 1.15)  input.pitch = 1.15;
      if (input.pitch < -0.75) input.pitch = -0.75;
    }
  }

  // ── 4. Update prevDown ─────────────────────────────────────────
  // Always runs (even while blocked) so that no stale edge fires when
  // the game returns to play after a modal was open.
  for (let i = 0; i < Math.min(but.length, 16); i++) {
    prevDown[i] = but[i]?.pressed ?? false;
  }

  // ── 5. Commit continuous keys to `held` ─────────────────────────
  // Remove previously-held controller keys, then add the currently
  // desired ones.  This ensures controller state is always a clean
  // reflection of the gamepad, while keyboard-held keys are left
  // untouched.  (If both sources hold the same key, the controller
  // removing it on gamepad release may briefly release the keyboard's
  // hold too; in practice mixed-input players rarely press the same
  // key on both devices simultaneously.)
  if (!input.blocked) {
    for (const k of ctrlHeld) input.held.delete(k);
    for (const k of desired) input.held.add(k);
  }

  ctrlHeld.clear();
  for (const k of desired) ctrlHeld.add(k);

  // ── 6. Rumble when taking damage ────────────────────────────────
  if (input.hurt > 0.3 && prevHurt <= 0.3) {
    vibrate(120, 0.6, 0.4);
  }
  prevHurt = input.hurt;

  return true;
}
