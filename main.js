const canvas = document.querySelector('#palette');
const display = canvas.getContext('2d');
const scene = document.createElement('canvas');
const context = scene.getContext('2d');
const nearScene = document.createElement('canvas');
const nearContext = nearScene.getContext('2d');
const position = { x: 0.25, y: 0 };
// Set to true to restore solid sides and undersides after the one-way experiment.
const solidObjectCollision = false;
const landedPlatformColor = '#7a526e'; // Also used for Group 3 in the editor.
const landedPlatforms = new Set();
// Editable settings are shared by rendering, physics, and the settings panel.
const settings = {
  startingSpeed: 0.1, acceleration: 0.2, pivotRetention: 0.9,
  gravity: 6.41, tapJump: 1.5, holdJump: 3.7,
  playerWidth: 1, playerHeight: 2, unitWidth: 0.055, unitHeight: 0.035,
  buttonWidth: 1, buttonHeight: 0.25, firstRight: 2.5, groundButtonOffset: 0.5, firstWidth: 16, firstHeight: 2, firstLift: 0,
  secondWidth: 8, secondHeight: 2, platformGap: 9, clearance: 2,
  riseSpeed: 2, rulerInterval: 1, rulerMajorEvery: 5,
  cameraMode: 'centered', cameraEase: 12, groundLevel: 0.94, cloudDensity: 0.7,
  projectionMode: 'pivot', pivotX: 0.45, pivotSpeedResponse: 1, pivotY: -1.45, pivotReach: 1.6, curvePower: 8.5, curveWidth: 1.05, curveDepth: 1, compression: 10, compressionPower: 10, nearField: 0,
  skyColor: '#F6E7D8', groundColor: '#F68989',
  objectColor: '#C65D7B', playerColor: '#874356',
};
// Values visible in David's reference screenshot. Other settings are retained.
const screenshotPreset = {
  startingSpeed: 0.1, acceleration: 0.2, pivotRetention: 0.9,
  gravity: 6.41, tapJump: 1.5, holdJump: 3.7, playerWidth: 1,
  cameraMode: 'centered', cameraEase: 12, groundLevel: 0.94,
  projectionMode: 'pivot', pivotX: 0.45, pivotY: -1.45, pivotReach: 1.6,
  curvePower: 8.5, curveWidth: 1.05, curveDepth: 1, compression: 10,
  compressionPower: 10, nearField: 0,
};
let cameraX = 0;
let facingDirection = 0;
let cameraKeepingPace = false;
let horizontalDirection = 0;
let horizontalSpeed = 0;
// A down press squashes the sprite, then it returns to its configured size.
let squash = 0;
const squashRecoverySeconds = 1.2;
let pivotShift = 0;
let verticalVelocity = 0;
let grounded = true;
let buttonPressed = false;
let platformButtonPressed = false;
let platformRise = 0;
let secondPlatformRise = 0;
// Each stop sends the player back across the world. The last button is an
// endpoint and can be depressed without creating another group.
const extraButtons = [false, false, false, false];
// Offsets, widths, thicknesses and clearances are in world units. The first
// two groups accompany the original stages; the remaining groups alternate
// sides, and only their last platform carries a button.
const platformGroups = [
  { trigger: 'ground', rise: 0, platforms: [
    // A low approach, a bridge to the floating platform, and an overhead ledge.
    { offset: 3, width: 11, thickness: 2, elevation: 0 },
    { offset: -21, width: 6, thickness: 2, elevation: 0, bridge: true },
    { offset: -12, width: 8, thickness: 1, elevation: 7 },
  ] },
  { trigger: 'first', rise: 0, platforms: [
    { offset: -37, width: 10, thickness: 1, elevation: 4 },
    { offset: -49, width: 11.5, thickness: 2, elevation: 5 },
    { offset: -58.5, width: 9, thickness: 1, elevation: 5 },
  ] },
  { trigger: 0, button: 1, rise: 0, platforms: [
    { offset: 14.5, width: 10, thickness: 1, elevation: 2 },
    { offset: 26.5, width: 11, thickness: 2, elevation: 3 },
    { offset: 38, width: 9, thickness: 1, elevation: 3 },
    { offset: 47.5, width: 12, thickness: 2, elevation: 4 },
  ] },
  { trigger: 1, button: 2, rise: 0, platforms: [
    { offset: -70.5, width: 11.5, thickness: 1, elevation: 4 },
    { offset: -81.5, width: 9, thickness: 2, elevation: 5 },
    { offset: -93, width: 11, thickness: 1, elevation: 5 },
    { offset: -103, width: 9.5, thickness: 2, elevation: 6 },
  ] },
  { trigger: 2, button: 3, rise: 0, platforms: [
    { offset: 60, width: 9, thickness: 1, elevation: 6 },
    { offset: 69.5, width: 11, thickness: 2, elevation: 7 },
    { offset: 83, width: 9, thickness: 1, elevation: 7 },
    { offset: 92.5, width: 12, thickness: 2, elevation: 8 },
  ] },
];
// Preserve old browser layouts while migrating them to absolute coordinates.
let independentSecondX = null;
let legacyGeometry = true;
try {
  const v2 = JSON.parse(localStorage.getItem('latch-level-v2') || 'null');
  const useV2 = v2 && v2.version === 2 && Number.isFinite(v2.secondX) && Array.isArray(v2.groups) && v2.groups.length === platformGroups.length;
  if (useV2) { independentSecondX = v2.secondX; legacyGeometry = false; }
  const saved = useV2 ? v2.groups : JSON.parse(localStorage.getItem('latch-level') || 'null');
  if (Array.isArray(saved) && saved.length === platformGroups.length) {
    saved.forEach((item, index) => {
      const group = platformGroups[index];
      const allowed = ['ground', 'first', 0, 1, 2].filter(t =>
        typeof t !== 'number' || group.button === undefined || t < group.button);
      if (!item || !Array.isArray(item.platforms) || item.platforms.length < (index < 2 ? 0 : 1) || item.platforms.length > 12) return;
      const valid = item.platforms.every(p => p && Number.isFinite(p.offset) && p.offset >= -500 && p.offset <= 500 &&
        Number.isFinite(p.width) && p.width >= 1 && p.width <= 60 && Number.isInteger(p.thickness) && p.thickness >= 1 && p.thickness <= 8 &&
        Number.isInteger(p.elevation) && p.elevation >= 0 && p.elevation <= 8);
      if (!valid) return;
      if (allowed.includes(item.trigger)) group.trigger = item.trigger;
      group.platforms = item.platforms.map((p, j) => ({ offset: p.offset, width: p.width,
        thickness: p.thickness, elevation: p.elevation,
        ...(index === 0 && p.bridge === true ? { bridge: true } : {}) }));
      if (group.button !== undefined && Number.isInteger(item.buttonPlatform) && item.buttonPlatform >= 0 && item.buttonPlatform < item.platforms.length) group.buttonPlatform = item.buttonPlatform;
    });
  }
} catch { /* Ignore malformed or unavailable browser storage. */ }
// Legacy relative dimensions are used only while migrating old browser data.
function platformDimensions(platform, group) {
  if (!legacyGeometry) return { offset: platform.offset, width: platform.width };
  if (platform.bridge) {
    return {
      offset: -(settings.firstWidth - settings.firstRight) - settings.platformGap + 1.5,
      width: Math.max(1, settings.platformGap - 3),
    };
  }
  const followsSecond = group === platformGroups[1] || group === platformGroups[3];
  const leftShift = followsSecond
    ? 26.5 - (settings.firstWidth - settings.firstRight + settings.platformGap + settings.secondWidth)
    : 0;
  return { offset: platform.offset + leftShift, width: platform.width };
}
function secondLeftUnits() {
  return independentSecondX ?? (settings.firstRight - settings.firstWidth - settings.platformGap - settings.secondWidth);
}
let updateOpenLevelMap = () => {};
let jumpOrigin = 0;
function jumpUnit() {
  const { width, height } = canvas.getBoundingClientRect();
  return Math.min(width * settings.unitWidth, height * settings.unitHeight) / height;
}
let lastFrame;
function cloudVisible(index, lane) {
  const value = Math.sin(index * 127.1 + lane * 311.7 + 43.2) * 43758.5453;
  return value - Math.floor(value) < settings.cloudDensity;
}

function render() {
  const { width, height } = canvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  const displayWidth = Math.round(width * scale);
  const displayHeight = Math.round(height * scale);
  if (canvas.width !== displayWidth) canvas.width = displayWidth;
  if (canvas.height !== displayHeight) canvas.height = displayHeight;
  const sceneRadius = Math.ceil(1 + (1 + settings.compression) * (settings.cameraMode === 'centered' ? 0.5 : 0.9));
  const sceneScaleX = Math.min(scale, 6144 / (width * (sceneRadius * 2 + 1)));
  const sceneScaleY = Math.min(scale, 2);
  const nearRadius = 1;
  const nearScaleX = Math.min(scale, 6144 / (width * 3));
  const ground = height * settings.groundLevel;
  const unit = Math.min(width * settings.unitWidth, height * settings.unitHeight);
  if (settings.cameraMode === 'centered') {
    cameraX = position.x + unit * settings.playerWidth / (2 * width) - 0.5;
  } else {
    if (position.x - cameraX < 0.1) cameraX = position.x - 0.1;
    if (position.x - cameraX > 0.9) cameraX = position.x - 0.9;
  }
  // Draw a bounded wide image and, when needed, a sharper image around the
  // player. Both use the same world coordinates and collision geometry.
  function paintScene(context, target, radius, horizontalScale) {
    const sceneWidth = Math.round(width * (radius * 2 + 1) * horizontalScale);
    const sceneHeight = Math.round(height * sceneScaleY);
    if (target.width !== sceneWidth) target.width = sceneWidth;
    if (target.height !== sceneHeight) target.height = sceneHeight;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, target.width, target.height);
    context.setTransform(horizontalScale, 0, 0, sceneScaleY, width * radius * horizontalScale, 0);
  // Anchor the ruler in world space so its marks move with the terrain.
  const worldLeft = (cameraX - 0.25) * width;
  const tickUnit = unit * settings.rulerInterval;
  const firstTick = Math.floor((worldLeft - width * radius) / tickUnit);
  const lastTick = Math.ceil((worldLeft + width * (radius + 1)) / tickUnit);
  context.fillStyle = settings.playerColor;
  for (let tick = firstTick; tick <= lastTick; tick++) {
    const x = Math.round(tick * tickUnit - worldLeft);
    const major = tick % settings.rulerMajorEvery === 0;
    context.fillRect(x, ground, major ? 2 : 1, unit * (major ? 1.5 : 1));
    if (major) {
      context.font = `${Math.max(8, Math.min(12, unit * 0.45))}px system-ui, sans-serif`;
      context.textAlign = 'center'; context.textBaseline = 'bottom';
      context.fillText(String(Number((tick * settings.rulerInterval).toFixed(2))), x, ground - 3);
    }
  }
  if (platformRise > 0) {
    const left = width * (0.25 - cameraX) - unit * (settings.firstWidth - settings.firstRight);
    const bottom = ground - unit * settings.firstLift * platformRise;
    const top = bottom - unit * settings.firstHeight * platformRise;
    const platformWidth = unit * settings.firstWidth;
    const platformHeight = unit * settings.firstHeight * platformRise;
    context.save();
    context.beginPath();
    context.rect(left, top, platformWidth, platformHeight);
    context.clip();
    context.strokeStyle = landedPlatforms.has('first') ? landedPlatformColor : settings.objectColor;
    context.lineWidth = 1;
    const spacing = Math.max(6, unit * 0.5);
    for (let offset = -platformHeight; offset < platformWidth + platformHeight; offset += spacing) {
      context.beginPath();
      context.moveTo(left + offset, top);
      context.lineTo(left + offset + platformHeight, bottom);
      context.moveTo(left + offset, bottom);
      context.lineTo(left + offset + platformHeight, top);
      context.stroke();
    }
    context.lineWidth = unit * 0.5;
    context.strokeRect(left, top, platformWidth, platformHeight);
    context.restore();
    const buttonHeight = platformButtonPressed ? Math.max(1, unit * 0.04) : unit * settings.buttonHeight;
    context.fillStyle = settings.objectColor;
    context.fillRect(width * (0.25 - cameraX) + unit * (settings.firstRight - (settings.firstWidth + settings.buttonWidth) / 2), top - buttonHeight, unit * settings.buttonWidth, buttonHeight);
  }
  if (secondPlatformRise > 0) {
    const left = width * (0.25 - cameraX) + unit * secondLeftUnits();
    const top = ground - unit * (settings.clearance + settings.secondHeight) * secondPlatformRise;
    const bottom = ground - unit * settings.clearance * secondPlatformRise;
    const platformWidth = unit * settings.secondWidth;
    const platformHeight = bottom - top;
    context.save();
    context.beginPath();
    context.rect(left, top, platformWidth, platformHeight);
    context.clip();
    context.strokeStyle = landedPlatforms.has('second') ? landedPlatformColor : settings.objectColor;
    context.lineWidth = 1;
    const spacing = Math.max(6, unit * 0.5);
    for (let offset = -platformHeight; offset < platformWidth + platformHeight; offset += spacing) {
      context.beginPath();
      context.moveTo(left + offset, top);
      context.lineTo(left + offset + platformHeight, bottom);
      context.moveTo(left + offset, bottom);
      context.lineTo(left + offset + platformHeight, top);
      context.stroke();
    }
    context.lineWidth = unit * 0.5;
    context.strokeRect(left, top, platformWidth, platformHeight);
    context.restore();
    const buttonHeight = extraButtons[0] ? Math.max(1, unit * 0.04) : unit * settings.buttonHeight;
    context.fillStyle = settings.objectColor;
    context.fillRect(left + (platformWidth - unit * settings.buttonWidth) / 2,
      top - buttonHeight, unit * settings.buttonWidth, buttonHeight);
  }
  for (const group of platformGroups) {
    if (group.rise <= 0) continue;
    for (let platformIndex = 0; platformIndex < group.platforms.length; platformIndex++) {
      const platform = group.platforms[platformIndex];
      const bottom = ground - unit * platform.elevation * group.rise;
      const platformHeight = unit * platform.thickness * group.rise;
      const top = bottom - platformHeight;
      const dimensions = platformDimensions(platform, group);
      const left = width * (0.25 - cameraX) + dimensions.offset * unit;
      const platformWidth = dimensions.width * unit;
      context.save();
      context.beginPath();
      context.rect(left, top, platformWidth, platformHeight);
      context.clip();
      context.strokeStyle = landedPlatforms.has(platform) ? landedPlatformColor : settings.objectColor;
      context.lineWidth = 1;
      const spacing = Math.max(6, unit * 0.5);
      for (let offset = -platformHeight; offset < platformWidth + platformHeight; offset += spacing) {
        context.beginPath();
        context.moveTo(left + offset, top);
        context.lineTo(left + offset + platformHeight, bottom);
        context.moveTo(left + offset, bottom);
        context.lineTo(left + offset + platformHeight, top);
        context.stroke();
      }
      context.lineWidth = unit * 0.5;
      context.strokeRect(left, top, platformWidth, platformHeight);
      context.restore();
      if (group.button !== undefined && platformIndex === (group.buttonPlatform ?? group.platforms.length - 1)) {
        const pressed = extraButtons[group.button];
        const buttonHeight = pressed ? Math.max(1, unit * 0.04) : unit * settings.buttonHeight;
        context.fillStyle = settings.objectColor;
        context.fillRect(left + (platformWidth - unit * settings.buttonWidth) / 2,
          top - buttonHeight, unit * settings.buttonWidth, buttonHeight);
      }
    }
  }
  const spriteWidth = settings.playerWidth + (2 - settings.playerWidth) * squash;
  const spriteHeight = settings.playerHeight + (1 - settings.playerHeight) * squash;
  const x = (position.x - cameraX) * width + (settings.playerWidth - spriteWidth) * unit / 2;
  const bottom = Math.max(spriteHeight * unit, Math.min(ground, ground + position.y * height));
  context.fillStyle = settings.playerColor;
  context.fillRect(x, bottom - spriteHeight * unit, spriteWidth * unit, spriteHeight * unit);
  context.fillStyle = settings.objectColor;
  const buttonHeight = buttonPressed ? Math.max(1, unit * 0.04) : unit * settings.buttonHeight;
  context.fillRect(width * (0.25 + settings.groundButtonOffset - cameraX), ground - buttonHeight, unit * settings.buttonWidth, buttonHeight);

  }
  paintScene(context, scene, sceneRadius, sceneScaleX);
  const useNearScene = nearScaleX > sceneScaleX * 1.05;
  if (useNearScene) paintScene(nearContext, nearScene, nearRadius, nearScaleX);

  // Bend the view around the player and compress distant horizontal space.
  // The scene and all collision calculations remain in world coordinates.
  display.setTransform(scale, 0, 0, scale, 0, 0);
  display.fillStyle = settings.skyColor;
  display.fillRect(0, 0, width, height);
  const focalX = (position.x - cameraX + jumpUnit() * height * settings.playerWidth / (2 * width)) * width;
  const sourceX = (screenX) => {
    const distance = screenX - focalX;
    // Show more distant world near the edges while preserving local scale.
    const normalized = distance / Math.max(focalX, width - focalX);
    const compression = settings.compression;
    const power = settings.compressionPower * settings.curvePower / 4;
    const edgeDistance = Math.abs(normalized);
    const beyondNearField = Math.max(0, (edgeDistance - settings.nearField) / (1 - settings.nearField));
    return focalX + distance * (1 + compression * beyondNearField ** power);
  };
  // The sun and clouds share the same background parallax, independent of
  // the world's pivot and compression. The sun is anchored to spawn.
  const skyParallax = 0.12;
  const sunRadius = Math.min(width * 0.075, 32);
  const sunX = width / 2 + (0.25 - (cameraX + 0.5)) * width * skyParallax;
  if (sunX + sunRadius >= 0 && sunX - sunRadius <= width) {
    display.beginPath();
    display.arc(sunX, height * 0.16, sunRadius, 0, Math.PI * 2);
    display.fillStyle = landedPlatformColor;
    display.fill();
  }
  // Decorative clouds sit behind the curved world and drift with the camera.
  const cloudStep = width * 2.15;
  const cloudOffset = ((cameraX * width * skyParallax) % cloudStep + cloudStep) % cloudStep;
  const cloudIndex = Math.floor(cameraX * width * skyParallax / cloudStep);
  const cloudBaseWidth = Math.min(width * 0.285, 114);
  const laneHeight = cloudBaseWidth * 1.15 * 0.75 + 6;
  // Spaced lanes keep the large hexagons from overlapping.
  for (let lane = 0; lane < 3; lane++) {
  for (let i = -1; i <= 3; i++) {
    if (lane === 2 && (i + cloudIndex) % 2 !== 0) continue;
    if (!cloudVisible(i + cloudIndex, lane)) continue;
    const variant = ((i + cloudIndex + lane) % 3 + 3) % 3;
    const clusterX = i * cloudStep - cloudOffset + cloudStep / 4 + (lane % 2) * cloudStep / 2;
    const clusterY = height * 0.03 + laneHeight * (lane + 0.5);
    const count = [2, 3, 4][variant];
    const widths = Array.from({ length: count }, (_, j) =>
      cloudBaseWidth * [0.8, 1, 1.15][(j + variant) % 3]);
    const gap = Math.max(3, width * 0.012);
    const clusterWidth = widths.reduce((sum, size) => sum + size, 0) + gap * (count - 1);
    if (clusterX + clusterWidth / 2 < 0 || clusterX - clusterWidth / 2 > width || clusterY - laneHeight / 2 > height) continue;
    let left = clusterX - clusterWidth / 2;
    // Vary proportions and sizes while keeping each bounding box separate.
    for (let hexagon = 0; hexagon < count; hexagon++) {
    const cloudWidth = widths[hexagon];
    const cloudHeight = cloudWidth * [0.45, 0.6, 0.75][(hexagon + variant) % 3];
    const topHalfWidth = cloudWidth * [0.2, 0.28, 0.36][(hexagon + 2 * variant) % 3];
    const x = left + cloudWidth / 2;
    const y = clusterY;
    left += cloudWidth + gap;
    display.save();
    display.beginPath();
    display.moveTo(x - cloudWidth / 2, y);
    display.lineTo(x - topHalfWidth, y - cloudHeight / 2);
    display.lineTo(x + topHalfWidth, y - cloudHeight / 2);
    display.lineTo(x + cloudWidth / 2, y);
    display.lineTo(x + topHalfWidth, y + cloudHeight / 2);
    display.lineTo(x - topHalfWidth, y + cloudHeight / 2);
    display.closePath();
    display.strokeStyle = '#9fc9d4';
    display.lineWidth = 1;
    display.stroke();
    display.clip();
    display.beginPath();
    for (let offset = -cloudHeight; offset < cloudWidth + cloudHeight; offset += 7) {
      display.moveTo(x - cloudWidth / 2 + offset, y - cloudHeight / 2);
      display.lineTo(x - cloudWidth / 2 + offset + cloudHeight, y + cloudHeight / 2);
      display.moveTo(x - cloudWidth / 2 + offset, y + cloudHeight / 2);
      display.lineTo(x - cloudWidth / 2 + offset + cloudHeight, y - cloudHeight / 2);
    }
    display.stroke();
    display.restore();
    }
  }
  }
  const curveRadiusX = width / 2 * settings.curveWidth;
  const curveHeight = ground * settings.curveDepth;
  const surfaceY = (screenX) => ground - curveHeight * Math.abs((screenX - focalX) / curveRadiusX) ** settings.curvePower;
  // Adjacent normals intersect at the local radius of curvature. Limit the
  // visible height before that point so tall objects cannot fold over.
  const tallestPlatform = Math.max(settings.firstLift + settings.firstHeight, settings.clearance + settings.secondHeight,
    ...platformGroups.flatMap(group => group.platforms.map(platform => platform.elevation + platform.thickness)));
  const maxWorldHeight = unit * (tallestPlatform + settings.buttonHeight + settings.playerHeight + Math.max(settings.tapJump, settings.holdJump));
  // Keep the pivot above the entire visible ground and farther away than the
  // tallest object so rays cannot cross before they reach their common point.
  const pivotX = width * Math.max(-1, Math.min(2, settings.pivotX + pivotShift));
  const pivotY = Math.min(height * settings.pivotY, surfaceY(0) - 1, surfaceY(width) - 1);
  const pivotDistance = Math.max(maxWorldHeight * 1.2, (ground - pivotY) * settings.pivotReach);
  // Fill the curved ground independently so transparent, rotated scene strips
  // can lean out from its surface without exposing seams in the background.
  display.fillStyle = settings.groundColor;
  display.beginPath();
  display.moveTo(0, height);
  for (let x = 0; x < width; x += 1) display.lineTo(x, surfaceY(x));
  display.lineTo(width, surfaceY(width));
  display.lineTo(width, height);
  display.closePath();
  display.fill();

  // Rotate each thin world slice along the local surface tangent. Its height
  // then points along the surface normal, including on the near-vertical walls.
  const stripWidth = 1 / scale;
  for (let screenX = 0; screenX < width; screenX += stripWidth) {
    const nextX = Math.min(width, screenX + stripWidth);
    const sourceLeft = sourceX(screenX);
    const sourceRight = sourceX(nextX);
    const midpoint = (screenX + nextX) / 2;
    const distance = midpoint - focalX;
    const power = settings.curvePower;
    const slope = -power * curveHeight * Math.sign(distance) * Math.abs(distance) ** (power - 1) / curveRadiusX ** power;
    const bend = power <= 1 ? 0 : power * (power - 1) * curveHeight * Math.max(Math.abs(distance), 0.001) ** (power - 2) / curveRadiusX ** power;
    const radius = bend > 0 ? (1 + slope * slope) ** 1.5 / bend : Infinity;
    const normalScale = Math.min(1, 0.8 * radius / maxWorldHeight);
    const angle = Math.atan(slope);
    display.save();
    display.translate(screenX, surfaceY(screenX));
    if (settings.projectionMode === 'normal') {
      // Original mode: objects lean out perpendicular to the ground.
      display.rotate(angle);
      display.scale(1, normalScale);
    } else if (settings.projectionMode === 'pivot') {
      // Each vertical slice points toward the same pivot. Every point above
      // the ground moves along its own ray without crossing neighboring rays.
      display.transform(1, 0, -(pivotX - screenX) / pivotDistance,
        (surfaceY(screenX) - pivotY) / pivotDistance, 0, 0);
    } else {
      // Unfolded keeps screen x monotonic at every height.
      display.scale(1, normalScale);
    }
    const sliceWidth = settings.projectionMode === 'normal'
      ? (nextX - screenX) / Math.cos(angle) + 0.5 / scale
      : nextX - screenX;
    const nearby = useNearScene && sourceLeft >= -width * nearRadius && sourceRight <= width * (nearRadius + 1);
    const sourceScene = nearby ? nearScene : scene;
    const sourceScale = nearby ? nearScaleX : sceneScaleX;
    const sourceRadius = nearby ? nearRadius : sceneRadius;
    display.drawImage(sourceScene,
      (sourceLeft + width * sourceRadius) * sourceScale, 0, (sourceRight - sourceLeft) * sourceScale, sourceScene.height,
      0, -ground, sliceWidth, height);
    display.restore();
  }
}

const controls = document.querySelector('.controls');
const movementButtons = controls.querySelectorAll('button');
let reverseArmed = false;
const reverseWindowSeconds = 1.2;
const stopHoldSeconds = 0.45;
let reverseRemaining = 0;
let downHold = null;
let blockedDirection = 0;
let wallJumpReady = false;
let wallAdjacent = false;
const jumpPointers = new Set();
function updateMovementButtons() {
  const directions = horizontalDirection > 0 ? [reverseArmed ? 'left' : 'down', 'up']
    : horizontalDirection < 0 ? ['up', reverseArmed ? 'right' : 'down']
      : ['left', 'right'];
  const symbols = { left: '←', right: '→', up: '↑', down: '↓' };
  directions.forEach((direction, index) => {
    const button = movementButtons[index];
    const wallJump = !horizontalDirection && wallAdjacent && (grounded || wallJumpReady) &&
      ((direction === 'left' && blockedDirection === -1) || (direction === 'right' && blockedDirection === 1));
    const symbol = wallJump ? (wallJumpReady ? (blockedDirection > 0 ? '↖' : '↗') : '↑') : symbols[direction];
    if (button.dataset.move !== direction || button.textContent !== symbol) {
      button.dataset.move = direction;
      button.textContent = symbol;
      button.setAttribute('aria-label', wallJump
        ? (wallJumpReady ? `Jump up and ${blockedDirection > 0 ? 'left' : 'right'} away from obstacle` : 'Jump straight up beside obstacle')
        : `Move ${direction}`);
    }
  });
}
function move(event) {
  const direction = event.target.closest('button')?.dataset.move;
  if (!direction) return;
  if (direction === 'left' || direction === 'right') {
    let nextDirection = direction === 'left' ? -1 : 1;
    const wallJump = !horizontalDirection && wallAdjacent && (grounded || wallJumpReady) && nextDirection === blockedDirection;
    if (wallJump && !wallJumpReady) {
      wallJumpReady = true;
      startJump(event);
      updateMovementButtons();
      render();
      return;
    }
    if (wallJump) nextDirection = -nextDirection;
    if (nextDirection !== facingDirection) cameraKeepingPace = false;
    if (horizontalDirection && nextDirection !== horizontalDirection) horizontalSpeed *= settings.pivotRetention;
    horizontalDirection = nextDirection;
    facingDirection = nextDirection;
    reverseArmed = false;
    reverseRemaining = 0;
    downHold = null;
    blockedDirection = 0;
    wallJumpReady = false;
    wallAdjacent = false;
    if (wallJump) startJump(event);
  }
  if (direction === 'up' && grounded) {
    startJump(event);
  }
  if (direction === 'down') {
    squash = 1;
    horizontalSpeed *= 0.5;
    reverseArmed = true;
    reverseRemaining = reverseWindowSeconds;
    if (event.type === 'pointerdown') {
      downHold = { pointerId: event.pointerId, elapsed: 0, speed: horizontalSpeed };
      event.target.closest('button').setPointerCapture(event.pointerId);
    }
    if (position.y < 0) verticalVelocity = Math.max(verticalVelocity, Math.sqrt(2 * settings.gravity * jumpUnit() * settings.holdJump));
  }
  updateMovementButtons();
  render();
}
function startJump(event) {
  jumpOrigin = position.y;
  grounded = false;
  verticalVelocity = -Math.sqrt(2 * settings.gravity * jumpUnit() * settings.holdJump);
  if (event.type === 'pointerdown') {
    jumpPointers.add(event.pointerId);
    event.target.closest('button').setPointerCapture(event.pointerId);
  }
}
controls.addEventListener('pointerdown', move);
function releaseJump(event) {
  if (!jumpPointers.delete(event.pointerId) || verticalVelocity >= 0) return;
  // Limit the remaining rise to the short-jump height when released early.
  const remainingRise = Math.max(0, jumpUnit() * settings.tapJump + position.y - jumpOrigin);
  verticalVelocity = -Math.min(-verticalVelocity, Math.sqrt(2 * settings.gravity * remainingRise));
}
controls.addEventListener('pointerup', releaseJump);
controls.addEventListener('pointercancel', releaseJump);
function releaseDown(event) {
  if (!downHold || downHold.pointerId !== event.pointerId) return;
  downHold = null;
  if (reverseArmed) reverseRemaining = reverseWindowSeconds;
}
controls.addEventListener('pointerup', releaseDown);
controls.addEventListener('pointercancel', releaseDown);
controls.addEventListener('click', (event) => { if (event.detail === 0) move(event); });
updateMovementButtons();
window.addEventListener('resize', render);
render();

function animate(time) {
  if (lastFrame !== undefined) {
    const seconds = Math.min((time - lastFrame) / 1000, 0.05);
    if (downHold) {
      downHold.elapsed += seconds;
      horizontalSpeed = downHold.speed * Math.max(0, 1 - downHold.elapsed / stopHoldSeconds);
      if (downHold.elapsed >= stopHoldSeconds) {
        horizontalSpeed = 0;
        horizontalDirection = 0;
        reverseArmed = false;
        reverseRemaining = 0;
        downHold = null;
      }
    } else if (reverseArmed) {
      reverseRemaining = Math.max(0, reverseRemaining - seconds);
      if (!reverseRemaining) reverseArmed = false;
    }
    const oldSquash = squash;
    squash = Math.max(0, squash - seconds / squashRecoverySeconds);
    const activationBefore = `${buttonPressed}/${platformButtonPressed}/${extraButtons.join('/')}`;
    const oldCamera = cameraX;
    const oldPivotShift = pivotShift;
    const oldY = position.y;
    const oldPlatform = platformRise;
    const oldSecondPlatform = secondPlatformRise;
    const oldGroupRises = platformGroups.map(group => group.rise);
    const landedCount = landedPlatforms.size;
    if (settings.cameraMode === 'look-ahead' && facingDirection) {
      const desiredScreenX = facingDirection > 0 ? 0.1 : 0.9;
      const desiredCameraX = position.x - desiredScreenX;
      cameraX += (desiredCameraX - cameraX) * (1 - Math.exp(-settings.cameraEase * seconds));
    }
    const previousRise = platformRise;
    if (isGroupActive(platformGroups[0])) platformRise = Math.min(1, platformRise + seconds * settings.riseSpeed);
    if (isGroupActive(platformGroups[1])) secondPlatformRise = Math.min(1, secondPlatformRise + seconds * settings.riseSpeed);
    for (const group of platformGroups) {
      const active = group.trigger === 'ground' ? buttonPressed
        : group.trigger === 'first' ? platformButtonPressed : extraButtons[group.trigger];
      if (active) group.rise = Math.min(1, group.rise + seconds * settings.riseSpeed);
    }
    const { width, height } = canvas.getBoundingClientRect();
    const unit = Math.min(width * settings.unitWidth, height * settings.unitHeight);
    const unitWidth = unit / width;
    const playerWidth = settings.playerWidth * unitWidth;
    const buttonWidth = settings.buttonWidth * unitWidth;
    const obstacleTop = -unit * settings.buttonHeight / height;
    const groundButtonX = 0.25 + settings.groundButtonOffset;
    const platformLeft = 0.25 - (settings.firstWidth - settings.firstRight) * unitWidth;
    const platformRight = platformLeft + settings.firstWidth * unitWidth;
    const platformTop = -(settings.firstLift + settings.firstHeight) * unit * platformRise / height;
    const platformBottom = -settings.firstLift * unit * platformRise / height;
    const platformButtonLeft = 0.25 + (settings.firstRight - (settings.firstWidth + settings.buttonWidth) / 2) * unitWidth;
    const platformButtonTop = platformTop - unit * settings.buttonHeight / height;
    const previousPlatformTop = -(settings.firstLift + settings.firstHeight) * unit * previousRise / height;
    const secondLeft = 0.25 + secondLeftUnits() * unitWidth;
    const secondRight = secondLeft + settings.secondWidth * unitWidth;
    const secondTop = -(settings.clearance + settings.secondHeight) * unit * secondPlatformRise / height;
    const secondBottom = -settings.clearance * unit * secondPlatformRise / height;
    const playerHeight = settings.playerHeight * unit / height;
    const extraPlatforms = [];
    const extraButtonGeometry = [];
    if (secondPlatformRise > 0) {
      const left = secondLeft + (settings.secondWidth - settings.buttonWidth) * unitWidth / 2;
      extraButtonGeometry.push({ index: 0, left, right: left + buttonWidth,
        top: secondTop - unit * settings.buttonHeight / height, base: secondTop });
    }
    for (let i = 0; i < platformGroups.length; i++) {
      const group = platformGroups[i];
      if (group.rise <= 0) continue;
      for (let j = 0; j < group.platforms.length; j++) {
        const platform = group.platforms[j];
        const top = -(platform.elevation + platform.thickness) * unit * group.rise / height;
        const bottom = -platform.elevation * unit * group.rise / height;
        const oldTop = -(platform.elevation + platform.thickness) * unit * oldGroupRises[i] / height;
        const dimensions = platformDimensions(platform, group);
        const left = 0.25 + dimensions.offset * unitWidth;
        const right = left + dimensions.width * unitWidth;
        extraPlatforms.push({ left, right, top, bottom, oldTop, platform });
        if (group.button !== undefined && j === (group.buttonPlatform ?? group.platforms.length - 1)) {
          const buttonLeft = left + (dimensions.width * unitWidth - buttonWidth) / 2;
          extraButtonGeometry.push({ index: group.button, left: buttonLeft, right: buttonLeft + buttonWidth,
            top: top - unit * settings.buttonHeight / height, base: top });
        }
      }
    }
    // A rising platform lifts a player already standing on its upper surface.
    for (const platform of extraPlatforms) {
      if (position.x + playerWidth > platform.left && position.x < platform.right &&
          position.y <= platform.oldTop + 1e-9 && position.y > platform.top) {
        position.y = platform.top;
        verticalVelocity = Math.min(0, verticalVelocity);
      }
    }
    const overlappingPlatform = position.x + playerWidth > platformLeft && position.x < platformRight;
    if (platformRise > previousRise && overlappingPlatform && position.y <= previousPlatformTop + 1e-9 && position.y > platformTop) {
      position.y = platformTop;
      verticalVelocity = Math.min(0, verticalVelocity);
    }
    const oldX = position.x;
    if (horizontalDirection && !downHold) {
      horizontalSpeed = Math.max(settings.startingSpeed, horizontalSpeed) + settings.acceleration * seconds;
    }
    const intendedX = oldX + horizontalDirection * horizontalSpeed * seconds;
    let nextX = intendedX;
    let collided = false;
    if (solidObjectCollision) {
    if (!buttonPressed && position.y > obstacleTop + 1e-9) {
      if (oldX + playerWidth <= groundButtonX && nextX + playerWidth > groundButtonX) {
        nextX = groundButtonX - playerWidth;
        collided = true;
      }
      if (oldX >= groundButtonX + buttonWidth && nextX < groundButtonX + buttonWidth) {
        nextX = groundButtonX + buttonWidth;
        collided = true;
      }
    }
    if (platformRise > 0 && !platformButtonPressed && position.y > platformButtonTop + 1e-9 && position.y <= platformTop + 1e-9) {
      if (oldX + playerWidth <= platformButtonLeft && nextX + playerWidth > platformButtonLeft) {
        nextX = platformButtonLeft - playerWidth;
        collided = true;
      }
      if (oldX >= platformButtonLeft + buttonWidth && nextX < platformButtonLeft + buttonWidth) {
        nextX = platformButtonLeft + buttonWidth;
        collided = true;
      }
    }
    if (platformRise > 0 && position.y > platformTop + 1e-9 && position.y - playerHeight < platformBottom - 1e-9) {
      if (oldX + playerWidth <= platformLeft && nextX + playerWidth > platformLeft) {
        nextX = platformLeft - playerWidth;
        collided = true;
      }
      if (oldX >= platformRight && nextX < platformRight) {
        nextX = platformRight;
        collided = true;
      }
    }
    if (secondPlatformRise > 0 && position.y > secondTop + 1e-9 && position.y - playerHeight < secondBottom - 1e-9) {
      if (oldX + playerWidth <= secondLeft && nextX + playerWidth > secondLeft) {
        nextX = secondLeft - playerWidth;
        collided = true;
      }
      if (oldX >= secondRight && nextX < secondRight) {
        nextX = secondRight;
        collided = true;
      }
    }
    for (const button of extraButtonGeometry) {
      if (extraButtons[button.index] || position.y <= button.top + 1e-9 || position.y > button.base + 1e-9) continue;
      if (oldX + playerWidth <= button.left && nextX + playerWidth > button.left) {
        nextX = button.left - playerWidth;
        collided = true;
      }
      if (oldX >= button.right && nextX < button.right) {
        nextX = button.right;
        collided = true;
      }
    }
    for (const platform of extraPlatforms) {
      if (position.y <= platform.top + 1e-9 || position.y - playerHeight >= platform.bottom - 1e-9) continue;
      if (oldX + playerWidth <= platform.left && nextX + playerWidth > platform.left) {
        nextX = platform.left - playerWidth;
        collided = true;
      }
      if (oldX >= platform.right && nextX < platform.right) {
        nextX = platform.right;
        collided = true;
      }
    }
    }
    if (collided) {
      blockedDirection = horizontalDirection;
      wallJumpReady = false;
      wallAdjacent = true;
      horizontalSpeed = 0;
      horizontalDirection = 0;
      reverseArmed = false;
      reverseRemaining = 0;
      downHold = null;
      updateMovementButtons();
    }
    position.x = nextX;
    // Once the player reaches the forward half, keep pace while the
    // look-ahead offset eases toward the opposite edge.
    const screenX = oldX - cameraX;
    if ((horizontalDirection > 0 && screenX >= 0.5) || (horizontalDirection < 0 && screenX <= 0.5)) cameraKeepingPace = true;
    if (settings.cameraMode === 'look-ahead' && cameraKeepingPace) cameraX += nextX - oldX;
    const previousY = position.y;
    verticalVelocity += settings.gravity * seconds;
    position.y += verticalVelocity * seconds;
    const overObstacle = position.x + playerWidth > groundButtonX && position.x < groundButtonX + buttonWidth;
    grounded = false;
    if (!buttonPressed && overObstacle && previousY <= obstacleTop + 1e-9 && position.y >= obstacleTop && verticalVelocity >= 0) {
      buttonPressed = true;
    }
    const overPlatformButton = position.x + playerWidth > platformButtonLeft && position.x < platformButtonLeft + buttonWidth;
    if (platformRise > 0 && !platformButtonPressed && overPlatformButton && previousY <= platformButtonTop + 1e-9 && position.y >= platformButtonTop && verticalVelocity >= 0) {
      platformButtonPressed = true;
    }
    for (const button of extraButtonGeometry) {
      if (!extraButtons[button.index] && position.x + playerWidth > button.left && position.x < button.right &&
          previousY <= button.top + 1e-9 && position.y >= button.top && verticalVelocity >= 0) {
        extraButtons[button.index] = true;
      }
    }
    const landedExtra = extraPlatforms
      .filter(platform => position.x + playerWidth > platform.left && position.x < platform.right &&
        previousY <= platform.top + 1e-9 && position.y >= platform.top && verticalVelocity >= 0)
      .sort((a, b) => a.top - b.top)[0];
    // Solid undersides can be restored with the same experiment flag.
    if (solidObjectCollision) {
    for (const platform of extraPlatforms) {
      if (position.x + playerWidth > platform.left && position.x < platform.right && verticalVelocity < 0 &&
          previousY - playerHeight >= platform.bottom - 1e-9 && position.y - playerHeight < platform.bottom) {
        position.y = platform.bottom + playerHeight;
        verticalVelocity = 0;
      }
    }
    const overSecond = secondPlatformRise > 0 && position.x + playerWidth > secondLeft && position.x < secondRight;
    if (overSecond && verticalVelocity < 0 && previousY - playerHeight >= secondBottom - 1e-9 && position.y - playerHeight < secondBottom) {
      position.y = secondBottom + playerHeight;
      verticalVelocity = 0;
    }
    const overPlatform = platformRise > 0 && position.x + playerWidth > platformLeft && position.x < platformRight;
    if (overPlatform && verticalVelocity < 0 && previousY - playerHeight >= platformBottom - 1e-9 && position.y - playerHeight < platformBottom) {
      position.y = platformBottom + playerHeight;
      verticalVelocity = 0;
    }
    }
    const overSecond = secondPlatformRise > 0 && position.x + playerWidth > secondLeft && position.x < secondRight;
    const overPlatform = platformRise > 0 && position.x + playerWidth > platformLeft && position.x < platformRight;
    if (landedExtra) {
      landedPlatforms.add(landedExtra.platform);
      position.y = landedExtra.top;
      verticalVelocity = 0;
      grounded = true;
    } else if (overSecond && previousY <= secondTop + 1e-9 && position.y >= secondTop && verticalVelocity >= 0) {
      landedPlatforms.add('second');
      position.y = secondTop;
      verticalVelocity = 0;
      grounded = true;
    } else if (overPlatform && previousY <= platformTop + 1e-9 && position.y >= platformTop && verticalVelocity >= 0) {
      landedPlatforms.add('first');
      position.y = platformTop;
      verticalVelocity = 0;
      grounded = true;
    } else if (position.y >= 0) {
      position.y = 0;
      verticalVelocity = 0;
      grounded = true;
    }
    // Clear the remembered wall when the obstacle moves, disappears, or the
    // player falls past its side. A later press should then move normally.
    if (blockedDirection) {
      const nearSide = (left, right) => blockedDirection > 0
        ? Math.abs(position.x + playerWidth - left) < 1e-8
        : Math.abs(position.x - right) < 1e-8;
      const touches = (left, right, top, bottom, vertical) => nearSide(left, right) &&
        (!vertical || (position.y > top + 1e-9 && position.y - playerHeight < bottom - 1e-9));
      const touching = vertical => (!buttonPressed && touches(groundButtonX, groundButtonX + buttonWidth, obstacleTop, 0, vertical)) ||
        (platformRise > 0 && !platformButtonPressed && touches(platformButtonLeft, platformButtonLeft + buttonWidth, platformButtonTop, platformTop, vertical)) ||
        (platformRise > 0 && touches(platformLeft, platformRight, platformTop, platformBottom, vertical)) ||
        (secondPlatformRise > 0 && touches(secondLeft, secondRight, secondTop, secondBottom, vertical)) ||
        extraButtonGeometry.some(button => !extraButtons[button.index] && touches(button.left, button.right, button.top, button.base, vertical)) ||
        extraPlatforms.some(platform => touches(platform.left, platform.right, platform.top, platform.bottom, vertical));
      wallAdjacent = touching(true);
      if (!touching(grounded)) { blockedDirection = 0; wallJumpReady = false; wallAdjacent = false; }
    }
    if (grounded) wallJumpReady = false;
    updateMovementButtons();
    // The slider is the resting position. Speed nudges the live pivot toward
    // the direction of travel, easing through pivots and returning on a stop.
    const desiredPivot = settings.projectionMode === 'pivot'
      ? Math.max(-1, Math.min(2, settings.pivotX + horizontalDirection * horizontalSpeed * settings.pivotSpeedResponse))
      : settings.pivotX;
    const targetShift = desiredPivot - settings.pivotX;
    pivotShift += (targetShift - pivotShift) * (1 - Math.exp(-8 * seconds));
    if (Math.abs(targetShift - pivotShift) < 1e-5) pivotShift = targetShift;
    if (activationBefore !== `${buttonPressed}/${platformButtonPressed}/${extraButtons.join('/')}`) updateOpenLevelMap();
    if (landedPlatforms.size !== landedCount || squash !== oldSquash || position.x !== oldX || position.y !== oldY || platformRise !== oldPlatform || secondPlatformRise !== oldSecondPlatform || platformGroups.some((group, i) => group.rise !== oldGroupRises[i]) || Math.abs(cameraX - oldCamera) > 1e-7 || pivotShift !== oldPivotShift) render();
  }
  lastFrame = time;
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);


// Settings are validated before applying so unfinished input cannot break play.
const settingsSections = [
  ['Clouds', [
    ['Cloud density', 'cloudDensity', 'fraction', 0, 1, 0.05, 'Controls how many cloud clusters appear; zero hides clouds.'],
  ]],
  ['Player movement', [
    ['Starting speed', 'startingSpeed', 'widths/s', 0, 1, 0.01, 'Minimum horizontal speed on starting or after a collision.'],
    ['Acceleration', 'acceleration', 'widths/s²', 0, 2, 0.01, 'Increase in horizontal speed per second; there is no speed cap.'],
    ['Pivot retention', 'pivotRetention', 'fraction', 0, 1, 0.01, 'Fraction of speed retained when reversing direction.'],
    ['Gravity', 'gravity', 'heights/s²', 0.01, 10, 0.01, 'Downward acceleration relative to the canvas height.'],
    ['Tap jump height', 'tapJump', 'units', 0, 5, 0.01, 'Approximate jump height when up is released quickly.'],
    ['Held jump height', 'holdJump', 'units', 0, 5, 0.01, 'Approximate maximum jump height while up is held.'],
    ['Player width', 'playerWidth', 'units', 0.1, 3, 0.01, 'Player width in world units.'],
    ['Player height', 'playerHeight', 'units', 0.1, 4, 0.01, 'Player height in world units.'],
  ]],
  ['World and objects', [
    ['Unit width limit', 'unitWidth', 'screen widths', 0.005, 0.15, 0.001, 'The world unit cannot exceed this fraction of the canvas width.'],
    ['Unit height limit', 'unitHeight', 'screen heights', 0.005, 0.15, 0.001, 'The world unit cannot exceed this fraction of the canvas height; the smaller limit is used.'],
    ['Platform rise speed', 'riseSpeed', 'per second', 0.01, 10, 0.1, 'How quickly either platform completes its rise.'],
    ['Ruler spacing', 'rulerInterval', 'units', 0.25, 20, 0.25, 'Distance between adjacent ruler marks.'],
    ['Major ruler interval', 'rulerMajorEvery', 'marks', 1, 50, 1, 'Every this many marks is longer and thicker.'],
  ]],
  ['Camera and display', [
    ['Camera mode', 'cameraMode', 'select', ['centered', 'look-ahead'], 'Centered follows the player; look-ahead shifts the player away from the direction of travel.'],
    ['Look-ahead easing', 'cameraEase', 'per second', 0, 50, 0.5, 'How quickly the look-ahead camera approaches its target.'],
    ['Ground level', 'groundLevel', 'canvas height', 0.1, 0.98, 0.01, 'Unprojected ground position as a fraction of canvas height.'],
    ['Curve projection', 'projectionMode', 'select', ['normal', 'unfolded', 'pivot'], 'Perpendicular follows the ground normal; unfolded keeps slices upright; pivot points objects toward a shared adjustable point.'],
    ['Pivot horizontal position', 'pivotX', 'screen width', -1, 2, 0.05, 'Resting horizontal position of the pivot; it can extend beyond either screen edge. Used in pivot mode.'],
    ['Pivot speed response', 'pivotSpeedResponse', 'strength', 0, 3, 0.1, 'How strongly movement speed shifts the pivot toward the direction of travel; zero turns the effect off.'],
    ['Pivot vertical position', 'pivotY', 'screen heights', -2, 0, 0.05, 'Vertical position of the pivot relative to the top of the canvas. It stays above the visible ground. Used in pivot mode.'],
    ['Pivot reach', 'pivotReach', 'fraction', 0.5, 3, 0.05, 'Controls how far above the ground objects converge. Higher values make the perspective shallower. Used in pivot mode.'],
    ['Curve power', 'curvePower', 'power', 1, 12, 0.25, 'Higher values flatten the center of the curved ground.'],
    ['Curve width', 'curveWidth', 'fraction', 0.7, 1.5, 0.05, 'Wider values keep more of the center flat and move the steep sides outward.'],
    ['Curve depth', 'curveDepth', 'fraction', 0.1, 1.5, 0.05, 'Controls how high the sides rise relative to the ground.'] ,
    ['Perspective compression', 'compression', 'strength', 0, 50, 0.5, 'How much farther into the world the edges can show.'],
    ['Near field', 'nearField', 'screen fraction', 0, 0.8, 0.05, 'How much of the view around the player retains its natural scale before edge compression begins.'],
    ['Compression power', 'compressionPower', 'power', 1, 50, 0.5, 'Base strength of edge concentration; effective power also increases with curve power.'],
    ['Sky', 'skyColor', 'color', 'Background color.'],
    ['Ground', 'groundColor', 'color', 'Ground color.'],
    ['Objects', 'objectColor', 'color', 'Platform and button color.'],
    ['Player and ruler', 'playerColor', 'color', 'Color of the player and ruler marks.'],
  ]],
];
const debugToggle = document.querySelector('#debug-toggle');
const debugPanel = document.querySelector('#debug-panel');
const debugClose = document.querySelector('#debug-close');
const debugContent = document.querySelector('#debug-content');
const opacitySlider = document.querySelector('#debug-opacity');
const opacityValue = document.querySelector('#debug-opacity-value');
const presetButton = document.querySelector('#screenshot-preset');
const settingInputs = new Map();
const fineSettings = {
  startingSpeed: [0.01, 5], acceleration: [0.01, 10], pivotRetention: [0.01, 1],
  gravity: [0.01, 50], tapJump: [0.01, 20], holdJump: [0.01, 20],
  playerWidth: [0.01, 10], playerHeight: [0.01, 10],
  unitWidth: [0.001, 0.2], unitHeight: [0.001, 0.2],
};
opacitySlider.addEventListener('input', () => {
  debugPanel.style.setProperty('--panel-opacity', opacitySlider.value / 100);
  opacityValue.value = `${opacitySlider.value}%`;
});
let savedSettings = {};
try { savedSettings = JSON.parse(localStorage.getItem('latch-settings') || '{}') || {}; } catch { /* Storage can be unavailable. */ }
// Geometry is edited in the Level tab, but continues to live in settings for
// compatibility with existing browser and server saves.
const levelGeometryRanges = {
  buttonWidth: [0.1, 10], buttonHeight: [0.05, 5], firstRight: [-500, 500],
  groundButtonOffset: [-3, 3], firstWidth: [1, 60], firstHeight: [0.1, 20],
  firstLift: [0, 20], secondWidth: [1, 60], secondHeight: [0.1, 20], clearance: [0, 20],
};
for (const [key, [min, max]] of Object.entries(levelGeometryRanges)) {
  const value = savedSettings[key];
  if (typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max) settings[key] = value;
}
// Needed once to preserve the old relative layout during migration.
if (typeof savedSettings.platformGap === 'number' && Number.isFinite(savedSettings.platformGap) && savedSettings.platformGap >= 3 && savedSettings.platformGap <= 40) settings.platformGap = savedSettings.platformGap;
function saveSettings() {
  try { localStorage.setItem('latch-settings', JSON.stringify(settings)); } catch { /* The game still works without storage. */ }
}
for (const [title, rows] of settingsSections) {
  const section = document.createElement('section');
  section.className = 'debug-group';
  const heading = document.createElement('h2');
  heading.textContent = title;
  section.append(heading);
  for (const [label, key, kind, ...metadata] of rows) {
    const row = document.createElement('div');
    row.className = 'debug-row';
    const name = document.createElement('label');
    name.textContent = label;
    name.htmlFor = `setting-${key}`;
    let input;
    let explanation;
    if (kind === 'select') {
      input = document.createElement('select');
      for (const choice of metadata[0]) {
        const option = document.createElement('option');
        option.value = choice;
        option.textContent = ({ 'look-ahead': 'Look ahead', centered: 'Centered', normal: 'Perpendicular', unfolded: 'Unfolded', pivot: 'Pivot' })[choice] || choice;
        input.append(option);
      }
      explanation = metadata[1];
    } else {
      input = document.createElement('input');
      input.type = kind === 'color' ? 'color' : 'range';
      if (kind === 'color') {
        explanation = metadata[0];
      } else {
        const [min, max, step, text] = metadata;
        input.min = min;
        // Keep an older saved value usable even if it exceeds the new range.
        const oldMax = fineSettings[key]?.[1] ?? max;
        const savedMax = fineSettings[key] && Number.isFinite(savedSettings[key]) && savedSettings[key] <= oldMax
          ? Math.max(max, savedSettings[key]) : max;
        input.max = savedMax;
        input.step = step;
        input.setAttribute('aria-label', `${label} (${kind})`);
        explanation = `${text} Unit: ${kind}. Range: ${min}–${savedMax}.`;
      }
    }
    const saved = savedSettings[key];
    if (kind === 'select' && metadata[0].includes(saved)) settings[key] = saved;
    if (kind === 'color' && typeof saved === 'string' && /^#[0-9a-f]{6}$/i.test(saved)) settings[key] = saved;
    if (kind !== 'select' && kind !== 'color' && typeof saved === 'number' && Number.isFinite(saved) && saved >= Number(input.min) && saved <= Number(input.max)) settings[key] = saved;
    input.className = 'debug-input';
    input.id = `setting-${key}`;
    input.value = settings[key];
    settingInputs.set(key, input);
    let editor = input;
    let valueOutput = null;
    if (input.type === 'range') {
      editor = document.createElement('div');
      editor.className = 'debug-slider';
      valueOutput = document.createElement('output');
      valueOutput.htmlFor = input.id;
      valueOutput.textContent = input.value;
      input.valueOutput = valueOutput;
      editor.append(input, valueOutput);
    }
    function applyInput() {
      if (input.type === 'range') {
        if (input.value.trim() === '' || !Number.isFinite(input.valueAsNumber) || input.valueAsNumber < Number(input.min) || input.valueAsNumber > Number(input.max)) {
          input.setAttribute('aria-invalid', 'true');
          return;
        }
        settings[key] = input.valueAsNumber;
      } else {
        settings[key] = input.value;
      }
      input.removeAttribute('aria-invalid');
      if (valueOutput) valueOutput.textContent = input.value;
      saveSettings();
      render();
    }
    input.addEventListener('input', applyInput);
    const help = document.createElement('details');
    help.className = 'debug-help';
    const summary = document.createElement('summary');
    summary.textContent = '?';
    summary.setAttribute('aria-label', `About ${label}`);
    const description = document.createElement('p');
    description.textContent = explanation;
    help.append(summary, description);
    row.append(name, editor, help);
    if (fineSettings[key]) {
      const increment = fineSettings[key][0];
      const decimals = increment === 0.001 ? 3 : 2;
      const fine = document.createElement('div');
      fine.className = 'debug-fine';
      for (const [symbol, direction] of [['−', -1], ['+', 1]]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = symbol;
        button.setAttribute('aria-label', `${direction < 0 ? 'Decrease' : 'Increase'} ${label} by ${increment}`);
        button.addEventListener('click', () => {
          input.value = (Math.min(Number(input.max), Math.max(Number(input.min), settings[key] + direction * increment))).toFixed(decimals);
          applyInput();
        });
        fine.append(button);
      }
      row.append(fine);
    }
    section.append(row);
  }
  debugContent.append(section);
}
presetButton.addEventListener('click', () => {
  Object.assign(settings, screenshotPreset);
  for (const [key, input] of settingInputs) {
    input.value = settings[key];
    input.removeAttribute('aria-invalid');
    if (input.valueOutput) input.valueOutput.textContent = input.value;
  }
  opacitySlider.value = 20;
  opacityValue.value = '20%';
  debugPanel.style.setProperty('--panel-opacity', 0.2);
  saveSettings();
  render();
});
function setDebugOpen(open) {
  debugPanel.hidden = !open;
  debugToggle.hidden = open;
  debugToggle.setAttribute('aria-expanded', String(open));
}
debugToggle.addEventListener('click', () => setDebugOpen(debugPanel.hidden));
debugClose.addEventListener('click', () => { setDebugOpen(false); debugToggle.focus(); });
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !debugPanel.hidden) { setDebugOpen(false); debugToggle.focus(); }
});

// Freeze legacy relative positions only after restoring the user's settings.
// The old browser entry is left intact as a backup.
if (legacyGeometry) {
  independentSecondX = secondLeftUnits();
  for (const group of platformGroups) for (const platform of group.platforms) {
    const dimensions = platformDimensions(platform, group);
    platform.offset = dimensions.offset;
    platform.width = dimensions.width;
    delete platform.bridge;
  }
  legacyGeometry = false;
}
// Apply the requested Group 3 revision only to the exact layout David sent.
// Other browser layouts, including subsequent edits, remain untouched.
const sentGroupGeometry = [
  [[8, 17, 1, 0], [-26, 20, 2, 0], [-44, 8, 1, 0], [44, 16, 2, 0]],
  [[-21, 8, 2, 2], [-84, 19, 1, 3], [-103, 13, 2, 0], [60, 20, 1, 0]],
  [[17, 10, 1, 8], [44, 11, 2, 8], [34, 9, 1, 8], [47, 12, 2, 8]],
];
const sameGeometry = (group, expected) => group.platforms.length === expected.length &&
  group.platforms.every((p, i) => [p.offset, p.width, p.thickness, p.elevation].every((value, j) => value === expected[i][j]));
if (independentSecondX === 33 && settings.firstRight === -48 && settings.firstWidth === 12 &&
    settings.firstHeight === 2 && settings.firstLift === 0 && settings.secondWidth === 8 &&
    settings.secondHeight === 1 && settings.clearance === 3 && platformGroups[2].trigger === 0 &&
    (platformGroups[2].buttonPlatform ?? 3) === 3 &&
    sentGroupGeometry.every((geometry, i) => sameGeometry(platformGroups[i], geometry))) {
  platformGroups[2].platforms = [
    { offset: 55, width: 19, thickness: 1, elevation: 4 },
    { offset: 12, width: 18, thickness: 1, elevation: 6 },
    { offset: -8, width: 18, thickness: 2, elevation: 4 },
    { offset: -38, width: 28, thickness: 1, elevation: 4 },
    { offset: -98, width: 13, thickness: 1, elevation: 4 },
  ];
  platformGroups[2].buttonPlatform = 4;
}
// The two milestone buttons cannot depend on themselves or later buttons.
platformGroups[0].trigger = 'ground';
if (!['ground', 'first'].includes(platformGroups[1].trigger)) platformGroups[1].trigger = 'first';
saveLevel();
render();

// Level editing is separate from game state: progress is never saved as layout.
const settingsTab = document.querySelector('#tab-settings');
const levelTab = document.querySelector('#tab-level');
const settingsView = document.querySelector('#settings-view');
const levelView = document.querySelector('#level-view');
const levelMap = document.querySelector('#level-map');
const levelGroups = document.querySelector('#level-groups');
const recoverButton = document.querySelector('#level-recover');
const levelTransform = document.querySelector('#level-transform');
const levelSelected = document.querySelector('#level-selected');
let selectedLevelObject = null;
let levelDrag = null;
updateOpenLevelMap = () => { if (!debugPanel.hidden && !levelView.hidden) renderLevelMap(); };
const stageLabels = new Map([
  ['ground', 'Ground button'], ['first', 'Group 1 button'],
  [0, 'Group 2 button'], [1, 'Group 3 button'], [2, 'Group 4 button'],
]);
const stageColors = ['#ad405b', '#bc6681', landedPlatformColor, '#a65b42', '#6d778f'];
let groupSections = [];

function saveLevel() {
  const layout = platformGroups.map(group => ({ trigger: group.trigger, platforms: group.platforms,
    ...(group.button !== undefined ? { buttonPlatform: group.buttonPlatform ?? group.platforms.length - 1 } : {}) }));
  try { localStorage.setItem('latch-level-v2', JSON.stringify({ version: 2, secondX: secondLeftUnits(), groups: layout })); } catch { /* Still editable for this visit. */ }
}
function isGroupActive(group) {
  return group.trigger === 'ground' ? buttonPressed
    : group.trigger === 'first' ? platformButtonPressed : extraButtons[group.trigger];
}
function svgNode(name, attributes, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}
function renderLevelMap() {
  const shapes = [];
  const firstLeft = -(settings.firstWidth - settings.firstRight);
  const secondLeft = secondLeftUnits();
  shapes.push({ x: firstLeft, width: settings.firstWidth, elevation: settings.firstLift, thickness: settings.firstHeight,
    color: stageColors[0], label: 'Group 1 · platform 1', group: 0, kind: 'first', active: isGroupActive(platformGroups[0]), button: true });
  shapes.push({ x: secondLeft, width: settings.secondWidth, elevation: settings.clearance, thickness: settings.secondHeight,
    color: stageColors[1], label: 'Group 2 · platform 1', group: 1, kind: 'second', active: isGroupActive(platformGroups[1]), button: true });
  const bounds = canvas.getBoundingClientRect();
  const baseUnit = Math.min(bounds.width * settings.unitWidth, bounds.height * settings.unitHeight);
  shapes.push({ x: bounds.width * settings.groundButtonOffset / baseUnit, width: settings.buttonWidth, elevation: 0,
    thickness: settings.buttonHeight, color: '#874356', label: 'Ground button', kind: 'ground' });
  for (let i = 0; i < platformGroups.length; i++) {
    const group = platformGroups[i];
    group.platforms.forEach((platform, index) => {
      const dimensions = platformDimensions(platform, group);
      shapes.push({ x: dimensions.offset, width: dimensions.width, elevation: platform.elevation, thickness: platform.thickness,
        color: stageColors[i], group: i, platformIndex: index, active: isGroupActive(group),
        button: group.button !== undefined && index === (group.buttonPlatform ?? group.platforms.length - 1) });
    });
  }
  const minX = levelDrag?.bounds.minX ?? Math.min(-5, ...shapes.map(shape => shape.x)) - 3;
  const maxX = levelDrag?.bounds.maxX ?? Math.max(10, ...shapes.map(shape => shape.x + shape.width)) + 3;
  const maxY = levelDrag?.bounds.maxY ?? Math.max(10, ...shapes.map(shape => shape.elevation + shape.thickness)) + 2;
  const mapWidth = Math.max(700, Math.ceil((maxX - minX) * 8));
  const mapHeight = 210;
  const groundY = mapHeight - 26;
  const yScale = Math.min(12, (groundY - 20) / maxY);
  const xScale = mapWidth / (maxX - minX);
  levelMap.replaceChildren();
  levelMap.setAttribute('viewBox', `0 0 ${mapWidth} ${mapHeight}`);
  levelMap.setAttribute('width', mapWidth);
  levelMap.setAttribute('height', mapHeight);
  levelMap.dataset.startX = String((0 - minX) * xScale);
  levelMap.dataset.selectedX = '';
  levelMap.levelProjection = { minX, maxX, maxY, mapWidth, xScale, yScale };
  levelMap.append(svgNode('line', { x1: 0, y1: groundY, x2: mapWidth, y2: groundY, stroke: '#874356', 'stroke-width': 1 }));
  const firstTick = Math.ceil(minX / settings.rulerInterval);
  const lastTick = Math.floor(maxX / settings.rulerInterval);
  for (let tick = firstTick; tick <= lastTick; tick++) {
    const x = (tick * settings.rulerInterval - minX) * xScale;
    const major = tick % settings.rulerMajorEvery === 0;
    levelMap.append(svgNode('line', { x1: x, y1: groundY, x2: x, y2: groundY + (major ? 10 : 7),
      stroke: '#874356', 'stroke-width': major ? 2 : 1 }));
    if (major) levelMap.append(svgNode('text', { x, y: groundY + 23, 'text-anchor': 'middle' },
      String(Number((tick * settings.rulerInterval).toFixed(2)))));
  }
  for (const shape of shapes) {
    const x = (shape.x - minX) * xScale;
    const top = groundY - (shape.elevation + shape.thickness) * yScale;
    const selected = selectedLevelObject && (shape.kind
      ? selectedLevelObject.kind === shape.kind
      : selectedLevelObject.kind === 'group' && selectedLevelObject.group === platformGroups[shape.group] && selectedLevelObject.platform === platformGroups[shape.group].platforms[shape.platformIndex]);
    if (selected) levelMap.dataset.selectedX = String(x + shape.width * xScale / 2);
    const rect = svgNode('rect', { x, y: top, width: Math.max(2, shape.width * xScale),
      height: Math.max(3, shape.thickness * yScale), fill: shape.color,
      'fill-opacity': shape.group === undefined ? 0.16 : shape.active ? 0.65 : 0.25,
      stroke: selected ? '#221421' : shape.color, 'stroke-width': selected ? 3 : 1.5, class: 'level-shape' });
    const info = shape.label || `Group ${shape.group + 1}, after ${stageLabels.get(platformGroups[shape.group].trigger)}`;
    rect.append(svgNode('title', {}, info));
    if (shape.group !== undefined || shape.label) {
      const openGroup = () => {
        if (shape.kind) selectLevelObject({ kind: shape.kind });
        else {
          const group = platformGroups[shape.group];
          selectLevelObject({ kind: 'group', group, platform: group.platforms[shape.platformIndex] });
        }
      };
      rect.setAttribute('tabindex', '0');
      rect.setAttribute('role', 'button');
      rect.setAttribute('aria-label', info);
      rect.addEventListener('pointerdown', (event) => startLevelDrag(event, shape));
      rect.addEventListener('click', openGroup);
      rect.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openGroup(); } });
    }
    levelMap.append(rect);
    if (shape.group !== undefined) levelMap.append(svgNode('text', { x: x + 3, y: top - 3 }, `G${shape.group + 1}`));
    if (shape.button) levelMap.append(svgNode('rect', { x: x + shape.width * xScale / 2 - 3, y: top - 5,
      width: 6, height: 5, fill: '#874356', 'pointer-events': 'none' }));
  }
}
function startLevelDrag(event, shape) {
  if (event.button !== 0 && event.pointerType !== 'touch') return;
  event.preventDefault();
  const selection = shape.kind ? { kind: shape.kind } : {
    kind: 'group', group: platformGroups[shape.group], platform: platformGroups[shape.group].platforms[shape.platformIndex],
  };
  selectLevelObject(selection, false);
  const { width, height } = canvas.getBoundingClientRect();
  const unitWidth = Math.min(width * settings.unitWidth, height * settings.unitHeight) / width;
  let x, y;
  if (selection.kind === 'first') { x = settings.firstRight - settings.firstWidth; y = settings.firstLift; }
  else if (selection.kind === 'second') { x = secondLeftUnits(); y = settings.clearance; }
  else if (selection.kind === 'ground') { x = settings.groundButtonOffset / unitWidth; y = 0; }
  else { x = selection.platform.offset; y = selection.platform.elevation; }
  const bounds = { ...levelMap.levelProjection };
  const box = levelMap.getBoundingClientRect();
  const ratio = box.width / bounds.mapWidth || 1;
  levelDrag = { pointerId: event.pointerId, selection, bounds, startX: event.clientX, startY: event.clientY,
    baseX: x, baseY: y, xPixels: bounds.xScale * ratio, yPixels: bounds.yScale * ratio, lastDX: 0, lastDY: 0 };
  levelMap.setPointerCapture(event.pointerId);
}
levelMap.addEventListener('pointermove', (event) => {
  if (!levelDrag || event.pointerId !== levelDrag.pointerId) return;
  event.preventDefault();
  const dx = Math.round((event.clientX - levelDrag.startX) / levelDrag.xPixels);
  const dy = Math.round((levelDrag.startY - event.clientY) / levelDrag.yPixels);
  if (dx === levelDrag.lastDX && dy === levelDrag.lastDY) return;
  levelDrag.lastDX = dx; levelDrag.lastDY = dy;
  const selection = levelDrag.selection;
  const x = dx ? Math.round(levelDrag.baseX + dx) : levelDrag.baseX;
  const y = dy ? Math.round(levelDrag.baseY + dy) : levelDrag.baseY;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  if (selection.kind === 'first') {
    setLevelSetting('firstRight', clamp(x + settings.firstWidth, -500, 500));
    setLevelSetting('firstLift', clamp(y, 0, 20));
    saveSettings();
  } else if (selection.kind === 'second') {
    independentSecondX = clamp(x, -500, 500);
    setLevelSetting('clearance', clamp(y, 0, 20));
    saveSettings(); saveLevel();
  } else if (selection.kind === 'ground') {
    const { width, height } = canvas.getBoundingClientRect();
    const unitWidth = Math.min(width * settings.unitWidth, height * settings.unitHeight) / width;
    setLevelSetting('groundButtonOffset', clamp(x * unitWidth, -3, 3));
    saveSettings();
  } else {
    selection.platform.offset = clamp(x, -500, 500);
    selection.platform.elevation = clamp(y, 0, 8);
    saveLevel();
  }
  renderLevelMap(); render();
});
function finishLevelDrag(event) {
  if (!levelDrag || event.pointerId !== levelDrag.pointerId) return;
  levelDrag = null;
  renderLevelMap();
}
levelMap.addEventListener('pointerup', finishLevelDrag);
levelMap.addEventListener('pointercancel', finishLevelDrag);
function levelChanged() { saveLevel(); renderLevelMap(); render(); }
function updateLevelSelection() {
  const selected = selectedLevelObject;
  let label = 'Select a platform on the map.';
  if (selected?.kind === 'first') label = 'Group 1 · platform 1';
  if (selected?.kind === 'second') label = 'Group 2 · platform 1';
  if (selected?.kind === 'ground') label = 'Ground button · size applies to all buttons';
  if (selected?.kind === 'group') {
    const groupIndex = platformGroups.indexOf(selected.group);
    const index = selected.group.platforms.indexOf(selected.platform);
    label = `Group ${groupIndex + 1} · platform ${index + (groupIndex < 2 ? 2 : 1)}`;
  }
  levelSelected.textContent = label;
  for (const button of levelTransform.querySelectorAll('button[data-level-action]')) {
    button.disabled = !selected || (selected.kind === 'ground' && ['up', 'down'].includes(button.dataset.levelAction));
  }
}
function selectLevelObject(selection, recenter = true) {
  selectedLevelObject = selection;
  updateLevelSelection();
  renderLevelMap();
  const scroller = levelMap.parentElement;
  if (recenter && scroller && levelMap.dataset.selectedX) scroller.scrollLeft = Math.max(0, Number(levelMap.dataset.selectedX) - scroller.clientWidth / 2);
}
function renderLevelEditor() {
  levelGroups.replaceChildren();
  groupSections = [];
  const groundSelect = document.createElement('button');
  groundSelect.type = 'button'; groundSelect.className = 'level-select'; groundSelect.textContent = 'Select ground button';
  groundSelect.addEventListener('click', () => { selectLevelObject({ kind: 'ground' }); levelTransform.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
  levelGroups.append(groundSelect);
  platformGroups.forEach((group, groupIndex) => {
    const section = document.createElement('details');
    section.className = 'level-group';
    const heading = document.createElement('summary');
    heading.textContent = `Group ${groupIndex + 1} · ${group.platforms.length + (groupIndex < 2 ? 1 : 0)} platforms`;
    section.append(heading);
    groupSections.push(section);
    const stage = document.createElement('label');
    stage.className = 'level-stage';
    const stageText = document.createElement('span');
    stageText.textContent = 'Appears after';
    const select = document.createElement('select');
    select.setAttribute('aria-label', `Group ${groupIndex + 1} appears after`);
    for (const [trigger, label] of stageLabels) {
      if (groupIndex === 0 && trigger !== 'ground') continue;
      if (groupIndex === 1 && !['ground', 'first'].includes(trigger)) continue;
      if (typeof trigger === 'number' && group.button !== undefined && trigger >= group.button) continue;
      const option = document.createElement('option');
      option.value = String(trigger); option.textContent = label; select.append(option);
    }
    select.value = String(group.trigger);
    select.addEventListener('change', () => {
      group.trigger = /^\d+$/.test(select.value) ? Number(select.value) : select.value;
      group.rise = isGroupActive(group) ? 1 : 0;
      if (groupIndex === 0) platformRise = group.rise;
      if (groupIndex === 1) secondPlatformRise = group.rise;
      levelChanged();
    });
    stage.append(stageText, select); section.append(stage);
    if (groupIndex < 2) {
      const item = document.createElement('div'); item.className = 'level-item';
      const choose = document.createElement('button');
      choose.type = 'button'; choose.className = 'level-select'; choose.textContent = 'Platform 1 · button';
      const kind = groupIndex === 0 ? 'first' : 'second';
      choose.setAttribute('aria-label', `Select group ${groupIndex + 1}, platform 1`);
      choose.addEventListener('click', () => { selectLevelObject({ kind }); levelTransform.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
      item.append(choose); section.append(item);
    }
    group.platforms.forEach((platform, platformIndex) => {
      const item = document.createElement('div');
      item.className = 'level-item';
      const title = document.createElement('div');
      title.className = 'level-item-title';
      const choose = document.createElement('button');
      choose.type = 'button'; choose.className = 'level-select';
      choose.textContent = `Platform ${platformIndex + (groupIndex < 2 ? 2 : 1)}`;
      choose.setAttribute('aria-label', `Select group ${groupIndex + 1}, platform ${platformIndex + (groupIndex < 2 ? 2 : 1)}`);
      choose.addEventListener('click', () => {
        selectLevelObject({ kind: 'group', group, platform });
        levelTransform.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
      title.append(choose);
      if (group.button !== undefined) {
        const buttonLabel = document.createElement('label');
        const radio = document.createElement('input');
        radio.type = 'radio'; radio.name = `group-button-${groupIndex}`;
        radio.checked = platformIndex === (group.buttonPlatform ?? group.platforms.length - 1);
        radio.setAttribute('aria-label', `Place group ${groupIndex + 1} button on platform ${platformIndex + 1}`);
        radio.addEventListener('change', () => { if (radio.checked) { group.buttonPlatform = platformIndex; levelChanged(); } });
        buttonLabel.append(radio, document.createTextNode(' Button')); title.append(buttonLabel);
      }
      item.append(title);
      if (group.platforms.length > 1 || groupIndex < 2) {
        const remove = document.createElement('button');
        remove.type = 'button'; remove.className = 'level-small-button'; remove.textContent = 'Remove';
        remove.addEventListener('click', () => {
          const currentButton = group.buttonPlatform ?? group.platforms.length - 1;
          group.platforms.splice(platformIndex, 1);
          if (selectedLevelObject?.kind === 'group' && selectedLevelObject.platform === platform) selectedLevelObject = null;
          if (group.button !== undefined) group.buttonPlatform = Math.min(currentButton > platformIndex ? currentButton - 1 : currentButton, group.platforms.length - 1);
          updateLevelSelection(); levelChanged(); renderLevelEditor(); groupSections[groupIndex].open = true;
        });
        item.append(remove);
      }
      section.append(item);
    });
    if (group.platforms.length < 12) {
      const add = document.createElement('button');
      add.type = 'button'; add.className = 'level-small-button'; add.textContent = '+ Platform';
      add.addEventListener('click', () => {
        if (group.button !== undefined && group.buttonPlatform === undefined) group.buttonPlatform = group.platforms.length - 1;
        const previous = group.platforms[group.platforms.length - 1];
        group.platforms.push({ offset: previous ? Math.min(500, previous.offset + previous.width + 1) : 0, width: 8, thickness: 1, elevation: 0 });
        levelChanged(); renderLevelEditor(); groupSections[groupIndex].open = true;
      });
      section.append(add);
    }
    levelGroups.append(section);
  });
  updateLevelSelection();
  renderLevelMap();
}
// Each press moves or resizes the selected object to the next whole unit.
function nextUnit(value, direction) {
  return direction > 0 ? Math.floor(value + 1e-8) + 1 : Math.ceil(value - 1e-8) - 1;
}
function setLevelSetting(key, value) {
  settings[key] = value;
  const mirror = settingInputs.get(key);
  if (mirror) {
    mirror.value = value;
    if (mirror.valueOutput) mirror.valueOutput.textContent = mirror.value;
  }
}
function adjustLevelObject(action) {
  const selected = selectedLevelObject;
  if (!selected) return;
  const bounds = canvas.getBoundingClientRect();
  const unitWidth = Math.min(bounds.width * settings.unitWidth, bounds.height * settings.unitHeight) / bounds.width;
  const direction = ['right', 'up', 'width-up', 'height-up'].includes(action) ? 1 : -1;
  const limit = (value, min, max) => Math.max(min, Math.min(max, value));
  if (selected.kind === 'group') {
    const { group, platform } = selected;
    let dimensions = platformDimensions(platform, group);
    // Once moved or resized by hand, the automatic bridge becomes a normal
    // editable platform; Return to ground remains available for recovery.
    if (platform.bridge && ['left', 'right', 'width-down', 'width-up'].includes(action)) {
      const shift = platformDimensions({ offset: 0, width: 1 }, group).offset;
      platform.offset = dimensions.offset - shift;
      platform.width = dimensions.width;
      delete platform.bridge;
      dimensions = platformDimensions(platform, group);
    }
    if (action === 'left' || action === 'right') {
      const shift = platformDimensions({ offset: 0, width: 1 }, group).offset;
      platform.offset = limit(nextUnit(dimensions.offset, direction) - shift, -500, 500);
    } else if (action === 'up' || action === 'down') {
      platform.elevation = limit(nextUnit(platform.elevation, direction), 0, 8);
    } else if (action === 'width-down' || action === 'width-up') {
      platform.width = limit(nextUnit(dimensions.width, direction), 1, 60);
    } else if (action === 'height-down' || action === 'height-up') {
      platform.thickness = limit(nextUnit(platform.thickness, direction), 1, 8);
    }
    saveLevel();
  } else if (selected.kind === 'first') {
    if (action === 'left' || action === 'right') setLevelSetting('firstRight', limit(nextUnit(settings.firstRight, direction), -500, 500));
    if (action === 'up' || action === 'down') setLevelSetting('firstLift', limit(nextUnit(settings.firstLift, direction), 0, 20));
    if (action === 'width-down' || action === 'width-up') setLevelSetting('firstWidth', limit(nextUnit(settings.firstWidth, direction), 1, 60));
    if (action === 'height-down' || action === 'height-up') setLevelSetting('firstHeight', limit(nextUnit(settings.firstHeight, direction), 1, 20));
    saveSettings();
  } else if (selected.kind === 'second') {
    if (action === 'left' || action === 'right') independentSecondX = limit(nextUnit(secondLeftUnits(), direction), -500, 500);
    if (action === 'up' || action === 'down') setLevelSetting('clearance', limit(nextUnit(settings.clearance, direction), 0, 20));
    if (action === 'width-down' || action === 'width-up') setLevelSetting('secondWidth', limit(nextUnit(settings.secondWidth, direction), 1, 60));
    if (action === 'height-down' || action === 'height-up') setLevelSetting('secondHeight', limit(nextUnit(settings.secondHeight, direction), 1, 20));
    saveSettings();
    saveLevel();
  } else if (selected.kind === 'ground') {
    if (action === 'left' || action === 'right') {
      const x = settings.groundButtonOffset / unitWidth;
      setLevelSetting('groundButtonOffset', limit(nextUnit(x, direction) * unitWidth, -3, 3));
    }
    if (action === 'width-down' || action === 'width-up') setLevelSetting('buttonWidth', limit(nextUnit(settings.buttonWidth, direction), 1, 10));
    if (action === 'height-down' || action === 'height-up') setLevelSetting('buttonHeight', limit(nextUnit(settings.buttonHeight, direction), 1, 5));
    saveSettings();
  }
  updateLevelSelection();
  renderLevelMap();
  render();
}
levelTransform.addEventListener('pointerdown', (event) => {
  const button = event.target.closest('button[data-level-action]');
  if (!button || button.disabled) return;
  event.preventDefault();
  adjustLevelObject(button.dataset.levelAction);
});
levelTransform.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-level-action]');
  if (event.detail === 0 && button && !button.disabled) adjustLevelObject(button.dataset.levelAction);
});
function setPanelTab(level) {
  settingsView.hidden = level;
  levelView.hidden = !level;
  settingsTab.setAttribute('aria-selected', String(!level));
  levelTab.setAttribute('aria-selected', String(level));
  if (level) {
    renderLevelEditor();
    const scroller = levelMap.parentElement;
    if (scroller) scroller.scrollLeft = Math.max(0, Number(levelMap.dataset.startX) - scroller.clientWidth / 2);
  }
}
settingsTab.addEventListener('click', () => setPanelTab(false));
levelTab.addEventListener('click', () => setPanelTab(true));
recoverButton.addEventListener('click', () => {
  const { width, height } = canvas.getBoundingClientRect();
  const unit = Math.min(width * settings.unitWidth, height * settings.unitHeight);
  // Find the nearest ground position with enough room for the player instead
  // of sending them to the far end of a long custom level.
  const margin = 0.1;
  const blocked = [];
  function block(left, right) { blocked.push([left - settings.playerWidth - margin, right + margin]); }
  if (platformRise > 0 && settings.firstLift * platformRise < settings.playerHeight) block(settings.firstRight - settings.firstWidth, settings.firstRight);
  if (!buttonPressed) {
    const buttonX = settings.groundButtonOffset * width / unit;
    block(buttonX, buttonX + settings.buttonWidth);
  }
  if (secondPlatformRise > 0 && settings.clearance * secondPlatformRise < settings.playerHeight) {
    block(secondLeftUnits(), secondLeftUnits() + settings.secondWidth);
  }
  for (const group of platformGroups) {
    if (group.rise <= 0) continue;
    for (const platform of group.platforms) {
      if (platform.elevation * group.rise >= settings.playerHeight) continue;
      const dimensions = platformDimensions(platform, group);
      block(dimensions.offset, dimensions.offset + dimensions.width);
    }
  }
  blocked.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const interval of blocked) {
    const last = merged[merged.length - 1];
    if (last && interval[0] <= last[1]) last[1] = Math.max(last[1], interval[1]);
    else merged.push([...interval]);
  }
  let x = (position.x - 0.25) * width / unit;
  for (const [left, right] of merged) {
    if (x > left && x < right) { x = x - left < right - x ? left : right; break; }
  }
  position.x = 0.25 + x * unit / width;
  position.y = 0; horizontalSpeed = 0; horizontalDirection = 0; verticalVelocity = 0; grounded = true;
  reverseArmed = false;
  reverseRemaining = 0;
  downHold = null;
  blockedDirection = 0;
  wallJumpReady = false;
  wallAdjacent = false;
  updateMovementButtons();
  render();
});

// Sending is explicit; browser persistence remains independent of the server.
const saveConfigButton = document.querySelector('#save-config');
const saveConfigStatus = document.querySelector('#save-config-status');
saveConfigButton.addEventListener('click', async () => {
  saveConfigButton.disabled = true;
  saveConfigStatus.textContent = 'Saving…';
  try {
    saveSettings();
    saveLevel();
    const browserStorage = {};
    for (const key of ['latch-settings', 'latch-level', 'latch-level-v2']) {
      try { browserStorage[key] = localStorage.getItem(key); } catch { browserStorage[key] = null; }
    }
    const level = {
      version: 2,
      secondX: secondLeftUnits(),
      groups: platformGroups.map(group => ({ trigger: group.trigger, platforms: group.platforms,
        ...(group.button !== undefined ? { buttonPlatform: group.buttonPlatform ?? group.platforms.length - 1 } : {}) })),
    };
    const response = await fetch('/save-config', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'latch-config', version: 1, capturedAt: new Date().toISOString(),
        settings, level, panelOpacity: Number(opacitySlider.value), browserStorage }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Save failed');
    saveConfigStatus.textContent = `Saved ${result.filename} `;
    const link = document.createElement('a'); link.href = result.url; link.target = '_blank'; link.rel = 'noopener'; link.textContent = 'View JSON';
    saveConfigStatus.append(link);
  } catch (error) {
    saveConfigStatus.textContent = `Could not save: ${error.message}`;
  } finally {
    saveConfigButton.disabled = false;
  }
});
