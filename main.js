const canvas = document.querySelector('#palette');
const context = canvas.getContext('2d');
const position = { x: 0.25, y: 0 };
let horizontalDirection = 0;
let horizontalSpeed = 0;
const startingSpeed = 0.2;
const acceleration = 0.2;
let verticalVelocity = 0;
let grounded = true;
let buttonPressed = false;
let platformRise = 0;
let jumpOrigin = 0;
const gravity = 6.4;
const jumpVelocity = Math.sqrt(2 * gravity * 0.08);
let lastFrame;

function render() {
  const { width, height } = canvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.fillStyle = '#F6E7D8';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#C65D7B';
  context.fillRect(0, 0, width, height * 0.23);
  const ground = height * 0.86;
  context.fillStyle = '#F68989';
  context.fillRect(0, ground, width, height - ground);
  const unit = Math.min(width * 0.055, height * 0.035);
  if (platformRise > 0) {
    const left = width * 0.25 - unit * 1.5;
    const top = ground - unit * 2 * platformRise;
    const platformWidth = unit * 4;
    const platformHeight = unit * 2 * platformRise;
    context.save();
    context.beginPath();
    context.rect(left, top, platformWidth, platformHeight);
    context.clip();
    context.strokeStyle = '#874356';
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
  }
  const x = Math.max(0, Math.min(width - unit, position.x * width));
  const bottom = Math.max(2 * unit, Math.min(ground, ground + position.y * height));
  context.fillStyle = '#874356';
  context.fillRect(x, bottom - 2 * unit, unit, 2 * unit);
  const buttonHeight = buttonPressed ? Math.max(1, unit * 0.04) : unit * 0.25;
  context.fillRect(width * 0.75, ground - buttonHeight, unit, buttonHeight);
}

function move(event) {
  const direction = event.target.closest('button')?.dataset.move;
  if (!direction) return;
  if (direction === 'left' || direction === 'right') {
    const nextDirection = direction === 'left' ? -1 : 1;
    if (horizontalDirection && nextDirection !== horizontalDirection) horizontalSpeed *= 0.9;
    horizontalDirection = nextDirection;
  }
  if (direction === 'up' && grounded) {
    jumpOrigin = position.y;
    grounded = false;
    verticalVelocity = -jumpVelocity;
    if (event.type === 'pointerdown') event.target.closest('button').setPointerCapture(event.pointerId);
  }
  if (direction === 'down' && position.y < 0) verticalVelocity = Math.max(verticalVelocity, jumpVelocity);
  render();
}
const controls = document.querySelector('.controls');
controls.addEventListener('pointerdown', move);
function releaseJump(event) {
  if (event.target.closest('button')?.dataset.move !== 'up' || verticalVelocity >= 0) return;
  // Limit the remaining rise to the short-jump height when released early.
  const remainingRise = Math.max(0, 0.04 + position.y - jumpOrigin);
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
    const previousRise = platformRise;
    if (buttonPressed) platformRise = Math.min(1, platformRise + seconds * 2);
    const { width, height } = canvas.getBoundingClientRect();
    const unit = Math.min(width * 0.055, height * 0.035);
    const playerWidth = unit / width;
    const obstacleTop = -unit * 0.25 / height;
    const platformLeft = 0.25 - 1.5 * playerWidth;
    const platformRight = platformLeft + 4 * playerWidth;
    const platformTop = -2 * unit * platformRise / height;
    const previousPlatformTop = -2 * unit * previousRise / height;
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
    let nextX = Math.max(0, Math.min(1 - playerWidth, intendedX));
    let collided = nextX !== intendedX;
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
    if (collided) {
      horizontalSpeed = 0;
      horizontalDirection = 0;
    }
    position.x = nextX;
    const previousY = position.y;
    verticalVelocity += gravity * seconds;
    position.y += verticalVelocity * seconds;
    const overObstacle = position.x + playerWidth > 0.75 && position.x < 0.75 + playerWidth;
    grounded = false;
    if (!buttonPressed && overObstacle && previousY <= obstacleTop + 1e-9 && position.y >= obstacleTop && verticalVelocity >= 0) {
      buttonPressed = true;
    }
    const overPlatform = platformRise > 0 && position.x + playerWidth > platformLeft && position.x < platformRight;
    if (overPlatform && previousY <= platformTop + 1e-9 && position.y >= platformTop && verticalVelocity >= 0) {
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
