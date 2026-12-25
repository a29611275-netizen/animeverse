import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Flame, Sparkles, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function CharacterCard({ character, onFavouriteChange }) {
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();
  const [fav, setFav] = useState(Boolean(character.is_favourited));
  const [busy, setBusy] = useState(false);

  const toggleFav = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      openAuthModal('login');
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/characters/${character.id}/favourite`, {
        method: 'POST',
      });
      setFav(res.favourited);
      onFavouriteChange?.(character.id, res.favourited);
      showToast(
        res.favourited
          ? `Added ${character.name} to favourites`
          : `Removed ${character.name} from favourites`,
        'success',
        2200
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Link
      to={`/characters/${character.slug}`}
      className="group glass-card glass-card-hover rounded-2xl overflow-hidden flex flex-col"
    >
      <div className="relative aspect-[4/5] bg-slate-900/90 overflow-hidden">
        <img
          src={character.image_url}
          alt={character.name}
          loading="lazy"
          className="w-full h-full object-cover object-top transition duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090612] via-[#090612]/20 to-transparent" />

        {/* Top badges */}
        <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
          {character.is_official ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-purple-600/80 backdrop-blur-md text-white border border-purple-300/30">
              <ShieldCheck className="w-3 h-3 text-sky-300" />
              Official
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-sky-500/80 backdrop-blur-md text-white border border-sky-200/40">
              <Sparkles className="w-3 h-3" />
              Fan-Made OC
            </span>
          )}

          <button
            onClick={toggleFav}
            disabled={busy}
            aria-label={fav ? 'Remove from favourites' : 'Add to favourites'}
            className={`p-2 rounded-full backdrop-blur-md border transition ${
              fav
                ? 'bg-rose-500/85 border-rose-300/60 text-white shadow-lg shadow-rose-500/30'
                : 'bg-black/45 border-white/15 text-slate-200 hover:bg-rose-500/40 hover:text-white'
            }`}
          >
            <Heart className={`w-4 h-4 ${fav ? 'fill-current' : ''}`} />
          </button>
        </div>

        {/* Bottom overlay name & anime */}
        <div className="absolute bottom-3 left-3 right-3">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-white/10 backdrop-blur-md text-sky-200 border border-white/10 truncate">
              {character.anime_title}
            </span>
            <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-amber-300 shrink-0">
              <Flame className="w-3.5 h-3.5" />
              {character.popularity}
            </span>
          </div>
          <h3 className="font-display text-lg font-bold text-white leading-tight group-hover:text-purple-300 transition">
            {character.name}
          </h3>
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <p className="text-xs sm:text-sm text-slate-300 line-clamp-2 leading-relaxed">
          {character.short_description}
        </p>
        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-white/10">
          <span className="px-2 py-0.5 rounded bg-purple-500/15 text-purple-200 border border-purple-400/20">
            {character.role_type}
          </span>
          <span>{character.category}</span>
        </div>
      </div>
    </Link>
  );
}
