import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Heart,
  Share2,
  Users,
  MessageSquare,
  Sparkles,
  ShieldCheck,
  Zap,
  Swords,
  BookOpen,
  Quote,
  Lightbulb,
  HeartHandshake,
  Flame,
  ArrowLeft,
  Flag,
} from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function CharacterProfilePage() {
  const { slug } = useParams();
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiFetch(`/api/characters/${slug}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const toggleFav = async () => {
    if (!user) return openAuthModal('login');
    try {
      const res = await apiFetch(`/api/characters/${data.character.id}/favourite`, {
        method: 'POST',
      });
      setData((prev) => ({
        ...prev,
        character: {
          ...prev.character,
          is_favourited: res.favourited,
          favourites_count: res.favourites_count,
        },
      }));
      showToast(res.favourited ? 'Added to favourites' : 'Removed from favourites', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: data.character.name, url });
      } else {
        await navigator.clipboard.writeText(url);
        showToast('Character profile link copied to clipboard!', 'success');
      }
    } catch {
      showToast('Link ready to share from your address bar.', 'info');
    }
  };

  const handleReport = async () => {
    if (!user) return openAuthModal('login');
    try {
      await apiFetch('/api/users/reports', {
        method: 'POST',
        body: {
          target_type: 'character',
          target_id: data.character.id,
          reason: 'Reported from character wiki page for moderator review.',
        },
      });
      showToast('Report submitted to moderators.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <div className="glass-card rounded-3xl h-96 animate-pulse" />
      </div>
    );
  }

  if (error || !data?.character) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">{error || 'Character not found'}</h1>
        <Link to="/explore" className="btn-primary inline-block px-5 py-2.5 rounded-xl text-sm text-white">
          Back to Explore
        </Link>
      </div>
    );
  }

  const { character: ch, community, relatedGroups } = data;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <Link
        to="/explore"
        className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white transition"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Explore Characters
      </Link>

      {/* Hero Profile Header */}
      <div className="glass-card rounded-3xl p-6 sm:p-8 border border-purple-500/30">
        <div className="flex flex-col md:flex-row gap-8">
          {/* Portrait */}
          <div className="w-full md:w-72 shrink-0">
            <div className="relative rounded-2xl overflow-hidden border border-purple-400/30 aspect-[4/5] bg-slate-950 shadow-2xl shadow-purple-900/30">
              <img
                src={ch.image_url}
                alt={ch.name}
                className="w-full h-full object-cover object-top"
              />
              <div className="absolute top-3 left-3">
                {ch.is_official ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-full bg-purple-600/85 text-white border border-purple-300/30 backdrop-blur-md">
                    <ShieldCheck className="w-3.5 h-3.5 text-sky-300" /> Official Character
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-full bg-sky-500/85 text-white border border-sky-200/40 backdrop-blur-md">
                    <Sparkles className="w-3.5 h-3.5" /> Original Fan-Made OC
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Summary & Vitals */}
          <div className="flex-1 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <Link
                  to={`/explore?anime=${encodeURIComponent(ch.anime_title)}`}
                  className="text-xs font-semibold uppercase tracking-wider text-sky-300 hover:text-sky-200"
                >
                  {ch.anime_title}
                </Link>
                <h1 className="font-display text-3xl sm:text-5xl font-bold text-white mt-1">
                  {ch.name}
                </h1>
                {!ch.is_official && ch.creator_username && (
                  <p className="text-xs text-slate-400 mt-1">
                    Original Character created by{' '}
                    <Link to={`/u/${ch.creator_username}`} className="text-purple-300 hover:underline">
                      @{ch.creator_username}
                    </Link>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={toggleFav}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition ${
                    ch.is_favourited
                      ? 'bg-rose-500/85 border-rose-300/60 text-white'
                      : 'bg-white/5 hover:bg-rose-500/20 border-white/15 text-slate-200'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${ch.is_favourited ? 'fill-current' : ''}`} />
                  {ch.is_favourited ? 'Favourited' : 'Favourite'} ({ch.favourites_count ?? 0})
                </button>
                <button
                  onClick={handleShare}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 transition"
                >
                  <Share2 className="w-4 h-4" /> Share
                </button>
                <button
                  onClick={handleReport}
                  className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/15 border border-white/10 text-slate-400 hover:text-rose-300 transition"
                  title="Report character entry"
                >
                  <Flag className="w-4 h-4" />
                </button>
              </div>
            </div>

            <p className="text-slate-200 text-base leading-relaxed">{ch.full_biography}</p>

            {/* Vitals Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
              <Vital label="Anime" value={ch.anime_title} />
              <Vital label="Age" value={ch.age || 'Unknown'} />
              <Vital label="Gender" value={ch.gender || 'Unknown'} />
              <Vital label="Birthday" value={ch.birthday || 'Unknown'} />
              <Vital label="Role" value={ch.role_type} />
              <Vital
                label="Popularity"
                value={
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Flame className="w-4 h-4" /> {ch.popularity} / 100
                  </span>
                }
              />
            </div>

            {/* Community & Chat CTAs */}
            <div className="flex flex-wrap gap-3 pt-2">
              {community && (
                <Link
                  to={`/communities/${community.slug}`}
                  className="btn-primary text-white text-sm font-semibold px-5 py-2.5 rounded-xl inline-flex items-center gap-2"
                >
                  <Users className="w-4 h-4" />
                  Join {ch.name} Community ({community.post_count} posts)
                </Link>
              )}
              <Link
                to={`/chats?character=${ch.id}`}
                className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-purple-500/20 border border-purple-400/30 text-sm font-semibold text-purple-200 inline-flex items-center gap-2 transition"
              >
                <MessageSquare className="w-4 h-4 text-sky-400" />
                Group Chats ({relatedGroups?.length || 0})
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Wiki Details Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {ch.personality && (
            <WikiSection icon={Sparkles} title="Personality">
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">{ch.personality}</p>
            </WikiSection>
          )}

          {ch.appearance && (
            <WikiSection icon={BookOpen} title="Appearance">
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">{ch.appearance}</p>
            </WikiSection>
          )}

          {ch.backstory && (
            <WikiSection icon={BookOpen} title="Backstory">
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">{ch.backstory}</p>
            </WikiSection>
          )}

          {ch.relationships?.length > 0 && (
            <WikiSection icon={HeartHandshake} title="Relationships">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ch.relationships.map((rel, idx) => (
                  <div key={idx} className="rounded-xl bg-white/[0.04] border border-white/10 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white text-sm">{rel.name}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-purple-500/20 text-purple-200">
                        {rel.relation}
                      </span>
                    </div>
                    {rel.note && <p className="text-xs text-slate-400 mt-1.5">{rel.note}</p>}
                  </div>
                ))}
              </div>
            </WikiSection>
          )}
        </div>

        {/* Right Sidebar: Powers, Skills, Facts, Quotes */}
        <div className="space-y-6">
          {ch.powers_abilities?.length > 0 && (
            <WikiSection icon={Zap} title="Powers & Abilities">
              <div className="flex flex-wrap gap-2">
                {ch.powers_abilities.map((pow, idx) => (
                  <span
                    key={idx}
                    className="text-xs px-3 py-1.5 rounded-xl bg-purple-500/15 text-purple-200 border border-purple-400/30"
                  >
                    {pow}
                  </span>
                ))}
              </div>
            </WikiSection>
          )}

          {ch.skills?.length > 0 && (
            <WikiSection icon={Swords} title="Combat & Tactical Skills">
              <ul className="space-y-2 text-sm text-slate-300">
                {ch.skills.map((sk, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-sky-400 mt-1">•</span>
                    <span>{sk}</span>
                  </li>
                ))}
              </ul>
            </WikiSection>
          )}

          {ch.interesting_facts?.length > 0 && (
            <WikiSection icon={Lightbulb} title="Interesting Facts">
              <ul className="space-y-2.5 text-xs sm:text-sm text-slate-300">
                {ch.interesting_facts.map((fact, idx) => (
                  <li key={idx} className="rounded-xl bg-white/[0.03] border border-white/10 p-3">
                    {fact}
                  </li>
                ))}
              </ul>
            </WikiSection>
          )}

          {ch.quotes?.length > 0 && (
            <WikiSection icon={Quote} title="Notable Quotes">
              <div className="space-y-3">
                {ch.quotes.map((q, idx) => (
                  <blockquote
                    key={idx}
                    className="italic text-sm text-purple-100 border-l-2 border-purple-400 pl-3 py-1"
                  >
                    {q}
                  </blockquote>
                ))}
              </div>
            </WikiSection>
          )}
        </div>
      </div>
    </div>
  );
}

function Vital({ label, value }) {
  return (
    <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2.5">
      <p className="text-[11px] uppercase tracking-wider text-slate-400">{label}</p>
      <div className="text-sm font-semibold text-white mt-0.5 truncate">{value}</div>
    </div>
  );
}

function WikiSection({ icon: Icon, title, children }) {
  return (
    <section className="glass-card rounded-2xl p-5 sm:p-6 space-y-3">
      <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
        <Icon className="w-5 h-5 text-purple-400" />
        {title}
      </h2>
      {children}
    </section>
  );
}
