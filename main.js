const canvas = document.querySelector('#palette');
const context = canvas.getContext('2d');
const position = { x: 0.25, y: 0 };
let horizontalDirection = 0;
let verticalVelocity = 0;
let grounded = true;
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
  const x = Math.max(0, Math.min(width - unit, position.x * width));
  const bottom = Math.max(2 * unit, Math.min(ground, ground + position.y * height));
  context.fillStyle = '#874356';
  context.fillRect(x, bottom - 2 * unit, unit, 2 * unit);
  context.fillRect(width * 0.75, ground - unit * 0.25, unit, unit * 0.25);
}

function move(event) {
  const direction = event.target.closest('button')?.dataset.move;
  if (!direction) return;
  if (direction === 'left') horizontalDirection = -1;
  if (direction === 'right') horizontalDirection = 1;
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
    const { width, height } = canvas.getBoundingClientRect();
    const unit = Math.min(width * 0.055, height * 0.035);
    const playerWidth = unit / width;
    const obstacleTop = -unit * 0.25 / height;
    const oldX = position.x;
    let nextX = Math.max(0, Math.min(1 - playerWidth, oldX + horizontalDirection * 0.4 * seconds));
    if (position.y > obstacleTop + 1e-9) {
      if (oldX + playerWidth <= 0.75 && nextX + playerWidth > 0.75) nextX = 0.75 - playerWidth;
      if (oldX >= 0.75 + playerWidth && nextX < 0.75 + playerWidth) nextX = 0.75 + playerWidth;
    }
    position.x = nextX;
    const previousY = position.y;
    verticalVelocity += gravity * seconds;
    position.y += verticalVelocity * seconds;
    const overObstacle = position.x + playerWidth > 0.75 && position.x < 0.75 + playerWidth;
    grounded = false;
    if (overObstacle && previousY <= obstacleTop + 1e-9 && position.y >= obstacleTop && verticalVelocity >= 0) {
      position.y = obstacleTop;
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
