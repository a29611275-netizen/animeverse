import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Tv, Flame, Users, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import CharacterCard from '../components/CharacterCard.jsx';

export default function AnimeDatabasePage() {
  const [series, setSeries] = useState([]);
  const [expanded, setExpanded] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/characters/anime')
      .then((res) => {
        const list = res.anime || [];
        setSeries(list);
        if (list[0]) setExpanded({ [list[0].slug]: true });
      })
      .finally(() => setLoading(false));
  }, []);

  const toggle = (slug) => setExpanded((prev) => ({ ...prev, [slug]: !prev[slug] }));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-purple-300 text-xs font-semibold uppercase tracking-wider">
          <Tv className="w-4 h-4" /> Encyclopedia Index
        </div>
        <h1 className="font-display text-3xl font-bold text-white">Anime Database</h1>
        <p className="text-sm text-slate-400 max-w-2xl">
          Browse iconic franchises and community-created universes. Expand any anime to inspect its
          verified character roster.
        </p>
      </div>

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="glass-card rounded-2xl h-36 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {series.map((anime) => {
            const isOpen = Boolean(expanded[anime.slug]);
            return (
              <div key={anime.slug} className="glass-card rounded-3xl overflow-hidden">
                <div
                  onClick={() => toggle(anime.slug)}
                  className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-5 cursor-pointer hover:bg-white/[0.02] transition"
                >
                  <img
                    src={anime.cover_image || anime.characters?.[0]?.image_url}
                    alt={anime.title}
                    className="w-24 h-28 rounded-2xl object-cover object-top border border-purple-400/30 shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-2xl font-bold text-white">{anime.title}</h2>
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-200 border border-purple-400/30">
                        {anime.genre}
                      </span>
                      {anime.studio && (
                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-white/5 text-slate-300 border border-white/10">
                          {anime.studio} · {anime.release_year}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-300 leading-relaxed">{anime.synopsis}</p>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 pt-1">
                      <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                        <Flame className="w-3.5 h-3.5" /> Popularity {anime.popularity_score}
                      </span>
                      <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
                        <Users className="w-3.5 h-3.5" /> {anime.character_count} Characters
                      </span>
                      <Link
                        to={`/explore?anime=${encodeURIComponent(anime.title)}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-purple-300 hover:text-purple-200 font-medium inline-flex items-center gap-1"
                      >
                        <Sparkles className="w-3.5 h-3.5" /> Filter in Explore →
                      </Link>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="self-start sm:self-center p-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300"
                    aria-label="Toggle character roster"
                  >
                    {isOpen ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                  </button>
                </div>

                {isOpen && (
                  <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-white/10">
                    {anime.characters.length === 0 ? (
                      <p className="text-sm text-slate-400 py-4">No characters added yet.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-4">
                        {anime.characters.map((ch) => (
                          <CharacterCard key={ch.id} character={ch} />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
