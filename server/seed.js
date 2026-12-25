import { config } from './config.js';
import { getDb, slugify } from './db.js';
import { hashPassword } from './auth.js';
import { ensureCharacterImage } from './fetchImages.js';
import { ANIME_SERIES_SEED, CHARACTERS_SEED, CUSTOM_OC_SEED } from './seedData.js';

export async function seedDatabase({ skipRemoteImages = false, dbOverride = null } = {}) {
  const db = dbOverride || getDb();

  // 1. Seed Users (Admin + Demo User + Second Community User)
  let admin = db.prepare('SELECT * FROM users WHERE email = ?').get(config.adminEmail);
  if (!admin) {
    const res = db
      .prepare(
        `INSERT INTO users (username, email, password_hash, role, bio, status)
         VALUES (?, ?, ?, 'admin', ?, 'active')`
      )
      .run(
        'AnimeVerseAdmin',
        config.adminEmail,
        hashPassword(config.adminPassword),
        'Lead Archivist & Platform Administrator at AnimeVerse.'
      );
    admin = db.prepare('SELECT * FROM users WHERE id = ?').get(res.lastInsertRowid);
  }

  let otaku = db.prepare('SELECT * FROM users WHERE email = ?').get('otaku@animeverse.app');
  if (!otaku) {
    const res = db
      .prepare(
        `INSERT INTO users (username, email, password_hash, role, bio, status)
         VALUES (?, ?, ?, 'user', ?, 'active')`
      )
      .run(
        'GojoFan99',
        'otaku@animeverse.app',
        hashPassword('Otaku@2026'),
        'Shonen lore nerd, Domain Expansion theorist, and OC creator.'
      );
    otaku = db.prepare('SELECT * FROM users WHERE id = ?').get(res.lastInsertRowid);
  }

  let sakuraFan = db.prepare('SELECT * FROM users WHERE email = ?').get('hinata@animeverse.app');
  if (!sakuraFan) {
    const res = db
      .prepare(
        `INSERT INTO users (username, email, password_hash, role, bio, status)
         VALUES (?, ?, ?, 'user', ?, 'active')`
      )
      .run(
        'AstralShinobi',
        'hinata@animeverse.app',
        hashPassword('Shinobi@2026'),
        'Collecting favourite panels & hosting late-night anime watch chats.'
      );
    sakuraFan = db.prepare('SELECT * FROM users WHERE id = ?').get(res.lastInsertRowid);
  }

  // 2. Seed Anime Series
  const animeIdMap = new Map();
  for (const anime of ANIME_SERIES_SEED) {
    let existing = db.prepare('SELECT id FROM anime_series WHERE slug = ?').get(anime.slug);
    if (!existing) {
      const res = db
        .prepare(
          `INSERT INTO anime_series (slug, title, synopsis, genre, studio, release_year, popularity_score)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          anime.slug,
          anime.title,
          anime.synopsis,
          anime.genre,
          anime.studio,
          anime.release_year,
          anime.popularity_score
        );
      animeIdMap.set(anime.title, Number(res.lastInsertRowid));
    } else {
      animeIdMap.set(anime.title, existing.id);
    }
  }

  // 3. Seed Official Characters + Communities
  const allCharacters = [
    ...CHARACTERS_SEED.map((c) => ({ ...c, is_official: 1, status: 'approved', created_by: admin.id })),
    ...CUSTOM_OC_SEED.map((c) => ({ ...c, created_by: otaku.id })),
  ];

  const charIdBySlug = new Map();
  for (const ch of allCharacters) {
    const slug = slugify(ch.name);
    const existing = db.prepare('SELECT id, image_url FROM characters WHERE slug = ?').get(slug);
    let charId;
    if (!existing) {
      const imageUrl = await ensureCharacterImage(ch.name, ch.anime_title, skipRemoteImages);
      const animeId = animeIdMap.get(ch.anime_title) || null;
      const res = db
        .prepare(
          `INSERT INTO characters (
            slug, name, anime_id, anime_title, image_url, short_description, full_biography,
            age, gender, birthday, personality, appearance, powers_abilities, skills,
            backstory, relationships, interesting_facts, quotes, role_type, category,
            popularity, is_featured, is_trending, is_official, status, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          slug,
          ch.name,
          animeId,
          ch.anime_title,
          imageUrl,
          ch.short_description,
          ch.full_biography,
          ch.age || 'Unknown',
          ch.gender || 'Unknown',
          ch.birthday || 'Unknown',
          ch.personality || '',
          ch.appearance || '',
          JSON.stringify(ch.powers_abilities || []),
          JSON.stringify(ch.skills || []),
          ch.backstory || '',
          JSON.stringify(ch.relationships || []),
          JSON.stringify(ch.interesting_facts || []),
          JSON.stringify(ch.quotes || []),
          ch.role_type || 'Supporting',
          ch.category || 'Shonen',
          ch.popularity ?? 75,
          ch.is_featured ? 1 : 0,
          ch.is_trending ? 1 : 0,
          ch.is_official ? 1 : 0,
          ch.status || 'approved',
          ch.created_by
        );
      charId = Number(res.lastInsertRowid);
    } else {
      charId = existing.id;
    }
    charIdBySlug.set(slug, charId);

    // Ensure every approved character has a community
    if ((ch.status || 'approved') === 'approved') {
      const existingComm = db
        .prepare('SELECT id FROM communities WHERE character_id = ?')
        .get(charId);
      if (!existingComm) {
        const commRes = db
          .prepare(
            `INSERT INTO communities (character_id, slug, name, description)
             VALUES (?, ?, ?, ?)`
          )
          .run(
            charId,
            slug,
            `${ch.name} Community`,
            `Discuss ${ch.name}’s powers, lore theories, iconic battles, and favourite moments from ${ch.anime_title}.`
          );
        const commId = Number(commRes.lastInsertRowid);
        db.prepare('INSERT OR IGNORE INTO community_members (community_id, user_id) VALUES (?, ?)').run(
          commId,
          otaku.id
        );
      }
    }
  }

  // Update anime cover images from lead characters
  for (const anime of ANIME_SERIES_SEED) {
    const leadChar = db
      .prepare('SELECT image_url FROM characters WHERE anime_title = ? AND status = ? ORDER BY popularity DESC LIMIT 1')
      .get(anime.title, 'approved');
    if (leadChar?.image_url) {
      db.prepare("UPDATE anime_series SET cover_image = ? WHERE title = ? AND (cover_image = '' OR cover_image IS NULL)").run(
        leadChar.image_url,
        anime.title
      );
    }
  }

  // 4. Seed Starter Posts & Comments if empty
  const postCount = db.prepare('SELECT COUNT(*) as c FROM posts').get().c;
  if (postCount === 0) {
    const starterThreads = [
      {
        charSlug: 'satoru-gojo',
        authorId: otaku.id,
        title: 'How Limitless + Six Eyes bends cursed energy economics',
        content:
          'Even before Domain Expansion, Gojo reducing cursed energy cost infinitely close to zero is arguably the biggest cheat code in Jujutsu Kaisen. Which fight best showcased his precision?',
        tag: 'Power Scaling',
        replies: [
          { authorId: sakuraFan.id, content: 'Shibuya 0.2-second Unlimited Void! Protecting civilians while paralyzing Disaster Curses was peak Gojo.' },
          { authorId: admin.id, content: 'Hidden Inventory against Toji also proved how crucial automated Reverse Cursed Technique is.' },
        ],
      },
      {
        charSlug: 'itachi-uchiha',
        authorId: sakuraFan.id,
        title: 'Itachi’s final goodbye to Sasuke still hits harder than any battle',
        content:
          'Rewatching the Edo Tensei farewell makes every quiet moment in Part 1 hit differently. Knowing he carried the village’s burden alone at 13 is tragic.',
        tag: 'Discussion',
        replies: [
          { authorId: otaku.id, content: '"No matter what you choose from here on out, I will love you always." Instant chills.' },
        ],
      },
      {
        charSlug: 'levi-ackerman',
        authorId: admin.id,
        title: 'Why Levi’s promise to Erwin defined his entire arc',
        content:
          'Levi never broke his vow even through injuries and losing every squad he cared about. His quiet salute at the end remains unforgettable.',
        tag: 'Appreciation',
        replies: [],
      },
      {
        charSlug: 'goku',
        authorId: otaku.id,
        title: 'Autonomous Ultra Instinct vs True Ultra Instinct — which style fits Goku best?',
        content:
          'Letting go of emotion fits the silver-haired form, yet channeling Saiyan emotion in True Ultra Instinct feels much closer to Goku’s roots.',
        tag: 'Theory',
        replies: [],
      },
    ];

    for (const thread of starterThreads) {
      const charId = charIdBySlug.get(thread.charSlug);
      if (!charId) continue;
      const comm = db.prepare('SELECT id FROM communities WHERE character_id = ?').get(charId);
      if (!comm) continue;
      const postRes = db
        .prepare(
          `INSERT INTO posts (community_id, author_id, title, content, tag, likes_count)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(comm.id, thread.authorId, thread.title, thread.content, thread.tag, 5);
      const postId = Number(postRes.lastInsertRowid);
      for (const rep of thread.replies) {
        db.prepare('INSERT INTO comments (post_id, author_id, content) VALUES (?, ?, ?)').run(
          postId,
          rep.authorId,
          rep.content
        );
      }
    }
  }

  // 5. Seed Starter Public & Private Group Chats if empty
  const groupCount = db.prepare('SELECT COUNT(*) as c FROM groups').get().c;
  if (groupCount === 0) {
    const gojoId = charIdBySlug.get('satoru-gojo') || null;
    const narutoId = charIdBySlug.get('naruto-uzumaki') || null;
    const leviId = charIdBySlug.get('levi-ackerman') || null;

    const g1 = db
      .prepare(
        `INSERT INTO groups (character_id, name, description, is_public, invite_code, owner_id)
         VALUES (?, ?, ?, 1, 'GOJO2026', ?)`
      )
      .run(gojoId, 'Infinity Domain Lounge', 'Public chat for Satoru Gojo fans, JJK theories, and panel breakdowns.', otaku.id);
    const g1Id = Number(g1.lastInsertRowid);
    db.prepare('INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)').run(g1Id, otaku.id, 'owner');
    db.prepare('INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)').run(g1Id, sakuraFan.id, 'member');
    db.prepare('INSERT INTO group_messages (group_id, sender_id, content) VALUES (?, ?, ?)').run(
      g1Id,
      otaku.id,
      'Welcome to Infinity Domain Lounge! Drop your favourite Gojo moment 🔥'
    );
    db.prepare('INSERT INTO group_messages (group_id, sender_id, content) VALUES (?, ?, ?)').run(
      g1Id,
      sakuraFan.id,
      'Hollow Purple in Hidden Inventory is still unmatched visually!'
    );

    const g2 = db
      .prepare(
        `INSERT INTO groups (character_id, name, description, is_public, invite_code, owner_id)
         VALUES (?, ?, ?, 1, 'KONOHA77', ?)`
      )
      .run(narutoId, 'Hidden Leaf Shinobi Council', 'Public Naruto universe chat: jutsu matchups, Hokage debates, and nostalgia.', sakuraFan.id);
    const g2Id = Number(g2.lastInsertRowid);
    db.prepare('INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)').run(g2Id, sakuraFan.id, 'owner');
    db.prepare('INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)').run(g2Id, otaku.id, 'member');
    db.prepare('INSERT INTO group_messages (group_id, sender_id, content) VALUES (?, ?, ?)').run(
      g2Id,
      sakuraFan.id,
      'Who wins: Sage Mode Naruto vs Taka Sasuke? 👀'
    );

    const g3 = db
      .prepare(
        `INSERT INTO groups (character_id, name, description, is_public, invite_code, owner_id)
         VALUES (?, ?, ?, 0, 'SCOUTVIP', ?)`
      )
      .run(leviId, 'Levi Squad Inner Circle', 'Private invite-only group for Survey Corps lore deep dives.', admin.id);
    const g3Id = Number(g3.lastInsertRowid);
    db.prepare('INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)').run(g3Id, admin.id, 'owner');
    db.prepare('INSERT INTO group_messages (group_id, sender_id, content) VALUES (?, ?, ?)').run(
      g3Id,
      admin.id,
      'Invite code is SCOUTVIP — share with trusted Scouts only.'
    );
  }

  // 6. Seed Default Favourites for demo user
  const favCount = db.prepare('SELECT COUNT(*) as c FROM favourites WHERE user_id = ?').get(otaku.id).c;
  if (favCount === 0) {
    for (const slug of ['satoru-gojo', 'itachi-uchiha', 'levi-ackerman', 'goku']) {
      const cid = charIdBySlug.get(slug);
      if (cid) {
        db.prepare('INSERT OR IGNORE INTO favourites (user_id, character_id) VALUES (?, ?)').run(otaku.id, cid);
      }
    }
  }

  return {
    totalCharacters: db.prepare('SELECT COUNT(*) as c FROM characters').get().c,
    totalAnime: db.prepare('SELECT COUNT(*) as c FROM anime_series').get().c,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  seedDatabase()
    .then((res) => {
      console.log('AnimeVerse seed complete:', res);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
