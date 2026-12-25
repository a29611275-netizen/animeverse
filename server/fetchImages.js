import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { slugify } from './db.js';
import { generateCharacterSvg } from './svgAvatar.js';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

const SEARCH_HINTS = {
  'Satoru Gojo': 'Satoru Gojou',
  'Ryomen Sukuna': 'Sukuna Ryoumen',
  'Yuji Itadori': 'Yuuji Itadori',
  'Rengoku Kyojuro': 'Kyoujurou Rengoku',
  'Giyu Tomioka': 'Giyuu Tomioka',
  'Muichiro Tokito': 'Muichirou Tokitou',
  'Goku': 'Son Goku',
  'Goku Black': 'Goku Black',
  'Sosuke Aizen': 'Sousuke Aizen',
  'Eren Yeager': 'Eren Yeager',
};

async function queryAniListImage(searchName) {
  const query = `
    query ($search: String) {
      Character(search: $search) {
        name { full }
        image { large }
      }
    }
  `;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { search: searchName } }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.data?.Character?.image?.large || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function downloadBinary(url, destPath) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return false;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 500) return false;
    fs.writeFileSync(destPath, buf);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export async function ensureCharacterImage(name, animeTitle, skipRemote = false) {
  const charDir = path.join(config.uploadDir, 'characters');
  fs.mkdirSync(charDir, { recursive: true });
  const slug = slugify(name);

  for (const ext of ['.jpg', '.jpeg', '.png', '.webp']) {
    const existing = path.join(charDir, `${slug}${ext}`);
    if (fs.existsSync(existing) && fs.statSync(existing).size > 500) {
      return `/uploads/characters/${slug}${ext}`;
    }
  }

  if (!skipRemote) {
    const searchTerm = SEARCH_HINTS[name] || name;
    const remoteUrl = await queryAniListImage(searchTerm);
    if (remoteUrl) {
      const extMatch = remoteUrl.match(/\.(png|jpe?g|webp)(?:\?|$)/i);
      const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : '.jpg';
      const targetPath = path.join(charDir, `${slug}${ext}`);
      const ok = await downloadBinary(remoteUrl, targetPath);
      if (ok) {
        return `/uploads/characters/${slug}${ext}`;
      }
    }
  }

  // Fallback crisp SVG portrait
  const svgPath = path.join(charDir, `${slug}.svg`);
  fs.writeFileSync(svgPath, generateCharacterSvg(name, animeTitle), 'utf8');
  return `/uploads/characters/${slug}.svg`;
}
