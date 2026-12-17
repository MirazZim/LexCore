// A small, original bedtime scene for the Tonight tab: a warm wooden room, a
// lamp you can switch off, a moon in the window and a sleepy cat breathing
// slowly under a starry quilt. It's there to help you slow down: breathe in
// time with the cat, turn the lamp off when you're ready.

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { NIGHT } from './NightTheme';

const MUMBLES = [
  'mm… five more minutes…',
  'you did enough today.',
  'sleepy thoughts only…',
  "don't forget your three good things.",
  'shh… the moon is out.',
  'tomorrow can wait.',
];

const BREATH = 4; // seconds in, seconds out (the same rhythm as the Arrive step)

// Little four-point stars on the quilt
const QUILT_STARS: [number, number, number][] = [
  [150, 262, 4], [186, 244, 3], [222, 272, 4.5], [258, 250, 3], [292, 280, 4], [338, 258, 3.5],
  [372, 284, 3], [400, 252, 4], [436, 274, 3.5], [462, 246, 3], [170, 288, 3], [318, 296, 3],
];

// Dust drifting in the lamp light
const MOTES: [number, number][] = [[470, 150], [500, 190], [445, 205], [520, 120], [480, 230]];

function star(x: number, y: number, r: number) {
  return `M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z`;
}

/** `fill`: stretch to the height of its column (the big desktop layout). */
export function CozyRoom({ fill = false }: { fill?: boolean }) {
  const reduce = useReducedMotion();
  const [lampOn, setLampOn] = useState(true);
  const [inhale, setInhale] = useState(true);
  const [mumble, setMumble] = useState<string | null>(null);
  const [stir, setStir] = useState(0);
  const [boardRock, setBoardRock] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setInhale(v => !v), BREATH * 1000);
    return () => clearInterval(id);
  }, [reduce]);

  useEffect(() => {
    if (!mumble) return;
    const id = setTimeout(() => setMumble(null), 3200);
    return () => clearTimeout(id);
  }, [mumble]);

  const pet = () => {
    setStir(s => s + 1);
    setMumble(MUMBLES[Math.floor(Math.random() * MUMBLES.length)]);
  };

  const breathe = reduce ? {} : { scaleY: inhale ? 1.03 : 1 };
  const headBob = reduce ? {} : { y: inhale ? -2.5 : 0 };
  const ease = { duration: BREATH, ease: 'easeInOut' } as const;
  const loop = (duration: number, delay = 0) => ({ duration, delay, repeat: Infinity, ease: 'easeInOut' as const });

  return (
    <div className={`nj-card overflow-hidden select-none ${fill ? 'h-full flex flex-col' : ''}`}>
      {/* The wall continues behind the drawing, so a tall column never shows a gap */}
      <div className={`relative ${fill ? 'flex-1 min-h-0' : ''}`}
        style={{ background: 'repeating-linear-gradient(90deg, transparent 0 60px, rgba(0,0,0,0.25) 60px 62px), linear-gradient(#3d2818, #2a1a0f)' }}>
        <svg viewBox="0 -150 600 450" preserveAspectRatio="xMidYMax meet"
          className={`block w-full ${fill ? 'h-full' : 'h-auto'}`} role="img"
          aria-label="A sleepy cat in a warm bedroom, with a lamp and a moon in the window">
          <defs>
            <linearGradient id="cr-wall" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#3d2818" />
              <stop offset="1" stopColor="#2a1a0f" />
            </linearGradient>
            <linearGradient id="cr-floor" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#2e1c10" />
              <stop offset="1" stopColor="#1a0f08" />
            </linearGradient>
            <linearGradient id="cr-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0a1230" />
              <stop offset="1" stopColor="#1d2a52" />
            </linearGradient>
            <linearGradient id="cr-deck" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#7a4069" />
              <stop offset="1" stopColor="#4a2440" />
            </linearGradient>
            <linearGradient id="cr-curtain" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#2c4a58" />
              <stop offset="0.5" stopColor="#3a6070" />
              <stop offset="1" stopColor="#24404d" />
            </linearGradient>
            <linearGradient id="cr-wood" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#6e4628" />
              <stop offset="1" stopColor="#4a2d18" />
            </linearGradient>
            <linearGradient id="cr-pillow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#f4f0e8" />
              <stop offset="1" stopColor="#d9d2c4" />
            </linearGradient>
            <radialGradient id="cr-fur" cx="0.4" cy="0.35" r="0.75">
              <stop offset="0" stopColor="#fbf8f2" />
              <stop offset="1" stopColor="#e6ddcf" />
            </radialGradient>
            <linearGradient id="cr-quilt" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#2f4b94" />
              <stop offset="1" stopColor="#18275a" />
            </linearGradient>
            <linearGradient id="cr-shade" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#f6d79c" />
              <stop offset="0.5" stopColor="#ffeac2" />
              <stop offset="1" stopColor="#e9c27e" />
            </linearGradient>
            <radialGradient id="cr-lampglow" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0" stopColor="#ffd98a" stopOpacity="0.55" />
              <stop offset="0.45" stopColor="#f5c97a" stopOpacity="0.16" />
              <stop offset="1" stopColor="#f5c97a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="cr-cone" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffe3a6" stopOpacity="0.28" />
              <stop offset="1" stopColor="#ffe3a6" stopOpacity="0" />
            </linearGradient>
            <radialGradient id="cr-moonglow" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0" stopColor="#dfe8ff" stopOpacity="0.55" />
              <stop offset="1" stopColor="#dfe8ff" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="cr-vignette" cx="0.5" cy="0.55" r="0.75">
              <stop offset="0.6" stopColor="#000" stopOpacity="0" />
              <stop offset="1" stopColor="#000" stopOpacity="0.45" />
            </radialGradient>
            <clipPath id="cr-glass"><rect x="66" y="-14" width="100" height="112" rx="4" /></clipPath>
          </defs>

          {/* ── Wall: planks in slightly different tones, then a baseboard ── */}
          <rect y="-150" width="600" height="450" fill="url(#cr-wall)" />
          {Array.from({ length: 10 }, (_, i) => (
            <g key={i}>
              <rect x={i * 62 - 22} y="-150" width="62" height="410" fill="#000" opacity={i % 2 ? 0.06 : 0} />
              <line x1={i * 62 + 40} y1="-150" x2={i * 62 + 40} y2="258" stroke="rgba(0,0,0,0.3)" strokeWidth="2" />
            </g>
          ))}
          <rect y="252" width="600" height="10" fill="#22150c" />

          {/* ── Floor and rug ── */}
          <rect y="262" width="600" height="38" fill="url(#cr-floor)" />
          <line x1="0" y1="276" x2="600" y2="276" stroke="rgba(0,0,0,0.35)" strokeWidth="1.5" />
          <line x1="0" y1="290" x2="600" y2="290" stroke="rgba(0,0,0,0.35)" strokeWidth="1.5" />
          <ellipse cx="310" cy="292" rx="250" ry="16" fill="#5c3040" />
          <ellipse cx="310" cy="292" rx="236" ry="11" fill="none" stroke="#b9895a" strokeWidth="1.5" strokeDasharray="5 5" opacity="0.6" />

          {/* ── Window with curtains, a drifting cloud and the moon ── */}
          <rect x="58" y="-22" width="116" height="128" rx="8" fill="#5a3b24" stroke="#2a1a0f" strokeWidth="2" />
          <rect x="66" y="-14" width="100" height="112" rx="4" fill="url(#cr-sky)" />
          <g clipPath="url(#cr-glass)">
            <motion.circle cx="132" cy="22" r="44" fill="url(#cr-moonglow)"
              animate={{ opacity: lampOn ? 0.55 : 1 }} transition={{ duration: 1.5 }} />
            <circle cx="132" cy="22" r="15" fill="#f6eed6" />
            <circle cx="139" cy="17" r="13" fill="#0e1736" />
            {[[82, 4], [98, 72], [152, 84], [90, 38], [158, -2], [120, 56]].map(([x, y], i) => (
              <motion.circle key={i} cx={x} cy={y} r="1.3" fill="#fdf6e3"
                animate={reduce ? undefined : { opacity: [0.3, 1, 0.3] }} transition={loop(3 + i, i * 0.6)} />
            ))}
            <motion.g animate={reduce ? undefined : { x: [-70, 120] }} transition={{ duration: 46, repeat: Infinity, ease: 'linear' }}>
              <path d="M60 46 Q66 36 78 40 Q84 30 96 36 Q108 34 108 44 Q116 48 108 52 H64 Q54 50 60 46 Z" fill="#c8d2f0" opacity="0.16" />
            </motion.g>
          </g>
          <line x1="116" y1="-14" x2="116" y2="98" stroke="#5a3b24" strokeWidth="5" />
          <line x1="66" y1="42" x2="166" y2="42" stroke="#5a3b24" strokeWidth="5" />
          {/* sill */}
          <rect x="50" y="104" width="132" height="9" rx="3" fill="#6a4529" stroke="#2a1a0f" strokeWidth="1.5" />
          {/* curtain rod and curtains, tied back */}
          <rect x="34" y="-34" width="164" height="5" rx="2.5" fill="#8a6a43" />
          <circle cx="34" cy="-31.5" r="5" fill="#a07d50" />
          <circle cx="198" cy="-31.5" r="5" fill="#a07d50" />
          <path d="M40 -30 H76 Q70 20 82 52 Q60 62 58 124 H38 Q44 60 40 -30 Z" fill="url(#cr-curtain)" stroke="#16282f" strokeWidth="1.5" />
          <path d="M52 -28 Q48 30 50 120 M64 -28 Q62 20 70 54" stroke="rgba(0,0,0,0.22)" strokeWidth="2" fill="none" />
          <path d="M192 -30 H156 Q162 20 150 52 Q172 62 174 124 H194 Q188 60 192 -30 Z" fill="url(#cr-curtain)" stroke="#16282f" strokeWidth="1.5" />
          <path d="M180 -28 Q184 30 182 120 M168 -28 Q170 20 162 54" stroke="rgba(0,0,0,0.22)" strokeWidth="2" fill="none" />
          <ellipse cx="74" cy="54" rx="9" ry="4" fill="#b9895a" />
          <ellipse cx="158" cy="54" rx="9" ry="4" fill="#b9895a" />

          {/* ── A skateboard resting on two wall pegs (tap it: it rocks) ── */}
          <rect x="280" y="-58" width="7" height="12" rx="2" fill="#7a5030" stroke="#2a1a0f" strokeWidth="1.2" />
          <rect x="349" y="-58" width="7" height="12" rx="2" fill="#7a5030" stroke="#2a1a0f" strokeWidth="1.2" />
          <motion.g
            style={{ transformOrigin: '318px -60px', transformBox: 'view-box', cursor: 'pointer' }}
            initial={{ rotate: -4 }}
            animate={{ rotate: reduce ? -4 : boardRock % 2 === 0 ? [-4, 3, -7, -2, -4] : [-4, 4, -8, -1, -4] }}
            transition={{ duration: boardRock === 0 ? 0 : 1.4, ease: 'easeInOut' }}
            onClick={() => setBoardRock((n) => n + 1)}
          >
            {/* wheels peek out above and below the deck */}
            {[278, 358].map((x) => (
              <g key={x}>
                <rect x={x - 8} y="-109" width="16" height="11" rx="4" fill="#f2e3c4" stroke="#2a1a0f" strokeWidth="1.3" />
                <rect x={x - 8} y="-62" width="16" height="11" rx="4" fill="#f2e3c4" stroke="#2a1a0f" strokeWidth="1.3" />
                <rect x={x - 3} y="-104" width="6" height="48" rx="2" fill="#9aa3ad" stroke="#3a3f45" strokeWidth="1" />
              </g>
            ))}
            {/* deck with kicktails, seen from below */}
            <rect x="246" y="-99" width="144" height="38" rx="19" fill="url(#cr-deck)" stroke="#2a1a0f" strokeWidth="2.2" />
            <rect x="252" y="-95" width="132" height="5" rx="2.5" fill="rgba(255,255,255,0.10)" />
            {/* deck art: a little moon and stars */}
            <circle cx="318" cy="-80" r="10" fill="#f5c97a" />
            <circle cx="322" cy="-83" r="8.5" fill="#5a2f4f" />
            <path d="M296 -86 l1.6 3.4 3.4 1.6 -3.4 1.6 -1.6 3.4 -1.6 -3.4 -3.4 -1.6 3.4 -1.6 Z" fill="#ffe7b3" />
            <path d="M342 -76 l1.2 2.6 2.6 1.2 -2.6 1.2 -1.2 2.6 -1.2 -2.6 -2.6 -1.2 2.6 -1.2 Z" fill="#ffe7b3" />
            <path d="M260 -80 H284 M352 -80 H376" stroke="#f5c97a" strokeWidth="2" strokeLinecap="round" opacity="0.55" />
            {/* truck baseplates */}
            <rect x="271" y="-86" width="14" height="12" rx="2" fill="#7d858e" stroke="#3a3f45" strokeWidth="1" />
            <rect x="351" y="-86" width="14" height="12" rx="2" fill="#7d858e" stroke="#3a3f45" strokeWidth="1" />
          </motion.g>

          {/* ── A string of soft lights above the bed ── */}
          <path d="M150 6 Q318 70 486 6" stroke="#2a1a0f" strokeWidth="1.8" fill="none" />
          {Array.from({ length: 11 }, (_, i) => {
            const t = (i + 0.5) / 11;
            const x = 150 + 336 * t;
            const y = (1 - t) * (1 - t) * 6 + 2 * (1 - t) * t * 70 + t * t * 6;
            return (
              <g key={i}>
                <circle cx={x} cy={y + 7} r="9" fill="#ffd98a" opacity="0.12" />
                <motion.circle cx={x} cy={y + 7} r="3.6" fill={i % 3 === 0 ? '#ffe7b3' : i % 3 === 1 ? '#f5c97a' : '#ffd1a1'}
                  animate={reduce ? undefined : { opacity: [0.55, 1, 0.55] }} transition={loop(3.5 + (i % 4), i * 0.45)} />
              </g>
            );
          })}

          {/* ── Bed: carved headboard with posts, mattress edge, legs ── */}
          <rect x="166" y="104" width="16" height="164" rx="4" fill="url(#cr-wood)" stroke="#2a1a0f" strokeWidth="2" />
          <rect x="454" y="104" width="16" height="164" rx="4" fill="url(#cr-wood)" stroke="#2a1a0f" strokeWidth="2" />
          <circle cx="174" cy="100" r="9" fill="#7a5030" stroke="#2a1a0f" strokeWidth="2" />
          <circle cx="462" cy="100" r="9" fill="#7a5030" stroke="#2a1a0f" strokeWidth="2" />
          <path d="M182 240 V150 Q182 120 216 118 Q318 92 420 118 Q454 120 454 150 V240 Z" fill="url(#cr-wood)" stroke="#2a1a0f" strokeWidth="2.5" />
          <path d="M198 230 V158 Q198 134 224 132 Q318 110 412 132 Q438 134 438 158 V230" fill="none" stroke="rgba(0,0,0,0.3)" strokeWidth="2" />
          <path d="M228 140 Q318 122 408 140" stroke="rgba(255,220,170,0.12)" strokeWidth="2" fill="none" />
          <rect x="150" y="238" width="336" height="16" rx="5" fill="#e9e3d6" stroke="#2b2620" strokeWidth="2" />
          <rect x="148" y="250" width="340" height="14" rx="3" fill="url(#cr-wood)" stroke="#2a1a0f" strokeWidth="2" />
          <rect x="160" y="262" width="10" height="16" fill="#3c2414" />
          <rect x="466" y="262" width="10" height="16" fill="#3c2414" />

          {/* ── Pillow ── */}
          <ellipse cx="320" cy="198" rx="108" ry="36" fill="url(#cr-pillow)" stroke="#2b2620" strokeWidth="2.5" />
          <path d="M232 192 Q244 180 258 190 M384 182 Q398 188 404 198" stroke="rgba(0,0,0,0.12)" strokeWidth="2" fill="none" />

          {/* ── The cat: tap to say goodnight ── */}
          <motion.g style={{ cursor: 'pointer' }} onClick={pet} animate={headBob} transition={ease}>
            <motion.g key={stir} style={{ transformOrigin: '300px 200px' }}
              initial={{ rotate: 0 }} animate={{ rotate: stir ? [0, -5, 4, -2, 0] : 0 }} transition={{ duration: 0.9 }}>
              {/* soft shadow on the pillow */}
              <ellipse cx="308" cy="214" rx="46" ry="10" fill="rgba(0,0,0,0.12)" />
              {/* ears */}
              <path d="M268 168 L262 134 L290 156 Z" fill="url(#cr-fur)" stroke="#2b2620" strokeWidth="2.5" strokeLinejoin="round" />
              <path d="M270 162 L267 143 L283 156 Z" fill="#f2b8b0" />
              <path d="M318 154 L340 128 L342 166 Z" fill="url(#cr-fur)" stroke="#2b2620" strokeWidth="2.5" strokeLinejoin="round" />
              <path d="M323 154 L337 138 L337 160 Z" fill="#f2b8b0" />
              {/* head */}
              <ellipse cx="303" cy="190" rx="44" ry="36" fill="url(#cr-fur)" stroke="#2b2620" strokeWidth="2.5" />
              {/* a little patch, so it's clearly this cat */}
              <path d="M318 158 Q336 160 342 176 Q330 170 318 172 Z" fill="#d9a777" opacity="0.8" />
              {/* his striped nightcap, flopping over to one side */}
              <path d="M270 166 Q276 140 304 136 Q340 132 362 150 Q374 162 372 176 Q360 160 344 160 Q338 164 336 166 Z"
                fill="#3f6fb0" stroke="#1c2c4a" strokeWidth="2.2" strokeLinejoin="round" />
              <path d="M296 138 Q300 150 298 162 M322 135 Q328 148 326 162 M346 140 Q352 150 352 160"
                stroke="#e8ecff" strokeWidth="4" fill="none" opacity="0.7" strokeLinecap="round" />
              <path d="M266 168 Q302 156 340 166 L338 174 Q302 164 268 176 Z" fill="#e8ecff" stroke="#1c2c4a" strokeWidth="1.8" strokeLinejoin="round" />
              <circle cx="372" cy="180" r="7" fill="#f4ecd3" stroke="#1c2c4a" strokeWidth="1.6" />
              {/* closed sleepy eyes and little brows */}
              <path d="M276 187 Q284 193 292 187" stroke="#2b2620" strokeWidth="2.8" fill="none" strokeLinecap="round" />
              <path d="M312 185 Q320 191 328 185" stroke="#2b2620" strokeWidth="2.8" fill="none" strokeLinecap="round" />
              <path d="M277 179 L289 178 M314 177 L326 177" stroke="#8a6a50" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
              {/* cheeks, nose, mouth */}
              <ellipse cx="276" cy="200" rx="6" ry="3.5" fill="#f2b8b0" opacity="0.4" />
              <ellipse cx="330" cy="198" rx="6" ry="3.5" fill="#f2b8b0" opacity="0.4" />
              <path d="M299 196 L305 196 L302 200 Z" fill="#c97b74" />
              <path d="M302 200 Q298 205 294 203 M302 200 Q306 205 310 203" stroke="#2b2620" strokeWidth="1.8" fill="none" strokeLinecap="round" />
              {/* whiskers */}
              <path d="M262 198 L246 195 M262 203 L247 205 M342 196 L358 193 M342 201 L357 203" stroke="#2b2620" strokeWidth="1.4" strokeLinecap="round" />
            </motion.g>
          </motion.g>

          {/* ── Quilt with stars and stitching, rising and falling with each breath ── */}
          <motion.g style={{ transformOrigin: '300px 300px' }} animate={breathe} transition={ease}>
            <path d="M118 300 Q118 238 196 222 Q262 212 300 222 Q372 236 470 226 Q500 262 490 300 Z"
              fill="url(#cr-quilt)" stroke="#0e1733" strokeWidth="3" />
            {QUILT_STARS.map(([x, y, r], i) => <path key={i} d={star(x, y, r)} fill="#c9d6ff" opacity="0.28" />)}
            <path d="M200 240 Q236 262 228 300 M322 238 Q352 260 348 300 M420 242 Q436 266 440 300"
              stroke="rgba(0,0,0,0.25)" strokeWidth="3" fill="none" strokeLinecap="round" />
            {/* folded top edge, with stitching */}
            <path d="M128 252 Q140 232 196 224 Q262 214 300 224 Q372 238 470 228 Q478 240 480 248 Q380 252 300 238 Q240 228 196 238 Q150 246 128 252 Z"
              fill="#4a68b8" opacity="0.85" />
            <path d="M140 246 Q200 230 300 232 Q380 244 472 238" stroke="#e8ecff" strokeWidth="1.3" strokeDasharray="4 4" fill="none" opacity="0.5" />
            {/* paws resting on the quilt */}
            <ellipse cx="316" cy="228" rx="10" ry="7" fill="url(#cr-fur)" stroke="#2b2620" strokeWidth="2" />
            <ellipse cx="336" cy="230" rx="10" ry="7" fill="url(#cr-fur)" stroke="#2b2620" strokeWidth="2" />
            <path d="M313 230 V233 M319 230 V233 M333 232 V235 M339 232 V235" stroke="#2b2620" strokeWidth="1.2" strokeLinecap="round" />
            {/* tail curling out at the end of the bed, swaying slowly */}
            <motion.path d="M452 244 Q484 236 486 210 Q488 192 474 190" fill="none" stroke="#2b2620" strokeWidth="13" strokeLinecap="round"
              style={{ transformOrigin: '452px 244px' }}
              animate={reduce ? undefined : { rotate: [0, 6, 0] }} transition={loop(5)} />
            <motion.path d="M452 244 Q484 236 486 210 Q488 192 474 190" fill="none" stroke="#efe7da" strokeWidth="9" strokeLinecap="round"
              style={{ transformOrigin: '452px 244px' }}
              animate={reduce ? undefined : { rotate: [0, 6, 0] }} transition={loop(5)} />
          </motion.g>

          {/* ── Nightstand with a warm mug ── */}
          <rect x="492" y="202" width="96" height="58" rx="4" fill="url(#cr-wood)" stroke="#2a1a0f" strokeWidth="2.5" />
          <rect x="486" y="196" width="108" height="9" rx="3" fill="#7a5030" stroke="#2a1a0f" strokeWidth="2" />
          <line x1="500" y1="230" x2="580" y2="230" stroke="#2a1a0f" strokeWidth="2" />
          <circle cx="540" cy="245" r="3.5" fill="#d2a564" />
          <rect x="498" y="260" width="8" height="16" fill="#3c2414" />
          <rect x="574" y="260" width="8" height="16" fill="#3c2414" />
          {/* mug */}
          <rect x="560" y="176" width="20" height="20" rx="4" fill="#9c4f45" stroke="#2a1a0f" strokeWidth="1.8" />
          <path d="M580 181 Q590 182 589 188 Q588 194 580 192" fill="none" stroke="#2a1a0f" strokeWidth="2" />
          {!reduce && [0, 1].map(i => (
            <motion.path key={i} d={`M${566 + i * 8} 172 Q${562 + i * 8} 162 ${568 + i * 8} 154 Q${574 + i * 8} 146 ${568 + i * 8} 138`}
              fill="none" stroke="#f3e6cc" strokeWidth="1.8" strokeLinecap="round"
              animate={{ opacity: [0, 0.55, 0], y: [4, -6, -14] }} transition={loop(3.6, i * 1.4)} />
          ))}

          {/* ── The room gets darker when the lamp is off ── */}
          <motion.rect y="-150" width="600" height="450" fill="#05070d" pointerEvents="none"
            animate={{ opacity: lampOn ? 0.1 : 0.6 }} transition={{ duration: 1.6, ease: 'easeInOut' }} />

          {/* Lamp light: glow, a soft cone downward and drifting dust */}
          <motion.g pointerEvents="none" animate={{ opacity: lampOn ? 1 : 0 }} transition={{ duration: 1.4 }}>
            <motion.circle cx="520" cy="150" r="190" fill="url(#cr-lampglow)"
              animate={reduce ? undefined : { opacity: [0.9, 1, 0.92, 1] }} transition={loop(6)} />
            <path d="M500 156 L540 156 L600 300 L430 300 Z" fill="url(#cr-cone)" />
            {!reduce && MOTES.map(([x, y], i) => (
              <motion.circle key={i} cx={x} cy={y} r="1.4" fill="#fff3d6"
                animate={{ opacity: [0, 0.8, 0], y: [0, -18, -30], x: [0, i % 2 ? 6 : -6, 0] }}
                transition={loop(7 + i, i * 1.3)} />
            ))}
          </motion.g>

          {/* Lamp: tap to switch */}
          <g style={{ cursor: 'pointer' }} onClick={() => setLampOn(v => !v)} role="button"
            aria-label={lampOn ? 'Turn the lamp off' : 'Turn the lamp on'}>
            <rect x="490" y="100" width="60" height="100" fill="transparent" />
            <ellipse cx="520" cy="194" rx="20" ry="5" fill="#6b4f30" stroke="#2a1a0f" strokeWidth="1.5" />
            <rect x="516" y="152" width="8" height="42" rx="2" fill="#a07d50" />
            <motion.path d="M496 156 L505 112 H535 L544 156 Z" stroke="#2a1a0f" strokeWidth="2.5"
              animate={{ fill: lampOn ? '#fbe3b0' : '#5c4a36' }} transition={{ duration: 1.2 }} />
            <motion.path d="M505 112 H535 L544 156 L496 156 Z" fill="url(#cr-shade)"
              animate={{ opacity: lampOn ? 1 : 0 }} transition={{ duration: 1.2 }} />
            <path d="M498 152 H542" stroke="rgba(0,0,0,0.25)" strokeWidth="2" />
          </g>

          {/* Window light falls into the dark room */}
          <motion.path d="M66 98 L166 98 L270 300 L30 300 Z" fill="#c9d6ff" pointerEvents="none"
            animate={{ opacity: lampOn ? 0 : 0.07 }} transition={{ duration: 2 }} />

          {/* z z z */}
          {!reduce && [0, 1, 2].map(i => (
            <motion.text key={i} x={348} y={160} fill={NIGHT.accent} fontFamily="ui-serif, Georgia, serif"
              fontSize={14 + i * 5} pointerEvents="none"
              initial={{ opacity: 0, x: 348, y: 160 }}
              animate={{ opacity: [0, 0.9, 0], x: [348, 368 + i * 8, 384 + i * 10], y: [160, 128 - i * 8, 96 - i * 14] }}
              transition={{ duration: 4.5, repeat: Infinity, delay: i * 1.5, ease: 'easeOut' }}>
              z
            </motion.text>
          ))}

          {/* Soft darkening at the edges */}
          <rect y="-150" width="600" height="450" fill="url(#cr-vignette)" pointerEvents="none" />
        </svg>

        {/* What the cat says when you tap it */}
        <AnimatePresence>
          {mumble && (
            <motion.div key={mumble}
              initial={{ opacity: 0, y: 6, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.4 }}
              className="absolute left-[58%] top-[46%] -translate-x-1/2 rounded-2xl px-3.5 py-2 text-sm whitespace-nowrap"
              style={{ background: 'rgba(28,25,23,0.88)', border: `1px solid ${NIGHT.border}`, color: NIGHT.text, fontFamily: 'ui-serif, Georgia, serif' }}>
              {mumble}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-sm" style={{ borderTop: `1px solid ${NIGHT.border}` }}>
        <motion.span key={lampOn ? (reduce ? 'on' : String(inhale)) : 'off'} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          transition={{ duration: 1 }} style={{ color: NIGHT.muted, fontFamily: 'ui-serif, Georgia, serif' }}>
          {!lampOn
            ? 'Lights out. Sleep well.'
            : reduce
              ? 'Slow down. Breathe with the cat.'
              : inhale ? 'Breathe in with the cat…' : '…and slowly out.'}
        </motion.span>
        <span className="text-xs" style={{ color: NIGHT.faint }}>Tap the lamp · tap the cat</span>
      </div>
    </div>
  );
}
