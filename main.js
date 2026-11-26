const canvas = document.querySelector('#palette');
const display = canvas.getContext('2d');
const scene = document.createElement('canvas');
const context = scene.getContext('2d');
const nearScene = document.createElement('canvas');
const nearContext = nearScene.getContext('2d');
const position = { x: 0.25, y: 0 };
// Editable settings are shared by rendering, physics, and the settings panel.
const settings = {
  startingSpeed: 0.1, acceleration: 0.2, pivotRetention: 0.9,
  gravity: 6.41, tapJump: 1.5, holdJump: 3.7,
  playerWidth: 1, playerHeight: 2, unitWidth: 0.055, unitHeight: 0.035,
  buttonWidth: 1, buttonHeight: 0.25, firstWidth: 16, firstHeight: 2,
  secondWidth: 8, secondHeight: 2, platformGap: 5, clearance: 2,
  riseSpeed: 2, rulerInterval: 1, rulerMajorEvery: 5,
  cameraMode: 'centered', cameraEase: 12, groundLevel: 0.94,
  projectionMode: 'pivot', pivotX: 0.45, pivotY: -1.45, pivotReach: 1.6, curvePower: 8.5, curveWidth: 1.05, curveDepth: 1, compression: 10, compressionPower: 10, nearField: 0,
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
let verticalVelocity = 0;
let grounded = true;
let buttonPressed = false;
let platformButtonPressed = false;
let platformRise = 0;
let secondPlatformRise = 0;
let jumpOrigin = 0;
function jumpUnit() {
  const { width, height } = canvas.getBoundingClientRect();
  return Math.min(width * settings.unitWidth, height * settings.unitHeight) / height;
}
let lastFrame;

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
  const worldLeft = cameraX * width;
  const tickUnit = unit * settings.rulerInterval;
  const firstTick = Math.floor((worldLeft - width * radius) / tickUnit);
  const lastTick = Math.ceil((worldLeft + width * (radius + 1)) / tickUnit);
  context.fillStyle = settings.playerColor;
  for (let tick = firstTick; tick <= lastTick; tick++) {
    const x = Math.round(tick * tickUnit - worldLeft);
    const major = tick % settings.rulerMajorEvery === 0;
    context.fillRect(x, ground, major ? 2 : 1, unit * (major ? 1.5 : 1));
  }
  if (platformRise > 0) {
    const left = width * (0.25 - cameraX) - unit * (settings.firstWidth - 2.5);
    const top = ground - unit * settings.firstHeight * platformRise;
    const platformWidth = unit * settings.firstWidth;
    const platformHeight = unit * settings.firstHeight * platformRise;
    context.save();
    context.beginPath();
    context.rect(left, top, platformWidth, platformHeight);
    context.clip();
    context.strokeStyle = settings.objectColor;
    context.lineWidth = 1;
    const spacing = Math.max(6, unit * 0.5);
    for (let offset = -platformHeight; offset < platformWidth + platformHeight; offset += spacing) {
      context.beginPath();
      context.moveTo(left + offset, top);
      context.lineTo(left + offset + platformHeight, ground);
      context.moveTo(left + offset, ground);
      context.lineTo(left + offset + platformHeight, top);
      context.stroke();
    }
    context.lineWidth = unit * 0.5;
    context.strokeRect(left, top, platformWidth, platformHeight);
    context.restore();
    const buttonHeight = platformButtonPressed ? Math.max(1, unit * 0.04) : unit * settings.buttonHeight;
    context.fillStyle = settings.objectColor;
    context.fillRect(width * (0.25 - cameraX) + unit * (2.5 - (settings.firstWidth + settings.buttonWidth) / 2), top - buttonHeight, unit * settings.buttonWidth, buttonHeight);
  }
  if (secondPlatformRise > 0) {
    const left = width * (0.25 - cameraX) - unit * (settings.firstWidth - 2.5 + settings.platformGap + settings.secondWidth);
    const top = ground - unit * (settings.clearance + settings.secondHeight) * secondPlatformRise;
    const bottom = ground - unit * settings.clearance * secondPlatformRise;
    const platformWidth = unit * settings.secondWidth;
    const platformHeight = bottom - top;
    context.save();
    context.beginPath();
    context.rect(left, top, platformWidth, platformHeight);
    context.clip();
    context.strokeStyle = settings.objectColor;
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
  }
  const x = (position.x - cameraX) * width;
  const bottom = Math.max(settings.playerHeight * unit, Math.min(ground, ground + position.y * height));
  context.fillStyle = settings.playerColor;
  context.fillRect(x, bottom - settings.playerHeight * unit, settings.playerWidth * unit, settings.playerHeight * unit);
  context.fillStyle = settings.objectColor;
  const buttonHeight = buttonPressed ? Math.max(1, unit * 0.04) : unit * settings.buttonHeight;
  context.fillRect(width * (0.75 - cameraX), ground - buttonHeight, unit * settings.buttonWidth, buttonHeight);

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
  const curveRadiusX = width / 2 * settings.curveWidth;
  const curveHeight = ground * settings.curveDepth;
  const surfaceY = (screenX) => ground - curveHeight * Math.abs((screenX - focalX) / curveRadiusX) ** settings.curvePower;
  // Adjacent normals intersect at the local radius of curvature. Limit the
  // visible height before that point so tall objects cannot fold over.
  const maxWorldHeight = unit * (Math.max(settings.firstHeight, settings.clearance + settings.secondHeight) + settings.playerHeight + Math.max(settings.tapJump, settings.holdJump));
  // Keep the pivot above the entire visible ground and farther away than the
  // tallest object so rays cannot cross before they reach their common point.
  const pivotX = width * settings.pivotX;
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

function move(event) {
  const direction = event.target.closest('button')?.dataset.move;
  if (!direction) return;
  if (direction === 'left' || direction === 'right') {
    const nextDirection = direction === 'left' ? -1 : 1;
    if (nextDirection !== facingDirection) cameraKeepingPace = false;
    if (horizontalDirection && nextDirection !== horizontalDirection) horizontalSpeed *= settings.pivotRetention;
    horizontalDirection = nextDirection;
    facingDirection = nextDirection;
  }
  if (direction === 'up' && grounded) {
    jumpOrigin = position.y;
    grounded = false;
    verticalVelocity = -Math.sqrt(2 * settings.gravity * jumpUnit() * settings.holdJump);
    if (event.type === 'pointerdown') event.target.closest('button').setPointerCapture(event.pointerId);
  }
  if (direction === 'down' && position.y < 0) verticalVelocity = Math.max(verticalVelocity, Math.sqrt(2 * settings.gravity * jumpUnit() * settings.holdJump));
  render();
}
const controls = document.querySelector('.controls');
controls.addEventListener('pointerdown', move);
function releaseJump(event) {
  if (event.target.closest('button')?.dataset.move !== 'up' || verticalVelocity >= 0) return;
  // Limit the remaining rise to the short-jump height when released early.
  const remainingRise = Math.max(0, jumpUnit() * settings.tapJump + position.y - jumpOrigin);
  verticalVelocity = -Math.min(-verticalVelocity, Math.sqrt(2 * settings.gravity * remainingRise));
}
controls.addEventListener('pointerup', releaseJump);
controls.addEventListener('pointercancel', releaseJump);
controls.addEventListener('click', (event) => { if (event.detail === 0) move(event); });
window.addEventListener('resize', render);
render();

function animate(time) {
  if (lastFrame !== undefined) {
    const seconds = Math.min((time - lastFrame) / 1000, 0.05);
    const oldCamera = cameraX;
    const oldY = position.y;
    const oldPlatform = platformRise;
    const oldSecondPlatform = secondPlatformRise;
    if (settings.cameraMode === 'look-ahead' && facingDirection) {
      const desiredScreenX = facingDirection > 0 ? 0.1 : 0.9;
      const desiredCameraX = position.x - desiredScreenX;
      cameraX += (desiredCameraX - cameraX) * (1 - Math.exp(-settings.cameraEase * seconds));
    }
    const previousRise = platformRise;
    if (buttonPressed) platformRise = Math.min(1, platformRise + seconds * settings.riseSpeed);
    if (platformButtonPressed) secondPlatformRise = Math.min(1, secondPlatformRise + seconds * settings.riseSpeed);
    const { width, height } = canvas.getBoundingClientRect();
    const unit = Math.min(width * settings.unitWidth, height * settings.unitHeight);
    const unitWidth = unit / width;
    const playerWidth = settings.playerWidth * unitWidth;
    const buttonWidth = settings.buttonWidth * unitWidth;
    const obstacleTop = -unit * settings.buttonHeight / height;
    const platformLeft = 0.25 - (settings.firstWidth - 2.5) * unitWidth;
    const platformRight = platformLeft + settings.firstWidth * unitWidth;
    const platformTop = -settings.firstHeight * unit * platformRise / height;
    const platformButtonLeft = 0.25 + (2.5 - (settings.firstWidth + settings.buttonWidth) / 2) * unitWidth;
    const platformButtonTop = platformTop - unit * settings.buttonHeight / height;
    const previousPlatformTop = -settings.firstHeight * unit * previousRise / height;
    const secondLeft = 0.25 - (settings.firstWidth - 2.5 + settings.platformGap + settings.secondWidth) * unitWidth;
    const secondRight = secondLeft + settings.secondWidth * unitWidth;
    const secondTop = -(settings.clearance + settings.secondHeight) * unit * secondPlatformRise / height;
    const secondBottom = -settings.clearance * unit * secondPlatformRise / height;
    const playerHeight = settings.playerHeight * unit / height;
    const overlappingPlatform = position.x + playerWidth > platformLeft && position.x < platformRight;
    if (platformRise > previousRise && overlappingPlatform && position.y <= previousPlatformTop + 1e-9 && position.y > platformTop) {
      position.y = platformTop;
      verticalVelocity = Math.min(0, verticalVelocity);
    }
    const oldX = position.x;
    if (horizontalDirection) {
      horizontalSpeed = Math.max(settings.startingSpeed, horizontalSpeed) + settings.acceleration * seconds;
    }
    const intendedX = oldX + horizontalDirection * horizontalSpeed * seconds;
    let nextX = intendedX;
    let collided = false;
    if (!buttonPressed && position.y > obstacleTop + 1e-9) {
      if (oldX + playerWidth <= 0.75 && nextX + playerWidth > 0.75) {
        nextX = 0.75 - playerWidth;
        collided = true;
      }
      if (oldX >= 0.75 + buttonWidth && nextX < 0.75 + buttonWidth) {
        nextX = 0.75 + buttonWidth;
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
    if (platformRise > 0 && position.y > platformTop + 1e-9) {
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
    if (collided) {
      horizontalSpeed = 0;
      horizontalDirection = 0;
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
    const overObstacle = position.x + playerWidth > 0.75 && position.x < 0.75 + buttonWidth;
    grounded = false;
    if (!buttonPressed && overObstacle && previousY <= obstacleTop + 1e-9 && position.y >= obstacleTop && verticalVelocity >= 0) {
      buttonPressed = true;
    }
    const overPlatformButton = position.x + playerWidth > platformButtonLeft && position.x < platformButtonLeft + buttonWidth;
    if (platformRise > 0 && !platformButtonPressed && overPlatformButton && previousY <= platformButtonTop + 1e-9 && position.y >= platformButtonTop && verticalVelocity >= 0) {
      platformButtonPressed = true;
    }
    const overSecond = secondPlatformRise > 0 && position.x + playerWidth > secondLeft && position.x < secondRight;
    if (overSecond && verticalVelocity < 0 && previousY - playerHeight >= secondBottom - 1e-9 && position.y - playerHeight < secondBottom) {
      position.y = secondBottom + playerHeight;
      verticalVelocity = 0;
    }
    const overPlatform = platformRise > 0 && position.x + playerWidth > platformLeft && position.x < platformRight;
    if (overSecond && previousY <= secondTop + 1e-9 && position.y >= secondTop && verticalVelocity >= 0) {
      position.y = secondTop;
      verticalVelocity = 0;
      grounded = true;
    } else if (overPlatform && previousY <= platformTop + 1e-9 && position.y >= platformTop && verticalVelocity >= 0) {
      position.y = platformTop;
      verticalVelocity = 0;
      grounded = true;
    } else if (position.y >= 0) {
      position.y = 0;
      verticalVelocity = 0;
      grounded = true;
    }
    if (position.x !== oldX || position.y !== oldY || platformRise !== oldPlatform || secondPlatformRise !== oldSecondPlatform || Math.abs(cameraX - oldCamera) > 1e-7) render();
  }
  lastFrame = time;
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);


// Settings are validated before applying so unfinished input cannot break play.
const settingsSections = [
  ['Player movement', [
    ['Starting speed', 'startingSpeed', 'widths/s', 0, 5, 0.01, 'Minimum horizontal speed on starting or after a collision.'],
    ['Acceleration', 'acceleration', 'widths/s²', 0, 10, 0.01, 'Increase in horizontal speed per second; there is no speed cap.'],
    ['Pivot retention', 'pivotRetention', 'fraction', 0, 1, 0.05, 'Fraction of speed retained when reversing direction.'],
    ['Gravity', 'gravity', 'heights/s²', 0.01, 50, 0.1, 'Downward acceleration relative to the canvas height.'],
    ['Tap jump height', 'tapJump', 'units', 0, 20, 0.1, 'Approximate jump height when up is released quickly.'],
    ['Held jump height', 'holdJump', 'units', 0, 20, 0.1, 'Approximate maximum jump height while up is held.'],
    ['Player width', 'playerWidth', 'units', 0.1, 10, 0.1, 'Player width in world units.'],
    ['Player height', 'playerHeight', 'units', 0.1, 10, 0.1, 'Player height in world units.'],
  ]],
  ['World and objects', [
    ['Unit width limit', 'unitWidth', 'screen widths', 0.005, 0.2, 0.005, 'The world unit cannot exceed this fraction of the canvas width.'],
    ['Unit height limit', 'unitHeight', 'screen heights', 0.005, 0.2, 0.005, 'The world unit cannot exceed this fraction of the canvas height; the smaller limit is used.'],
    ['Button width', 'buttonWidth', 'units', 0.1, 10, 0.1, 'Width of both raised buttons.'],
    ['Button height', 'buttonHeight', 'units', 0.05, 5, 0.05, 'Height of both raised buttons.'],
    ['First platform width', 'firstWidth', 'units', 1, 60, 1, 'Width of the first platform; its right edge stays fixed.'],
    ['First platform height', 'firstHeight', 'units', 0.1, 20, 0.1, 'Height of the first platform when fully raised.'],
    ['Second platform width', 'secondWidth', 'units', 1, 60, 1, 'Width of the second platform.'],
    ['Second platform height', 'secondHeight', 'units', 0.1, 20, 0.1, 'Height of the floating platform.'],
    ['Platform gap', 'platformGap', 'units', 0, 40, 0.5, 'Horizontal space between the platforms.'],
    ['Under-platform clearance', 'clearance', 'units', 0, 20, 0.1, 'Ground clearance under the raised second platform.'],
    ['Platform rise speed', 'riseSpeed', 'per second', 0.01, 10, 0.1, 'How quickly either platform completes its rise.'],
    ['Ruler spacing', 'rulerInterval', 'units', 0.25, 20, 0.25, 'Distance between adjacent ruler marks.'],
    ['Major ruler interval', 'rulerMajorEvery', 'marks', 1, 50, 1, 'Every this many marks is longer and thicker.'],
  ]],
  ['Camera and display', [
    ['Camera mode', 'cameraMode', 'select', ['centered', 'look-ahead'], 'Centered follows the player; look-ahead shifts the player away from the direction of travel.'],
    ['Look-ahead easing', 'cameraEase', 'per second', 0, 50, 0.5, 'How quickly the look-ahead camera approaches its target.'],
    ['Ground level', 'groundLevel', 'canvas height', 0.1, 0.98, 0.01, 'Unprojected ground position as a fraction of canvas height.'],
    ['Curve projection', 'projectionMode', 'select', ['normal', 'unfolded', 'pivot'], 'Perpendicular follows the ground normal; unfolded keeps slices upright; pivot points objects toward a shared adjustable point.'],
    ['Pivot horizontal position', 'pivotX', 'screen width', 0, 1, 0.05, 'Horizontal position of the common pivot, as a fraction of the screen width. Used in pivot mode.'],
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
opacitySlider.addEventListener('input', () => {
  debugPanel.style.setProperty('--panel-opacity', opacitySlider.value / 100);
  opacityValue.value = `${opacitySlider.value}%`;
});
let savedSettings = {};
try { savedSettings = JSON.parse(localStorage.getItem('latch-settings') || '{}') || {}; } catch { /* Storage can be unavailable. */ }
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
        input.max = max;
        input.step = step;
        input.setAttribute('aria-label', `${label} (${kind})`);
        explanation = `${text} Unit: ${kind}. Range: ${min}–${max}.`;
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
    input.addEventListener('input', () => {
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
    });
    const help = document.createElement('details');
    help.className = 'debug-help';
    const summary = document.createElement('summary');
    summary.textContent = '?';
    summary.setAttribute('aria-label', `About ${label}`);
    const description = document.createElement('p');
    description.textContent = explanation;
    help.append(summary, description);
    row.append(name, editor, help);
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
  debugToggle.setAttribute('aria-expanded', String(open));
}
debugToggle.addEventListener('click', () => setDebugOpen(debugPanel.hidden));
debugClose.addEventListener('click', () => { setDebugOpen(false); debugToggle.focus(); });
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !debugPanel.hidden) { setDebugOpen(false); debugToggle.focus(); }
});

// Apply any restored settings after the controls are constructed.
render();
