"use strict";

/* Emergency stop: the one button that stops the car for everyone. */

/* ==========================================================
   EMERGENCY STOP

   The page's own STOP only stops THIS page — the physical
   controller has priority in ackermann_mux and would carry on.
   E-STOP instead asks system_diagnostics.py on the robot to
   freeze ackermann_to_vesc_node, the single node every input
   (controller, web, autonomous) passes through to reach the
   motor, and to hold the motor at speed 0 itself. Nothing can
   move the car until someone presses Release.

   No confirmation on the way in — it is for emergencies. The
   way out asks, and is refused while anyone is holding the
   controller's deadman, so the car never resumes into a live
   command.

   The robot reports the state as "system: E-stop" on
   /diagnostics, so every open dashboard shows the same banner.
========================================================== */

const ESTOP_SERVICE = "/system_diagnostics/emergency_stop";
const ESTOP_RELEASE = "/system_diagnostics/emergency_release";

/* what we believe until the robot's diagnostics confirm it */
let estopLocal = false;
let estopError = "";
let estopBusy = false;

/* Deadman state, read straight from /joy. NOT the mux's
   "unmasked": joy_teleop keeps /teleop alive whenever a pad is
   connected, so the mux reads "joystick unmasked" with nobody
   touching it (spike notes, S-22) and Release would never unlock.
   L1 = buttons[4] (manual), R1 = buttons[5] (autonomous), from
   joy_teleop.yaml. A silent /joy means no pad, so nothing held. */
const JOY_L1 = 4;
const JOY_R1 = 5;
const JOY_FRESH_MS = 1000;

let joyButtons = [];
let joyAt = 0;

function onJoy(message) {

  joyButtons = message.buttons || [];
  joyAt = Date.now();
}

/* a controller is connected to the car: /joy is coming in */
function padOnCar() {
  return Date.now() - joyAt <= JOY_FRESH_MS;
}

function deadmanHeld() {

  if (Date.now() - joyAt > JOY_FRESH_MS) return false;

  return joyButtons[JOY_L1] === 1 || joyButtons[JOY_R1] === 1;
}

function estopDiag() {

  const item = diag["system: E-stop"];

  return item && Date.now() - item.receivedAt < 5000 ? item : null;
}

function estopActive() {

  const item = estopDiag();

  return item ? item.level === 2 : estopLocal;
}

/* what tripped it, when the robot's obstacle stop did: "obstacle stop:
   something 0.62 m ahead at 2.40 m/s (needs 1.40 m to stop)", or "" */
function estopObstacle() {
  const item = estopDiag();
  const action = estopActive() && item && item.values ? item.values["action"] || "" : "";
  return /^obstacle stop:/.test(action) ? action.split(" - ")[0] : "";
}

/* What tripped it, per the robot: "manual" (someone pressed E-STOP), or
   "obstacle" / "controller", the automatic stops that holding L2 may drive
   out of (system_diagnostics.py, AUTO_STOPS) */
function estopKind() {
  const item = estopDiag();
  return estopActive() && item && item.values ? item.values["kind"] || "manual" : "";
}

function estopAutomatic() {
  return estopKind() === "obstacle" || estopKind() === "controller";
}

function estopOverrideOn() {
  const item = estopDiag();
  return estopActive() && Boolean(item && item.values && item.values["override"] === "on");
}

/* the speed L2 allows, from the robot (system_diagnostics.py OVERRIDE_MAX_SPEED) */
function estopOverrideMax() {
  const item = estopDiag();
  const max = Number(item && item.values && item.values["override max m/s"]);
  return Number.isFinite(max) && max > 0 ? max : 0.8;
}

/* a stop pressed on a page blocks arming; an automatic one does not: the
   car stays locked until L2 is held, and the page drives at 0.8 m/s then */
function estopBlocksArming() {
  return estopActive() && !estopAutomatic();
}

/* the warning that the cap goes when the stop ends */
function estopSpeedAfter() {
  const item = estopDiag();
  const after = item && item.values ? item.values["controller m/s after"] : "";
  return after && after !== "unknown"
    ? ` When it ends, the controller goes back to its full top speed of ${after} m/s.`
    : " When it ends, the controller goes back to its full top speed.";
}

/* one sentence on getting out of it, for the banners */
function estopHowOut() {
  const item = estopDiag();
  const values = (item && item.values) || {};
  const max = values["override max m/s"] || "0.8";
  if (estopOverrideOn()) {
    return `L2 held: you can drive at up to ${max} m/s. Let go of L2 and L1 to end the emergency stop.` +
      estopSpeedAfter();
  }
  if (estopAutomatic()) {
    const again = values["override note"] && values["override note"] !== "none"
      ? values["override note"] + ". " : "";
    return again + `Hold L2 (controller or Steam Deck) to drive out at up to ${max} m/s; ` +
      "letting go of L2 and L1 ends the stop. Or clear the way and allow driving again." +
      estopSpeedAfter();
  }
  return "It was pressed on a dashboard, so only Allow driving again turns it off.";
}

/* The page's L2 (the Steam Deck's, or a pad on this laptop), sent to the
   robot 10x a second while an automatic stop is on. The robot only counts
   it once it has seen it let go after the stop, and a page that goes quiet
   counts as let go (system_diagnostics.py, ESTOP_OVERRIDE_TOPIC). */
const ESTOP_OVERRIDE_TOPIC = "/estop_override";
const PAD_BTN_L2 = 6;           // standard gamepad mapping: the left trigger
let overrideSocket = null;

function pageL2() {
  const pads = navigator.getGamepads
    ? [...navigator.getGamepads()].filter(p => p && p.connected && p.mapping === "standard")
    : [];
  if (!pads.length) return null;              // no pad here: say nothing
  return pads.some(p => p.buttons[PAD_BTN_L2] &&
    (p.buttons[PAD_BTN_L2].pressed || p.buttons[PAD_BTN_L2].value > 0.5));
}

function sendPageL2() {
  if (!estopAutomatic() || !ws || ws.readyState !== WebSocket.OPEN) return;
  const held = pageL2();
  if (held === null) return;
  if (overrideSocket !== ws) {
    send({ op: "advertise", topic: ESTOP_OVERRIDE_TOPIC, type: "std_msgs/msg/Bool" });
    overrideSocket = ws;
  }
  send({ op: "publish", topic: ESTOP_OVERRIDE_TOPIC, msg: { data: held } });
}

setInterval(sendPageL2, 100);

function estopFailureText(error) {

  if (/not connected/i.test(error.message)) {
    return "E-STOP could not reach the robot — not connected. " +
      "Use the controller or the car's power switch.";
  }

  if (/does not exist|unavailable|not available/i.test(error.message)) {
    return "E-STOP is not available on this robot: system_diagnostics.py " +
      "is an older copy or not running. Use the controller or the power switch.";
  }

  return "E-STOP failed: " + error.message +
    ". Use the controller or the car's power switch.";
}

async function triggerEstop() {

  /* stop this page first, without waiting for the robot */
  if (typeof driveArmed !== "undefined" && driveArmed) {
    disarmDrive("emergency stop");
  }

  estopLocal = true;
  estopError = "";
  estopBusy = true;
  renderEstop();

  try {

    const result = await call(ESTOP_SERVICE);

    /* success:false still means "holding speed 0", just weaker */
    if (!result.success) estopError = result.message;

  } catch (error) {

    estopLocal = false;
    estopError = estopFailureText(error);

  } finally {

    estopBusy = false;
    renderEstop();
  }
}

async function releaseEstop() {

  if (deadmanHeld()) return;

  const ok = await askConfirm(
    "Allow driving again?",
    "The emergency stop turns off and the car accepts driving commands again, " +
    "from the controller, this page and autonomous code. Make sure the area " +
    "is clear and nobody is about to drive.",
    "Allow driving again");

  if (!ok) return;

  estopBusy = true;
  renderEstop();

  try {

    const result = await call(ESTOP_RELEASE);

    estopLocal = false;
    estopError = result.success ? "" : result.message;

  } catch (error) {

    estopError = "Release failed: " + error.message;

  } finally {

    estopBusy = false;
    renderEstop();
  }
}

function renderEstop() {

  const active = estopActive();
  const item = estopDiag();
  const bar = $("estopBar");

  bar.hidden = !active && !estopError;
  bar.classList.toggle("error-only", !active && Boolean(estopError));

  const why = estopWhy();

  $("estopText").innerHTML =
    active && why
      ? `<strong>${escapeHtml(why.title)}</strong> ` + escapeHtml(why.text) +
        " " + escapeHtml(estopHowOut())
      : active
      ? "<strong>Emergency stop is on.</strong> " +
        "The car will not move for anyone — controller, this page or autonomous code."
      : escapeHtml(estopError);

  /* what the robot actually did, e.g. "locked the mux (/emergency_stop)" */
  const action =
    active && item && item.values ? item.values["action"] || "" : "";

  $("estopDetail").textContent =
    active
      ? estopBusy && !item
        ? "Sending to the robot…"
        : (action ? "Robot: " + action + "." : "") +
          (estopError ? " " + estopError : "")
      : "";

  const release = $("estopRelease");
  const deadman = deadmanHeld();

  release.hidden = !active;
  release.disabled = estopBusy || deadman;
  release.title =
    deadman
      ? "Someone is holding the controller's deadman — they must let go first"
      : "Let the car be driven again";
  release.textContent =
    deadman ? "Allow driving again (controller in use)" : "Allow driving again";

  renderCockpitEstop(active, release);

  const button = $("estopBtn");

  button.classList.toggle("active", active);
  /* the full name where there is room, "E-stop" on phones (CSS) */
  button.innerHTML =
    icon("stopSign") +
    `<span class="estop-long">Emergency stop${active ? " on" : ""}</span>` +
    `<span class="estop-short">E-stop${active ? " on" : ""}</span>`;
}

/* title and sentence for what tripped it; null for a press on the page */
function estopWhy() {
  const obstacle = estopObstacle();
  if (obstacle) {
    return { title: "Obstacle stop.",
      text: "The car stopped itself: " + obstacle.replace(/^obstacle stop:\s*/, "") + "." };
  }
  if (estopKind() === "controller") {
    return { title: "Controller lost.",
      text: "The controller disconnected while autonomous code was driving, so the car stopped itself." };
  }
  return null;
}

/* the same state over the driving view, so nobody drives on without
   knowing it is on; small while L2 drives out, so the picture stays clear */
function renderCockpitEstop(active, release) {
  const banner = $("cockpitEstopBanner");
  banner.hidden = !active;
  if (!active) return;
  const why = estopWhy();
  const out = estopOverrideOn();
  banner.classList.toggle("driving", out);
  $("cockpitEstopTitle").textContent = out ? "Emergency stop: L2 held"
    : why ? why.title.replace(/\.$/, "") + ": emergency stop on" : "Emergency stop is on";
  $("cockpitEstopText").textContent = out ? estopHowOut()
    : (why ? why.text + " " : "The car will not move for anyone. ") + estopHowOut();
  const mine = $("cockpitEstopRelease");
  mine.hidden = out;
  mine.disabled = release.disabled;
  mine.title = release.title;
  mine.textContent = release.textContent;
}

$("estopBtn").onclick = triggerEstop;
$("estopRelease").onclick = releaseEstop;
$("cockpitEstopRelease").onclick = releaseEstop;
