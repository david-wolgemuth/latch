const canvas = document.querySelector('#palette');
const display = canvas.getContext('2d');
const scene = document.createElement('canvas');
const context = scene.getContext('2d');
const position = { x: 0.25, y: 0 };
// Switch to 'look-ahead' to restore the directional camera.
const cameraMode = 'centered';
let cameraX = 0;
let facingDirection = 0;
let cameraKeepingPace = false;
let horizontalDirection = 0;
let horizontalSpeed = 0;
const startingSpeed = 0.3;
const acceleration = 0.4;
let verticalVelocity = 0;
let grounded = true;
let buttonPressed = false;
let platformButtonPressed = false;
let platformRise = 0;
let secondPlatformRise = 0;
let jumpOrigin = 0;
const gravity = 6.4;
function jumpUnit() {
  const { width, height } = canvas.getBoundingClientRect();
  return Math.min(width * 0.055, height * 0.035) / height;
}
let lastFrame;

function render() {
  const { width, height } = canvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  scene.width = Math.round(width * 7 * scale);
  scene.height = Math.round(height * scale);
  context.setTransform(scale, 0, 0, scale, width * 3 * scale, 0);
  context.fillStyle = '#F6E7D8';
  context.fillRect(-width * 3, 0, width * 7, height);
  const ground = height * 0.86;
  context.fillStyle = '#F68989';
  context.fillRect(-width * 3, ground, width * 7, height - ground);
  const unit = Math.min(width * 0.055, height * 0.035);
  if (cameraMode === 'centered') {
    cameraX = position.x + unit / (2 * width) - 0.5;
  } else {
    if (position.x - cameraX < 0.1) cameraX = position.x - 0.1;
    if (position.x - cameraX > 0.9) cameraX = position.x - 0.9;
  }
  // Anchor the ruler in world space so its marks move with the terrain.
  const worldLeft = cameraX * width;
  const firstTick = Math.floor((worldLeft - width * 3) / unit);
  const lastTick = Math.ceil((worldLeft + width * 4) / unit);
  context.fillStyle = '#874356';
  for (let tick = firstTick; tick <= lastTick; tick++) {
    const x = Math.round(tick * unit - worldLeft);
    const major = tick % 5 === 0;
    context.fillRect(x, ground, major ? 2 : 1, unit * (major ? 1.5 : 1));
  }
  if (platformRise > 0) {
    const left = width * (0.25 - cameraX) - unit * 13.5;
    const top = ground - unit * 2 * platformRise;
    const platformWidth = unit * 16;
    const platformHeight = unit * 2 * platformRise;
    context.save();
    context.beginPath();
    context.rect(left, top, platformWidth, platformHeight);
    context.clip();
    context.strokeStyle = '#C65D7B';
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
    const buttonHeight = platformButtonPressed ? Math.max(1, unit * 0.04) : unit * 0.25;
    context.fillStyle = '#C65D7B';
    context.fillRect(width * (0.25 - cameraX) - unit * 6, top - buttonHeight, unit, buttonHeight);
  }
  if (secondPlatformRise > 0) {
    const left = width * (0.25 - cameraX) - unit * 26.5;
    const top = ground - unit * 4 * secondPlatformRise;
    const bottom = ground - unit * 2 * secondPlatformRise;
    const platformWidth = unit * 8;
    const platformHeight = bottom - top;
    context.save();
    context.beginPath();
    context.rect(left, top, platformWidth, platformHeight);
    context.clip();
    context.strokeStyle = '#C65D7B';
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
  const bottom = Math.max(2 * unit, Math.min(ground, ground + position.y * height));
  context.fillStyle = '#874356';
  context.fillRect(x, bottom - 2 * unit, unit, 2 * unit);
  context.fillStyle = '#C65D7B';
  const buttonHeight = buttonPressed ? Math.max(1, unit * 0.04) : unit * 0.25;
  context.fillRect(width * (0.75 - cameraX), ground - buttonHeight, unit, buttonHeight);

  // Bend the view around the player and compress distant horizontal space.
  // The scene and all collision calculations remain in world coordinates.
  display.setTransform(scale, 0, 0, scale, 0, 0);
  display.fillStyle = '#F6E7D8';
  display.fillRect(0, 0, width, height);
  const focalX = (position.x - cameraX + jumpUnit() * height / (2 * width)) * width;
  const sourceX = (screenX) => {
    const distance = screenX - focalX;
    // At the farthest edge from the focal point, eight world pixels fit
    // into one screen pixel; near the player the scale remains 1:1.
    const normalized = distance / Math.max(focalX, width - focalX);
    return focalX + distance * (1 + (7 / 3) * normalized ** 2);
  };
  // Render one physical pixel per strip to keep the curve smooth on mobile.
  const stripWidth = 1 / scale;
  for (let screenX = 0; screenX < width; screenX += stripWidth) {
    const nextX = Math.min(width, screenX + stripWidth);
    const sourceLeft = sourceX(screenX);
    const sourceRight = sourceX(nextX);
    const distance = (screenX + nextX) / 2 - focalX;
    const lift = ground * Math.abs(distance / (width / 2)) ** 4;
    display.drawImage(scene,
      (sourceLeft + width * 3) * scale, 0, (sourceRight - sourceLeft) * scale, scene.height,
      screenX, -lift, nextX - screenX, height);
    display.fillStyle = '#F68989';
    display.fillRect(screenX, height - lift, nextX - screenX, lift);
  }
}

function move(event) {
  const direction = event.target.closest('button')?.dataset.move;
  if (!direction) return;
  if (direction === 'left' || direction === 'right') {
    const nextDirection = direction === 'left' ? -1 : 1;
    if (nextDirection !== facingDirection) cameraKeepingPace = false;
    if (horizontalDirection && nextDirection !== horizontalDirection) horizontalSpeed *= 0.9;
    horizontalDirection = nextDirection;
    facingDirection = nextDirection;
  }
  if (direction === 'up' && grounded) {
    jumpOrigin = position.y;
    grounded = false;
    verticalVelocity = -Math.sqrt(2 * gravity * jumpUnit() * 3);
    if (event.type === 'pointerdown') event.target.closest('button').setPointerCapture(event.pointerId);
  }
  if (direction === 'down' && position.y < 0) verticalVelocity = Math.max(verticalVelocity, Math.sqrt(2 * gravity * jumpUnit() * 3));
  render();
}
const controls = document.querySelector('.controls');
controls.addEventListener('pointerdown', move);
function releaseJump(event) {
  if (event.target.closest('button')?.dataset.move !== 'up' || verticalVelocity >= 0) return;
  // Limit the remaining rise to the short-jump height when released early.
  const remainingRise = Math.max(0, jumpUnit() * 1.5 + position.y - jumpOrigin);
  verticalVelocity = -Math.min(-verticalVelocity, Math.sqrt(2 * gravity * remainingRise));
}
controls.addEventListener('pointerup', releaseJump);
controls.addEventListener('pointercancel', releaseJump);
controls.addEventListener('click', (event) => { if (event.detail === 0) move(event); });
window.addEventListener('resize', render);
render();

function animate(time) {
  if (lastFrame !== undefined) {
    const seconds = Math.min((time - lastFrame) / 1000, 0.05);
    if (cameraMode === 'look-ahead' && facingDirection) {
      const desiredScreenX = facingDirection > 0 ? 0.1 : 0.9;
      const desiredCameraX = position.x - desiredScreenX;
      cameraX += (desiredCameraX - cameraX) * (1 - Math.exp(-12 * seconds));
    }
    const previousRise = platformRise;
    if (buttonPressed) platformRise = Math.min(1, platformRise + seconds * 2);
    if (platformButtonPressed) secondPlatformRise = Math.min(1, secondPlatformRise + seconds * 2);
    const { width, height } = canvas.getBoundingClientRect();
    const unit = Math.min(width * 0.055, height * 0.035);
    const playerWidth = unit / width;
    const obstacleTop = -unit * 0.25 / height;
    const platformLeft = 0.25 - 13.5 * playerWidth;
    const platformRight = platformLeft + 16 * playerWidth;
    const platformTop = -2 * unit * platformRise / height;
    const platformButtonLeft = 0.25 - 6 * playerWidth;
    const platformButtonTop = platformTop - unit * 0.25 / height;
    const previousPlatformTop = -2 * unit * previousRise / height;
    const secondLeft = 0.25 - 26.5 * playerWidth;
    const secondRight = secondLeft + 8 * playerWidth;
    const secondTop = -4 * unit * secondPlatformRise / height;
    const secondBottom = -2 * unit * secondPlatformRise / height;
    const playerHeight = 2 * unit / height;
    const overlappingPlatform = position.x + playerWidth > platformLeft && position.x < platformRight;
    if (platformRise > previousRise && overlappingPlatform && position.y <= previousPlatformTop + 1e-9 && position.y > platformTop) {
      position.y = platformTop;
      verticalVelocity = Math.min(0, verticalVelocity);
    }
    const oldX = position.x;
    if (horizontalDirection) {
      horizontalSpeed = Math.max(startingSpeed, horizontalSpeed) + acceleration * seconds;
    }
    const intendedX = oldX + horizontalDirection * horizontalSpeed * seconds;
    let nextX = intendedX;
    let collided = false;
    if (!buttonPressed && position.y > obstacleTop + 1e-9) {
      if (oldX + playerWidth <= 0.75 && nextX + playerWidth > 0.75) {
        nextX = 0.75 - playerWidth;
        collided = true;
      }
      if (oldX >= 0.75 + playerWidth && nextX < 0.75 + playerWidth) {
        nextX = 0.75 + playerWidth;
        collided = true;
      }
    }
    if (platformRise > 0 && !platformButtonPressed && position.y > platformButtonTop + 1e-9 && position.y <= platformTop + 1e-9) {
      if (oldX + playerWidth <= platformButtonLeft && nextX + playerWidth > platformButtonLeft) {
        nextX = platformButtonLeft - playerWidth;
        collided = true;
      }
      if (oldX >= platformButtonLeft + playerWidth && nextX < platformButtonLeft + playerWidth) {
        nextX = platformButtonLeft + playerWidth;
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
    if (cameraMode === 'look-ahead' && cameraKeepingPace) cameraX += nextX - oldX;
    const previousY = position.y;
    verticalVelocity += gravity * seconds;
    position.y += verticalVelocity * seconds;
    const overObstacle = position.x + playerWidth > 0.75 && position.x < 0.75 + playerWidth;
    grounded = false;
    if (!buttonPressed && overObstacle && previousY <= obstacleTop + 1e-9 && position.y >= obstacleTop && verticalVelocity >= 0) {
      buttonPressed = true;
    }
    const overPlatformButton = position.x + playerWidth > platformButtonLeft && position.x < platformButtonLeft + playerWidth;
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
    render();
  }
  lastFrame = time;
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
