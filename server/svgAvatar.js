const PALETTES = [
  ['#a855f7', '#38bdf8', '#140b29'],
  ['#ec4899', '#8b5cf6', '#180924'],
  ['#06b6d4', '#6366f1', '#091128'],
  ['#f43f5e', '#a855f7', '#1a091d'],
  ['#f59e0b', '#ec4899', '#1b0c18'],
  ['#10b981', '#3b82f6', '#081722'],
];

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateCharacterSvg(name, animeTitle) {
  const hash = [...String(name)].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const [c1, c2, bg] = PALETTES[hash % PALETTES.length];
  const initials = String(name)
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500" width="400" height="500">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${c1}" stop-opacity="0.92"/>
      <stop offset="100%" stop-color="${c2}" stop-opacity="0.92"/>
    </linearGradient>
    <radialGradient id="aura" cx="50%" cy="40%" r="55%">
      <stop offset="0%" stop-color="${c1}" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="${bg}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="400" height="500" fill="${bg}"/>
  <rect width="400" height="500" fill="url(#aura)"/>
  <circle cx="200" cy="185" r="95" fill="none" stroke="url(#g)" stroke-width="3" opacity="0.7"/>
  <circle cx="200" cy="185" r="76" fill="url(#g)" opacity="0.22"/>
  <path d="M90 420 C90 330, 310 330, 310 420" fill="url(#g)" opacity="0.28"/>
  <text x="200" y="208" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="800" font-size="64" fill="#ffffff" letter-spacing="2">${escapeXml(initials)}</text>
  <text x="200" y="395" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="700" font-size="22" fill="#f8fafc">${escapeXml(name)}</text>
  <text x="200" y="426" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="500" font-size="14" fill="#c4b5fd">${escapeXml(animeTitle)}</text>
</svg>`;
}
