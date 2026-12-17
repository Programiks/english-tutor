// Hand-drawn flat SVG art: scenario scenes, round portraits, hero, app icon.
// Light comes from the top left: shadows fall to the bottom right.

const C = {
  teal: '#0e4a5a', teal2: '#16697d', sea: '#5fb3b3', mint: '#cfe9e4', sand: '#f3e3c7', sand2: '#e6cfa6',
  coral: '#ff5b3a', coral2: '#ffb199', ink: '#14202b', white: '#ffffff', grey: '#c9d3d6', wood: '#b9875b', wood2: '#94663f',
  sky: '#bfe3ef', sky2: '#e8f6fb', plant: '#3f8f5f', plant2: '#2e6e48', gold: '#f2b84b',
};
const SKIN = { a: '#f2c9a5', b: '#e0a97e', c: '#b97a52', d: '#8a5636' };

// A person shown from the chest up. x,y = centre of head; s = scale.
function person(x, y, o = {}) {
  const s = o.s || 1, skin = SKIN[o.skin || 'a'], shirt = o.shirt || C.teal2, hair = o.hair || '#3b2a20';
  const g = [];
  g.push(`<g transform="translate(${x} ${y}) scale(${s})">`);
  // body + shadow plane
  g.push(`<path d="M-30 62 Q-30 28 0 26 Q30 28 30 62 Z" fill="${shirt}"/>`);
  g.push(`<path d="M8 27 Q30 30 30 62 L12 62 Z" fill="#000" opacity=".14"/>`);
  g.push(`<rect x="-6" y="14" width="12" height="14" rx="5" fill="${skin}"/>`);
  if (o.collar) g.push(`<path d="M-8 27 L0 38 L8 27" fill="none" stroke="${C.white}" stroke-width="3" stroke-linejoin="round"/>`);
  // long hair behind head
  if (o.style === 'long' || o.style === 'pony') g.push(`<path d="M-17 -4 Q-20 24 -12 30 L12 30 Q20 24 17 -4 Z" fill="${hair}"/>`);
  // head
  g.push(`<ellipse cx="0" cy="0" rx="15" ry="17" fill="${skin}"/>`);
  g.push(`<path d="M6 -15 Q16 -6 14 8 Q10 16 3 17 Q12 4 6 -15Z" fill="#000" opacity=".08"/>`);
  // hair on top
  const top = {
    short: `<path d="M-15 -3 Q-16 -19 0 -19 Q16 -19 15 -3 Q10 -12 0 -12 Q-10 -12 -15 -3Z" fill="${hair}"/>`,
    long: `<path d="M-16 2 Q-18 -20 0 -19 Q18 -20 16 2 Q12 -10 -2 -11 Q-10 -9 -16 2Z" fill="${hair}"/>`,
    pony: `<path d="M-16 0 Q-17 -20 0 -19 Q17 -20 16 0 Q8 -12 -16 0Z" fill="${hair}"/><circle cx="16" cy="-12" r="6" fill="${hair}"/>`,
    bun: `<circle cx="0" cy="-21" r="7" fill="${hair}"/><path d="M-15 -2 Q-16 -19 0 -18 Q16 -19 15 -2 Q6 -13 -15 -2Z" fill="${hair}"/>`,
    bob: `<path d="M-17 8 Q-19 -20 0 -19 Q19 -20 17 8 L12 8 Q13 -8 0 -10 Q-13 -8 -12 8Z" fill="${hair}"/>`,
    curly: `${[-13, -6, 2, 10, 14, -15].map((cx, i) => `<circle cx="${cx}" cy="${[-12, -18, -19, -16, -8, -4][i]}" r="7" fill="${hair}"/>`).join('')}`,
    bald: `<path d="M-15 -2 Q-15 -8 -12 -9 L-12 0 Z M15 -2 Q15 -8 12 -9 L12 0Z" fill="${hair}"/>`,
    cap: `<path d="M-15 -4 Q-15 -20 0 -20 Q15 -20 15 -4Z" fill="${o.capColor || C.coral}"/><path d="M8 -6 L24 -4 L15 -2Z" fill="${o.capColor || C.coral}"/>`,
  }[o.style || 'short'];
  g.push(top);
  // face
  g.push(`<circle cx="-5" cy="1" r="1.7" fill="${C.ink}"/><circle cx="5" cy="1" r="1.7" fill="${C.ink}"/>`);
  g.push(`<path d="M-4 8 Q0 11 4 8" fill="none" stroke="${C.ink}" stroke-width="1.6" stroke-linecap="round"/>`);
  if (o.glasses) g.push(`<g fill="none" stroke="${C.ink}" stroke-width="1.4"><circle cx="-5" cy="1" r="4.5"/><circle cx="5" cy="1" r="4.5"/><path d="M-.5 1 L.5 1"/></g>`);
  if (o.beard) g.push(`<path d="M-12 6 Q-10 18 0 18 Q10 18 12 6 Q8 13 0 13 Q-8 13 -12 6Z" fill="${hair}"/>`);
  if (o.headset) g.push(`<path d="M-16 0 Q-16 -22 0 -22 Q16 -22 16 0" fill="none" stroke="${C.ink}" stroke-width="3"/><rect x="-19" y="-3" width="6" height="10" rx="2" fill="${C.ink}"/><rect x="13" y="-3" width="6" height="10" rx="2" fill="${C.ink}"/>`);
  g.push('</g>');
  return g.join('');
}

const LOOKS = {
  emma: { skin: 'a', hair: '#7a4b2a', style: 'long', shirt: C.coral, bg: C.sand },
  daniel: { skin: 'b', hair: '#2b1d14', style: 'short', beard: true, shirt: C.teal2, bg: C.mint },
  olivia: { skin: 'c', hair: '#1f1410', style: 'bun', shirt: '#5a6fb0', bg: C.sand },
  marcus: { skin: 'd', hair: '#1a1210', style: 'short', shirt: C.sea, bg: C.mint, collar: true },
  robert: { skin: 'a', hair: '#9aa0a6', style: 'bald', glasses: true, shirt: '#3c4a5c', bg: C.sky, collar: true },
  lily: { skin: 'a', hair: '#c4682f', style: 'pony', shirt: C.teal, bg: C.sand },
  sophie: { skin: 'b', hair: '#3a2418', style: 'bob', shirt: '#7b4e8f', bg: C.mint },
  james: { skin: 'c', hair: '#20160f', style: 'cap', capColor: C.teal2, shirt: '#2f5f8a', bg: C.sky },
  chloe: { skin: 'd', hair: '#24170f', style: 'curly', shirt: C.gold, bg: C.coral2 },
  patel: { skin: 'c', hair: '#14100c', style: 'short', glasses: true, shirt: C.white, bg: C.mint, collar: true },
  ben: { skin: 'b', hair: '#5a3b22', style: 'short', shirt: C.plant, bg: C.sand },
  tutor: { skin: 'b', hair: '#3b2a20', style: 'bob', shirt: C.coral, bg: C.sand },
};

let pid = 0;
// Round portrait, same size everywhere (CSS sets the size).
export function portrait(look) {
  const o = LOOKS[look] || LOOKS.tutor, id = 'pc' + (++pid);
  return `<svg viewBox="0 0 100 100" class="portrait" aria-hidden="true"><defs><clipPath id="${id}"><circle cx="50" cy="50" r="50"/></clipPath></defs>
  <g clip-path="url(#${id})"><rect width="100" height="100" fill="${o.bg}"/><circle cx="78" cy="20" r="30" fill="#fff" opacity=".35"/>${person(50, 44, { ...o, s: 1.2 })}</g></svg>`;
}

const scene = (bg, body) => `<svg viewBox="0 0 320 200" class="scene" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="200" fill="${bg}"/>${body}</svg>`;
const shadow = (x, y, w) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${w * 0.12}" fill="#000" opacity=".12"/>`;
const laptop = (x, y, s = 1, screen = C.sky2) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-34" y="-46" width="68" height="44" rx="4" fill="${C.ink}"/><rect x="-30" y="-42" width="60" height="36" rx="2" fill="${screen}"/><path d="M-42 -2 H42 L38 4 H-38Z" fill="${C.grey}"/><path d="M-42 -2 H42 L40 1 H-40Z" fill="#fff" opacity=".5"/></g>`;
const bubble = (x, y, w, txt, fill = C.white, ink = C.ink) => `<g transform="translate(${x} ${y})"><rect x="0" y="0" width="${w}" height="30" rx="15" fill="${fill}"/><path d="M14 28 L8 40 L26 29Z" fill="${fill}"/><text x="${w / 2}" y="20" text-anchor="middle" font-family="Manrope, sans-serif" font-weight="700" font-size="14" fill="${ink}">${txt}</text></g>`;
const plantPot = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-10 0 H10 L7 18 H-7Z" fill="${C.coral}"/><path d="M2 0 H10 L7 18 H3Z" fill="#000" opacity=".12"/><path d="M0 0 Q-16 -14 -10 -30 Q-2 -16 0 0 Q4 -22 14 -28 Q12 -10 0 0Z" fill="${C.plant}"/><path d="M0 0 Q4 -22 14 -28 Q12 -10 0 0Z" fill="${C.plant2}"/></g>`;
const desk = (y, color = C.wood) => `<rect x="0" y="${y}" width="320" height="${200 - y}" fill="${color}"/><rect x="0" y="${y}" width="320" height="6" fill="#fff" opacity=".18"/>`;

const SCENES = {
  hr: () => scene(C.sand, `
    <rect x="200" y="22" width="92" height="70" rx="4" fill="${C.sky}"/><rect x="200" y="22" width="92" height="35" fill="${C.sky2}" opacity=".7"/><path d="M246 22 V92 M200 57 H292" stroke="${C.white}" stroke-width="4"/>
    ${plantPot(28, 116)}
    ${person(110, 82, { ...LOOKS.emma, s: 1.25 })}
    ${desk(140)}
    ${laptop(214, 140, 1.1)}
    <rect x="96" y="150" width="54" height="34" rx="3" fill="${C.white}"/><path d="M104 160 H140 M104 168 H134 M104 176 H128" stroke="${C.grey}" stroke-width="3"/>
    ${bubble(150, 30, 46, '?', C.white, C.coral)}`),
  tech: () => scene(C.mint, `
    <rect x="150" y="24" width="140" height="90" rx="6" fill="${C.ink}"/><rect x="157" y="31" width="126" height="76" rx="3" fill="#1d3340"/>
    ${[0, 1, 2, 3, 4, 5].map(i => `<rect x="${166 + (i % 2) * 14}" y="${40 + i * 11}" width="${[70, 46, 88, 52, 64, 30][i]}" height="5" rx="2.5" fill="${[C.sea, C.coral2, C.mint, C.gold, C.sea, C.coral][i]}"/>`).join('')}
    <rect x="212" y="114" width="16" height="16" fill="${C.ink}"/>
    ${person(82, 86, { ...LOOKS.daniel, s: 1.25, headset: true })}
    ${desk(140, C.wood2)}
    <g transform="translate(250 146)"><rect x="0" y="0" width="22" height="26" rx="4" fill="${C.coral}"/><path d="M22 6 Q32 8 22 18" fill="none" stroke="${C.coral}" stroke-width="4"/><path d="M6 -6 Q10 -12 6 -18 M14 -6 Q18 -12 14 -18" stroke="${C.white}" stroke-width="2" fill="none" opacity=".8"/></g>
    <rect x="120" y="152" width="90" height="12" rx="3" fill="${C.grey}"/>`),
  pm: () => scene(C.sky2, `
    <rect x="132" y="20" width="168" height="112" rx="6" fill="${C.white}"/><path d="M188 28 V124 M244 28 V124" stroke="${C.grey}" stroke-width="2"/>
    ${[[140, 34, C.gold], [140, 62, C.coral2], [196, 34, C.sea], [196, 62, C.gold], [196, 90, C.coral2], [252, 34, C.mint], [252, 62, C.sea]].map(([x, y, c]) => `<rect x="${x}" y="${y}" width="40" height="22" rx="2" fill="${c}"/><rect x="${x + 4}" y="${y + 8}" width="26" height="3" rx="1.5" fill="${C.ink}" opacity=".35"/>`).join('')}
    ${person(78, 92, { ...LOOKS.olivia, s: 1.3 })}
    <path d="M104 112 L136 72" stroke="${LOOKS.olivia.shirt}" stroke-width="9" stroke-linecap="round"/>
    ${desk(162)}`),
  salary: () => scene(C.sand, `
    ${desk(118)}
    <g transform="rotate(-6 120 140)"><rect x="70" y="104" width="110" height="78" rx="4" fill="${C.white}"/><path d="M82 120 H160 M82 132 H150 M82 144 H164" stroke="${C.grey}" stroke-width="4"/><path d="M84 164 Q100 152 112 164 T140 162" fill="none" stroke="${C.teal}" stroke-width="3"/></g>
    <rect x="186" y="140" width="80" height="8" rx="4" transform="rotate(-24 226 144)" fill="${C.teal}"/>
    <g transform="translate(232 38)"><rect x="0" y="40" width="16" height="30" fill="${C.sea}"/><rect x="22" y="22" width="16" height="48" fill="${C.teal2}"/><rect x="44" y="0" width="16" height="70" fill="${C.coral}"/><path d="M-4 72 H66" stroke="${C.ink}" stroke-width="3"/></g>
    <g transform="translate(36 30)"><circle cx="28" cy="28" r="28" fill="${C.gold}"/><circle cx="28" cy="28" r="20" fill="none" stroke="#fff" stroke-width="3" opacity=".7"/><path d="M28 16 V40 M20 22 H34 Q38 22 38 28 Q38 34 28 34 H18" stroke="${C.wood2}" stroke-width="3.5" fill="none" stroke-linecap="round"/></g>`),
  standup: () => scene(C.mint, `
    <rect x="96" y="16" width="128" height="78" rx="5" fill="${C.ink}"/><rect x="102" y="22" width="116" height="66" rx="3" fill="${C.sky2}"/>
    ${[0, 1, 2].map(i => `<rect x="${110 + i * 36}" y="30" width="28" height="50" rx="3" fill="${C.white}"/><rect x="${114 + i * 36}" y="36" width="20" height="10" rx="2" fill="${[C.gold, C.sea, C.coral2][i]}"/><rect x="${114 + i * 36}" y="52" width="20" height="10" rx="2" fill="${[C.sea, C.coral2, C.gold][i]}"/>`).join('')}
    ${person(54, 112, { ...LOOKS.marcus, s: 1.1 })}
    ${person(160, 128, { ...LOOKS.olivia, s: 1.05 })}
    ${person(266, 112, { ...LOOKS.emma, s: 1.1 })}
    <rect x="0" y="182" width="320" height="18" fill="${C.sea}" opacity=".5"/>`),
  client: () => scene(C.sky, `
    ${desk(150)}
    <g transform="translate(160 150) scale(1.9)">${laptop(0, 0, 1, '#2a4e60')}</g>
    <g transform="translate(160 108)"><clipPath id="clcl"><rect x="-56" y="-66" width="112" height="66" rx="3"/></clipPath><g clip-path="url(#clcl)"><rect x="-56" y="-66" width="112" height="66" fill="${C.sand}"/>${person(0, -36, { ...LOOKS.robert, s: 1 })}</g></g>
    <circle cx="214" cy="56" r="5" fill="${C.coral}"/>
    ${bubble(236, 28, 70, 'Hi!', C.white, C.teal)}
    <g transform="translate(40 120)"><rect x="0" y="0" width="30" height="52" rx="6" fill="${C.ink}"/><rect x="3" y="5" width="24" height="40" rx="3" fill="${C.sea}"/></g>`),
  cafe: () => scene('#f6d9c2', `
    <rect x="18" y="18" width="110" height="80" rx="4" fill="${C.sky}"/><rect x="18" y="62" width="110" height="36" fill="${C.sky2}" opacity=".6"/>
    <g fill="#7d8f99"><rect x="60" y="30" width="16" height="68"/><path d="M60 30 L68 18 L76 30Z"/><rect x="88" y="60" width="40" height="38"/><rect x="24" y="70" width="28" height="28"/></g><circle cx="68" cy="44" r="5" fill="${C.sky2}"/>
    ${person(214, 84, { ...LOOKS.lily, s: 1.2 })}
    <rect x="0" y="128" width="320" height="72" fill="${C.teal}"/><rect x="0" y="128" width="320" height="7" fill="#fff" opacity=".2"/>
    <g transform="translate(70 104)"><rect x="0" y="0" width="24" height="26" rx="3" fill="${C.white}"/><rect x="0" y="6" width="24" height="7" fill="${C.coral}"/></g>
    <g transform="translate(110 112)"><path d="M0 0 H22 L19 18 H3Z" fill="${C.white}"/><path d="M22 4 Q30 6 21 13" fill="none" stroke="${C.white}" stroke-width="3"/><path d="M6 -4 Q9 -9 6 -14 M14 -4 Q17 -9 14 -14" stroke="${C.wood2}" stroke-width="2" fill="none"/></g>
    ${shadow(120, 131, 18)}`),
  hotel: () => scene(C.sand, `
    <rect x="22" y="20" width="276" height="20" rx="3" fill="${C.teal}"/><text x="160" y="35" text-anchor="middle" font-family="Unbounded, Manrope, sans-serif" font-size="12" font-weight="700" fill="${C.white}" letter-spacing="2">RECEPTION</text>
    ${[0, 1, 2, 3].map(i => `<g transform="translate(${226 + (i % 2) * 30} ${52 + Math.floor(i / 2) * 26})"><rect width="22" height="20" rx="2" fill="${C.wood2}"/><circle cx="11" cy="9" r="3" fill="${C.gold}"/></g>`).join('')}
    ${person(130, 86, { ...LOOKS.sophie, s: 1.2 })}
    <rect x="30" y="130" width="260" height="70" fill="${C.wood}"/><rect x="30" y="130" width="260" height="8" fill="#fff" opacity=".22"/>
    <g transform="translate(70 112)"><path d="M-14 16 Q-14 0 0 0 Q14 0 14 16Z" fill="${C.gold}"/><rect x="-18" y="16" width="36" height="4" rx="2" fill="${C.wood2}"/><circle cx="0" cy="-3" r="3" fill="${C.gold}"/></g>
    <rect x="196" y="116" width="34" height="22" rx="3" fill="${C.coral}"/><rect x="200" y="122" width="12" height="4" fill="#fff" opacity=".7"/>
    ${plantPot(282, 112)}`),
  airport: () => scene(C.sky, `
    <rect x="0" y="0" width="320" height="120" fill="${C.sky2}"/><path d="M0 96 Q80 84 160 96 T320 92 V120 H0Z" fill="${C.mint}"/>
    <g transform="translate(176 46) rotate(-10)"><path d="M0 0 H86 Q100 0 100 7 Q100 14 86 14 H0 L-10 7Z" fill="${C.white}"/><path d="M30 6 L60 -22 H70 L52 6Z M30 10 L56 34 H66 L50 10Z M-4 4 L-12 -12 H-4 L8 4Z" fill="${C.teal2}"/><path d="M0 10 H96" stroke="${C.grey}" stroke-width="2"/></g>
    <rect x="22" y="20" width="110" height="62" rx="4" fill="${C.ink}"/>${[0, 1, 2, 3].map(i => `<rect x="30" y="${30 + i * 12}" width="40" height="6" rx="1" fill="${C.gold}"/><rect x="78" y="${30 + i * 12}" width="44" height="6" rx="1" fill="${i === 1 ? C.coral : C.sea}"/>`).join('')}
    <rect x="0" y="120" width="320" height="80" fill="${C.grey}"/><rect x="0" y="120" width="320" height="5" fill="#fff" opacity=".5"/>
    <g transform="translate(70 116)"><rect x="0" y="0" width="44" height="58" rx="6" fill="${C.coral}"/><rect x="30" y="0" width="14" height="58" rx="6" fill="#000" opacity=".12"/><path d="M14 0 V-14 H30 V0" fill="none" stroke="${C.ink}" stroke-width="4"/><circle cx="8" cy="62" r="4" fill="${C.ink}"/><circle cx="36" cy="62" r="4" fill="${C.ink}"/></g>
    ${person(214, 140, { ...LOOKS.james, s: 1.05 })}`),
  party: () => scene('#26404b', `
    <path d="M0 26 Q80 56 160 30 T320 34" fill="none" stroke="${C.sand}" stroke-width="2"/>
    ${[20, 60, 100, 140, 180, 220, 260, 300].map((x, i) => `<circle cx="${x}" cy="${[33, 44, 46, 36, 30, 34, 37, 35][i]}" r="6" fill="${[C.gold, C.coral, C.sea, C.coral2, C.gold, C.mint, C.coral, C.gold][i]}"/>`).join('')}
    ${person(110, 104, { ...LOOKS.chloe, s: 1.25 })}
    ${person(216, 104, { ...LOOKS.daniel, s: 1.25 })}
    <g transform="translate(144 136)"><path d="M0 0 H14 L11 22 H3Z" fill="${C.sky2}" opacity=".85"/><rect x="2" y="8" width="10" height="12" fill="${C.coral}" opacity=".8"/></g>
    <g transform="translate(176 136)"><path d="M0 0 H14 L11 22 H3Z" fill="${C.sky2}" opacity=".85"/><rect x="2" y="10" width="10" height="10" fill="${C.gold}" opacity=".8"/></g>
    ${bubble(30, 54, 56, 'Hi!', C.white, C.teal)}`),
  doctor: () => scene(C.white, `
    <rect x="0" y="0" width="320" height="200" fill="${C.mint}" opacity=".55"/>
    <g transform="translate(250 34)"><rect x="-8" y="-24" width="16" height="48" rx="2" fill="${C.teal2}"/><rect x="-24" y="-8" width="48" height="16" rx="2" fill="${C.teal2}"/></g>
    ${person(150, 88, { ...LOOKS.patel, s: 1.25 })}
    <path d="M136 126 Q130 146 144 152 Q158 156 162 140" fill="none" stroke="${C.ink}" stroke-width="3"/><circle cx="162" cy="138" r="5" fill="${C.grey}" stroke="${C.ink}" stroke-width="2"/>
    ${desk(158, C.sand2)}
    <g transform="translate(46 118) rotate(-8)"><rect x="0" y="0" width="54" height="70" rx="4" fill="${C.wood}"/><rect x="5" y="8" width="44" height="58" fill="${C.white}"/><rect x="18" y="-4" width="18" height="10" rx="2" fill="${C.grey}"/><path d="M12 22 H40 M12 32 H36 M12 42 H40" stroke="${C.grey}" stroke-width="3"/></g>
    <g transform="translate(236 140)"><rect x="0" y="0" width="34" height="18" rx="9" fill="${C.coral}"/><rect x="17" y="0" width="17" height="18" rx="9" fill="${C.white}"/></g>`),
  shop: () => scene(C.sand, `
    <path d="M20 40 H220" stroke="${C.ink}" stroke-width="4"/><path d="M24 40 V180 M216 40 V180" stroke="${C.ink}" stroke-width="4"/>
    ${[0, 1, 2, 3, 4].map(i => `<g transform="translate(${44 + i * 38} 40)"><path d="M0 0 V6" stroke="${C.ink}" stroke-width="2"/><path d="M-15 12 L0 6 L15 12 L13 64 H-13Z" fill="${[C.coral, C.teal2, C.gold, C.sea, '#7b4e8f'][i]}"/><path d="M4 8 L15 12 L13 64 H6Z" fill="#000" opacity=".12"/></g>`).join('')}
    ${person(272, 108, { ...LOOKS.ben, s: 1.15 })}
    <rect x="0" y="176" width="320" height="24" fill="${C.wood}"/>
    <g transform="translate(130 128)"><path d="M0 10 H40 L36 52 H4Z" fill="${C.coral}"/><path d="M28 10 H40 L36 52 H26Z" fill="#000" opacity=".12"/><path d="M10 10 Q10 -4 20 -4 Q30 -4 30 10" fill="none" stroke="${C.ink}" stroke-width="3"/></g>`),
};

export const sceneArt = id => (SCENES[id] || SCENES.hr)();

// Hero for onboarding/home: tutor with speech bubbles and a laptop.
export function heroArt() {
  return `<svg viewBox="0 0 400 300" class="hero-art" aria-hidden="true">
    <circle cx="300" cy="70" r="120" fill="${C.teal2}" opacity=".55"/>
    <circle cx="80" cy="260" r="90" fill="${C.sea}" opacity=".25"/>
    ${person(200, 150, { ...LOOKS.tutor, s: 2.2 })}
    <rect x="0" y="262" width="400" height="38" fill="${C.wood}"/><rect x="0" y="262" width="400" height="6" fill="#fff" opacity=".2"/>
    ${laptop(200, 262, 1.5, C.sky2)}
    ${bubble(250, 40, 116, 'Hello!', C.white, C.teal)}
    ${bubble(20, 86, 150, 'How was your day?', C.coral, C.white)}
    <g transform="translate(300 170)">${[0, 1, 2, 3, 4].map(i => `<rect x="${i * 12}" y="${-[8, 18, 28, 16, 10][i]}" width="7" height="${[8, 18, 28, 16, 10][i] * 2}" rx="3.5" fill="${C.coral2}"/>`).join('')}</g>
  </svg>`;
}

// App icon on a square canvas (PNG data URL) for the desktop app.
export function iconPng(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d'), u = size / 256;
  const rr = (X, Y, W, H, R) => { x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath(); };
  rr(8 * u, 8 * u, 240 * u, 240 * u, 56 * u); x.fillStyle = C.teal; x.fill();
  x.save(); x.clip(); x.fillStyle = C.teal2; x.beginPath(); x.arc(200 * u, 50 * u, 110 * u, 0, Math.PI * 2); x.fill(); x.restore();
  // speech bubble
  rr(44 * u, 58 * u, 168 * u, 112 * u, 40 * u); x.fillStyle = C.white; x.fill();
  x.beginPath(); x.moveTo(78 * u, 160 * u); x.lineTo(62 * u, 200 * u); x.lineTo(112 * u, 166 * u); x.closePath(); x.fill();
  // sound bars
  const bars = [26, 48, 66, 44, 30];
  bars.forEach((h, i) => { rr((74 + i * 24) * u, (114 - h / 2) * u, 14 * u, h * u, 7 * u); x.fillStyle = i === 2 ? C.coral : C.teal2; x.fill(); });
  return c.toDataURL('image/png');
}
