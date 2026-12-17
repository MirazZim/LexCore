// Warm, dim colours for the journal at night: no bright white, no blue glow,
// so the screen doesn't wake the user up before sleep.

export const NIGHT = {
  bg: '#0c0a09',
  card: 'rgba(28,25,23,0.72)',
  border: 'rgba(245,201,122,0.10)',
  text: 'rgba(231,229,228,0.9)',
  muted: '#a8a29e',
  faint: '#78716c',
  accent: '#f5c97a',
  accentSoft: 'rgba(245,201,122,0.14)',
} as const;

export const NIGHT_STYLES = `
  .nj-card {
    background: linear-gradient(180deg, rgba(41,37,36,0.62), rgba(28,25,23,0.72));
    border: 1px solid ${NIGHT.border}; border-radius: 1.5rem;
    backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
    box-shadow: inset 0 1px 0 rgba(255,255,255,0.03), 0 10px 40px -20px rgba(0,0,0,0.6);
  }
  .nj-lift { transition: transform 0.4s ease, border-color 0.4s ease, box-shadow 0.4s ease; }
  .nj-lift:hover { transform: translateY(-2px); border-color: rgba(245,201,122,0.22);
    box-shadow: inset 0 1px 0 rgba(255,255,255,0.04), 0 16px 40px -18px rgba(245,201,122,0.18); }
  .nj-input {
    width: 100%; background: rgba(255,255,255,0.03); border: 1px solid rgba(245,201,122,0.12);
    border-radius: 0.875rem; padding: 0.7rem 0.95rem; color: ${NIGHT.text}; font-size: 0.95rem; outline: none;
    transition: border-color 0.2s;
  }
  .nj-input::placeholder { color: ${NIGHT.faint}; }
  .nj-input:focus { border-color: rgba(245,201,122,0.4); }
  .nj-writing {
    width: 100%; background: transparent; border: none; outline: none; resize: none;
    color: ${NIGHT.text}; font-family: ui-serif, Georgia, Cambria, 'Times New Roman', serif;
    font-size: 18px; line-height: 1.8;
  }
  .nj-writing::placeholder { color: ${NIGHT.faint}; font-style: italic; }
  .nj-paper { border-radius: 1.25rem; padding: 1.25rem 1.4rem; background: rgba(255,255,255,0.015);
    border: 1px solid rgba(245,201,122,0.06); transition: border-color 0.6s ease, box-shadow 0.6s ease; }
  .nj-paper:focus-within { border-color: rgba(245,201,122,0.18); box-shadow: 0 0 60px -20px rgba(245,201,122,0.18); }
  .nj-input:focus { box-shadow: 0 0 24px -8px rgba(245,201,122,0.25); }
  .nj-btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    padding: 12px 22px; border-radius: 1rem; font-weight: 600; font-size: 0.9rem;
    color: #1c1917; background: linear-gradient(135deg, #f8d892, ${NIGHT.accent});
    box-shadow: 0 0 0 rgba(245,201,122,0); transition: box-shadow 0.4s ease, transform 0.2s ease, opacity 0.2s;
    cursor: pointer;
  }
  .nj-btn:hover { box-shadow: 0 0 28px rgba(245,201,122,0.28); }
  .nj-btn:active { transform: scale(0.97); }
  .nj-btn:disabled { opacity: 0.3; cursor: not-allowed; }
  .nj-btn-ghost {
    display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    padding: 10px 18px; border-radius: 1rem; font-weight: 500; font-size: 0.85rem;
    color: ${NIGHT.muted}; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06);
    transition: color 0.2s, background 0.2s; cursor: pointer;
  }
  .nj-btn-ghost:hover { color: ${NIGHT.text}; background: rgba(255,255,255,0.06); }
  .nj-chip {
    display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px;
    font-size: 0.85rem; color: ${NIGHT.muted}; background: rgba(255,255,255,0.03);
    border: 1px solid rgba(255,255,255,0.07); transition: all 0.2s; cursor: pointer;
  }
  .nj-chip:hover { color: ${NIGHT.text}; border-color: rgba(245,201,122,0.25); }
  .nj-chip:active { transform: scale(0.95); }
  .nj-chip[data-on="true"] { color: #1c1917; background: ${NIGHT.accent}; border-color: ${NIGHT.accent}; }
  .nj-link { color: ${NIGHT.muted}; font-size: 0.85rem; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .nj-link:hover { color: ${NIGHT.text}; }
  .nj-scroll { scrollbar-width: thin; scrollbar-color: rgba(245,201,122,0.2) transparent; }
  .nj-scroll::-webkit-scrollbar { width: 6px; }
  .nj-scroll::-webkit-scrollbar-thumb { background: rgba(245,201,122,0.2); border-radius: 99px; }
  @media (prefers-reduced-motion: reduce) { .nj-motion { animation: none !important; transition: none !important; } }
`;
