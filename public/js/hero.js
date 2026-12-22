// The hero's two effects, over its photograph: the glass panel and the drop of light that follows the pointer. They are
// the vendored scripts window.LiquidGlass and window.LightDrop.

const DROP_LIGHT = 0.8;
const FADE_MS = 160;

// Fades the drop out while the pointer is on something to click, so it never covers a label, and back in after. The
// normal cursor shows there (css/shop.css).
function fadeOverControls(stage, drop) {
  let light = DROP_LIGHT;
  let goal = DROP_LIGHT;
  let last = 0;
  const step = (now) => {
    const change = DROP_LIGHT * Math.min(1, (now - last) / FADE_MS);
    last = now;
    light = goal > light ? Math.min(goal, light + change) : Math.max(goal, light - change);
    drop.set({ brightness: light });
    if (light !== goal) {
      requestAnimationFrame(step);
    }
  };
  stage.addEventListener('pointerover', ({ target }) => {
    const next = target.closest('a, button') ? 0 : DROP_LIGHT;
    if (next !== goal) {
      const still = light === goal;
      goal = next;
      if (still) {
        last = performance.now();
        requestAnimationFrame(step);
      }
    }
  });
}

export function setHero(stage) {
  // The photograph the style sheet chose for this language and this screen.
  const photograph = () => getComputedStyle(stage).backgroundImage.match(/url\("(.+)"\)/)[1];
  let current = photograph();
  const glass = window.LiquidGlass.create(stage, {
    background: current, rim: 38, bend: 1.4, rainbow: 0.08, zoom: 1.12, shine: 1, shadow: 0.2,
  });
  document.documentElement.classList.toggle('no-webgl', !glass.supported);
  window.addEventListener('resize', () => {
    if (photograph() !== current) {
      current = photograph();
      glass.set({ background: current });
    }
  });

  const drop = window.LightDrop.create({
    area: stage, clickBurst: true, size: 12, tail: 3, follow: 27, wobble: 0.5, line: 2.6, halo: 0.2,
    brightness: DROP_LIGHT,
    colors: { cool: '#ddd6cd', warm: '#9a5b16', glint: '#fbf7f4' },
  });
  fadeOverControls(stage, drop);
}
