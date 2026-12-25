import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, MessageSquare, Search, ArrowRight, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api.js';

export default function CommunitiesPage() {
  const [query, setQuery] = useState('');
  const [communities, setCommunities] = useState([]);
  const [discussions, setDiscussions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      apiFetch(`/api/communities?q=${encodeURIComponent(query.trim())}`)
        .then((res) => {
          if (!active) return;
          setCommunities(res.communities || []);
          setDiscussions(res.recentDiscussions || []);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [query]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
            <Users className="w-4 h-4" /> Fandom Hubs
          </div>
          <h1 className="font-display text-3xl font-bold text-white">Character Communities</h1>
          <p className="text-sm text-slate-400">
            Every approved character has a dedicated hub for theories, power scaling, and lore debates.
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-purple-300 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter communities..."
            className="w-full rounded-xl bg-white/5 border border-white/10 pl-10 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-400"
          />
        </div>
      </div>

      {/* Recent Discussions Strip */}
      {discussions.length > 0 && !query && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-sky-400" /> Latest Threads Across AnimeVerse
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {discussions.slice(0, 4).map((post) => (
              <Link
                key={post.id}
                to={`/communities/${post.community_slug}`}
                className="glass-card glass-card-hover rounded-2xl p-4 flex flex-col justify-between gap-2"
              >
                <div>
                  <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-purple-500/20 text-purple-200 border border-purple-400/30">
                    {post.tag}
                  </span>
                  <h3 className="font-semibold text-white text-sm mt-2 line-clamp-2">{post.title}</h3>
                </div>
                <div className="text-xs text-slate-400 flex items-center justify-between pt-2 border-t border-white/10">
                  <span className="truncate text-sky-300">{post.character_name}</span>
                  <span className="shrink-0">{post.comments_count} replies</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Communities Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="glass-card rounded-2xl h-36 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {communities.map((cm) => (
            <Link
              key={cm.id}
              to={`/communities/${cm.slug}`}
              className="glass-card glass-card-hover rounded-2xl p-5 flex items-start gap-4"
            >
              <img
                src={cm.image_url}
                alt={cm.character_name}
                className="w-16 h-20 rounded-xl object-cover object-top border border-purple-400/30 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="font-display font-bold text-white truncate">{cm.name}</h3>
                  {!cm.is_official && (
                    <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" title="OC Community" />
                  )}
                </div>
                <p className="text-xs text-purple-300">{cm.anime_title}</p>
                <p className="text-xs text-slate-400 mt-1.5 line-clamp-2">{cm.description}</p>
                <div className="flex items-center justify-between text-xs text-slate-300 mt-3 pt-2 border-t border-white/10">
                  <span>{cm.member_count} members · {cm.post_count} posts</span>
                  <ArrowRight className="w-4 h-4 text-sky-400" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
