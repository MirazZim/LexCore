// A calm, slowly twinkling night sky with a warm moon glow, drawn behind the
// journal. Stars are placed with a fixed seed so they don't jump between
// renders. All motion stops for people who ask their device to reduce motion.

import { memo } from 'react';

const SKY_CSS = `
  @keyframes nj-twinkle { 0%, 100% { opacity: var(--o); } 50% { opacity: calc(var(--o) * 0.25); } }
  @keyframes nj-drift { 0% { transform: translate3d(0, 0, 0); } 100% { transform: translate3d(-2%, 1.5%, 0); } }
  @keyframes nj-glow { 0%, 100% { opacity: 0.85; } 50% { opacity: 1; } }
  .nj-sky { position: fixed; inset: 0; pointer-events: none; overflow: hidden; z-index: 0; }
  .nj-stars { position: absolute; inset: -5%; animation: nj-drift 120s ease-in-out infinite alternate; }
  .nj-star { position: absolute; border-radius: 999px; background: #fdf6e3; animation: nj-twinkle var(--d) ease-in-out infinite; animation-delay: var(--delay); opacity: var(--o); }
  .nj-moonglow { position: absolute; top: -18vh; right: -12vw; width: 70vw; height: 70vw; max-width: 900px; max-height: 900px;
    background: radial-gradient(circle, rgba(245,201,122,0.13) 0%, rgba(245,201,122,0.05) 35%, transparent 65%);
    animation: nj-glow 14s ease-in-out infinite; }
  .nj-haze { position: absolute; inset: 0;
    background: radial-gradient(ellipse at 20% 110%, rgba(120,90,160,0.10), transparent 55%),
                radial-gradient(ellipse at 90% 100%, rgba(60,90,140,0.08), transparent 50%); }
  @media (prefers-reduced-motion: reduce) { .nj-stars, .nj-star, .nj-moonglow { animation: none !important; } }
`;

function rand(seed: number) {
  // Small fixed-seed generator: same sky every time
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const STARS = (() => {
  const r = rand(42);
  return Array.from({ length: 90 }, () => ({
    left: r() * 100,
    top: r() * 100,
    size: r() < 0.85 ? 1 + r() : 2 + r() * 1.2,
    opacity: 0.25 + r() * 0.6,
    duration: 4 + r() * 8,
    delay: -r() * 10,
  }));
})();

/** `dim` for daytime: fewer, fainter stars. `cover` stretches it over a whole scrolling page. */
export const NightSky = memo(function NightSky({ dim = false, cover = false }: { dim?: boolean; cover?: boolean }) {
  const stars = dim ? STARS.filter((_, i) => i % 3 === 0) : STARS;
  return (
    <div className="nj-sky" aria-hidden="true"
      style={{ opacity: dim ? 0.55 : 1, transition: 'opacity 1.2s ease', ...(cover ? { position: 'absolute' } : {}) }}>
      <style>{SKY_CSS}</style>
      <div className="nj-haze" />
      <div className="nj-moonglow" />
      <div className="nj-stars">
        {stars.map((s, i) => (
          <span
            key={i}
            className="nj-star"
            style={{
              left: `${s.left}%`,
              top: `${s.top}%`,
              width: s.size,
              height: s.size,
              ['--o' as string]: s.opacity,
              ['--d' as string]: `${s.duration}s`,
              ['--delay' as string]: `${s.delay}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
});
