import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  TrendingUp,
  Clock,
  Tv,
  Users,
  MessageCircle,
  ArrowRight,
  Flame,
  PlusCircle,
} from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import SearchBar from '../components/SearchBar.jsx';
import CharacterCard from '../components/CharacterCard.jsx';

export default function HomePage() {
  const [featured, setFeatured] = useState([]);
  const [trending, setTrending] = useState([]);
  const [recentChars, setRecentChars] = useState([]);
  const [animeList, setAnimeList] = useState([]);
  const [communities, setCommunities] = useState([]);
  const [discussions, setDiscussions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [featRes, trendRes, recRes, animeRes, commRes] = await Promise.all([
          apiFetch('/api/characters?featured=1&limit=4'),
          apiFetch('/api/characters?trending=1&limit=8'),
          apiFetch('/api/characters?sort=recent&limit=4'),
          apiFetch('/api/characters/anime'),
          apiFetch('/api/communities'),
        ]);
        if (!active) return;
        setFeatured(featRes.characters || []);
        setTrending(trendRes.characters || []);
        setRecentChars(recRes.characters || []);
        setAnimeList((animeRes.anime || []).slice(0, 6));
        setCommunities((commRes.communities || []).slice(0, 6));
        setDiscussions(commRes.recentDiscussions || []);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-14">
      {/* Hero Section */}
      <section className="relative glass-card rounded-3xl p-6 sm:p-12 overflow-hidden border border-purple-500/30">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-purple-600/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-sky-500/15 blur-3xl pointer-events-none" />

        <div className="relative max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/15 border border-purple-400/30 text-xs font-semibold text-purple-200">
            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
            The Ultimate Anime Encyclopedia, OC Creator &amp; Live Fandom Hub
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-tight">
            Discover Every Legend in <span className="neon-text">AnimeVerse</span>
          </h1>

          <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-2xl">
            Search canonical biographies, powers, and relationships across iconic universes, submit
            original anime characters for admin curation, debate in character communities, and chat
            in real time.
          </p>

          <SearchBar large />

          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <span className="text-slate-400">Try searching:</span>
            {['Satoru Gojo', 'Infinity', 'Naruto', 'Shinigami', 'Ackerman', 'Ultra Instinct'].map(
              (tag) => (
                <Link
                  key={tag}
                  to={`/explore?q=${encodeURIComponent(tag)}`}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-purple-500/25 border border-white/10 text-slate-200 transition"
                >
                  {tag}
                </Link>
              )
            )}
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/explore"
              className="btn-primary text-white text-sm font-semibold px-5 py-2.5 rounded-xl inline-flex items-center gap-2"
            >
              Explore All Characters
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/create"
              className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-sm font-semibold text-slate-100 inline-flex items-center gap-2 transition"
            >
              <PlusCircle className="w-4 h-4 text-sky-400" />
              Create Original Character
            </Link>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="glass-card rounded-2xl h-80 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* Featured Characters */}
          <section className="space-y-5">
            <SectionHeader
              icon={Sparkles}
              title="Featured Characters"
              subtitle="Spotlight icons defining anime history"
              linkTo="/explore"
              linkLabel="View all"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {featured.map((ch) => (
                <CharacterCard key={ch.id} character={ch} />
              ))}
            </div>
          </section>

          {/* Trending Characters */}
          <section className="space-y-5">
            <SectionHeader
              icon={TrendingUp}
              title="Trending Characters"
              subtitle="Most searched and favourited across AnimeVerse"
              linkTo="/explore?sort=popularity"
              linkLabel="Explore trending"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {trending.slice(0, 8).map((ch) => (
                <CharacterCard key={ch.id} character={ch} />
              ))}
            </div>
          </section>

          {/* Popular Anime */}
          <section className="space-y-5">
            <SectionHeader
              icon={Tv}
              title="Popular Anime"
              subtitle="Browse character rosters by franchise"
              linkTo="/anime"
              linkLabel="Anime Database"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {animeList.map((anime) => (
                <Link
                  key={anime.id}
                  to={`/explore?anime=${encodeURIComponent(anime.title)}`}
                  className="glass-card glass-card-hover rounded-2xl p-5 flex items-center gap-4"
                >
                  <img
                    src={anime.cover_image || anime.characters?.[0]?.image_url}
                    alt={anime.title}
                    className="w-20 h-24 rounded-xl object-cover object-top border border-white/10 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-white truncate">
                        {anime.title}
                      </h3>
                      <span className="text-xs text-amber-300 font-semibold flex items-center gap-1 shrink-0">
                        <Flame className="w-3.5 h-3.5" /> {anime.popularity_score}
                      </span>
                    </div>
                    <p className="text-xs text-purple-300 mt-0.5">{anime.genre}</p>
                    <p className="text-xs text-slate-400 mt-1.5 line-clamp-2">{anime.synopsis}</p>
                    <p className="text-xs text-sky-300 font-medium mt-2">
                      {anime.character_count} Characters →
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* Recently Added Characters */}
          <section className="space-y-5">
            <SectionHeader
              icon={Clock}
              title="Recently Added Characters"
              subtitle="Newest official entries and approved fan-made OCs"
              linkTo="/explore?sort=recent"
              linkLabel="See newest"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {recentChars.map((ch) => (
                <CharacterCard key={ch.id} character={ch} />
              ))}
            </div>
          </section>

          {/* Trending Communities & Recently Active Discussions */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-4">
              <SectionHeader
                icon={Users}
                title="Trending Communities"
                subtitle="Join character fandom hubs"
                linkTo="/communities"
                linkLabel="All communities"
              />
              <div className="space-y-3">
                {communities.map((cm) => (
                  <Link
                    key={cm.id}
                    to={`/communities/${cm.slug}`}
                    className="glass-card glass-card-hover rounded-2xl p-4 flex items-center gap-4"
                  >
                    <img
                      src={cm.image_url}
                      alt={cm.character_name}
                      className="w-14 h-14 rounded-xl object-cover object-top border border-purple-400/30 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-white truncate">{cm.name}</h3>
                      <p className="text-xs text-slate-400 truncate">{cm.anime_title}</p>
                    </div>
                    <div className="text-right text-xs text-slate-300 shrink-0">
                      <p className="font-semibold text-purple-300">{cm.post_count} posts</p>
                      <p className="text-slate-400">{cm.member_count} members</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <SectionHeader
                icon={MessageCircle}
                title="Recently Active Discussions"
                subtitle="Latest theories, debates & appreciation threads"
                linkTo="/communities"
                linkLabel="Join discussion"
              />
              <div className="space-y-3">
                {discussions.slice(0, 6).map((post) => (
                  <Link
                    key={post.id}
                    to={`/communities/${post.community_slug}`}
                    className="block glass-card glass-card-hover rounded-2xl p-4"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-200 border border-purple-400/30">
                        {post.tag}
                      </span>
                      <span className="text-xs text-sky-300 truncate">{post.community_name}</span>
                    </div>
                    <h4 className="font-semibold text-white text-sm line-clamp-1">{post.title}</h4>
                    <p className="text-xs text-slate-400 mt-1 line-clamp-2">{post.content}</p>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2.5">
                      <span>by @{post.author_username}</span>
                      <span>
                        {post.likes_count} likes · {post.comments_count} replies
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function SectionHeader({ icon: Icon, title, subtitle, linkTo, linkLabel }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div>
        <div className="flex items-center gap-2">
          <Icon className="w-5 h-5 text-purple-400" />
          <h2 className="font-display text-2xl font-bold text-white">{title}</h2>
        </div>
        {subtitle && <p className="text-sm text-slate-400 mt-0.5">{subtitle}</p>}
      </div>
      {linkTo && (
        <Link
          to={linkTo}
          className="text-sm font-medium text-sky-300 hover:text-sky-200 inline-flex items-center gap-1 shrink-0"
        >
          {linkLabel} <ArrowRight className="w-4 h-4" />
        </Link>
      )}
    </div>
  );
}
