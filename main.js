const canvas = document.querySelector('#palette');
const context = canvas.getContext('2d');
const position = { x: 0.68, y: 0 };
let horizontalDirection = 0;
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
}

function move(event) {
  const direction = event.target.closest('button')?.dataset.move;
  if (!direction) return;
  if (direction === 'left') horizontalDirection = -1;
  if (direction === 'right') horizontalDirection = 1;
  if (direction === 'up') position.y = Math.max(-0.75, position.y - 0.04);
  if (direction === 'down') position.y = Math.min(0, position.y + 0.04);
  render();
}
const controls = document.querySelector('.controls');
controls.addEventListener('pointerdown', move);
controls.addEventListener('click', (event) => { if (event.detail === 0) move(event); });
window.addEventListener('resize', render);
render();

function animate(time) {
  if (lastFrame !== undefined && horizontalDirection) {
    const seconds = Math.min((time - lastFrame) / 1000, 0.05);
    position.x = Math.max(0, Math.min(0.94, position.x + horizontalDirection * 0.2 * seconds));
    render();
  }
  lastFrame = time;
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
