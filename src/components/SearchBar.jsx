import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Clock, Sparkles, ArrowRight, X } from 'lucide-react';
import { apiFetch } from '../lib/api.js';

export default function SearchBar({
  value = '',
  onChange,
  onSubmitSearch,
  placeholder = 'Search character, anime, ability, gender, or role...',
  large = false,
}) {
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [recent, setRecent] = useState([]);
  const wrapRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(async () => {
      try {
        const data = await apiFetch(
          `/api/characters/suggestions?q=${encodeURIComponent(query.trim())}`
        );
        setSuggestions(data.suggestions || []);
        setRecent(data.recent || []);
      } catch {
        // ignore suggestion errors
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query, open]);

  const handleInput = (val) => {
    setQuery(val);
    onChange?.(val);
  };

  const submit = (e) => {
    e.preventDefault();
    setOpen(false);
    if (onSubmitSearch) {
      onSubmitSearch(query.trim());
    } else {
      navigate(`/explore${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`);
    }
  };

  return (
    <div ref={wrapRef} className="relative w-full">
      <form onSubmit={submit} className="relative flex items-center">
        <Search
          className={`absolute left-4 text-purple-300 pointer-events-none ${
            large ? 'w-5 h-5' : 'w-4 h-4'
          }`}
        />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            handleInput(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className={`w-full rounded-2xl bg-[#110c22]/90 border border-purple-500/30 text-white placeholder-slate-400 focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-purple-500/30 transition ${
            large ? 'pl-12 pr-28 py-4 text-base' : 'pl-10 pr-24 py-2.5 text-sm'
          }`}
        />
        {query && (
          <button
            type="button"
            onClick={() => handleInput('')}
            className="absolute right-24 text-slate-400 hover:text-white p-1"
            aria-label="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <button
          type="submit"
          className={`absolute right-2 btn-primary text-white font-semibold rounded-xl flex items-center gap-1.5 ${
            large ? 'px-4 py-2.5 text-sm' : 'px-3 py-1.5 text-xs'
          }`}
        >
          Search
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </form>

      {open && (suggestions.length > 0 || recent.length > 0) && (
        <div className="absolute left-0 right-0 mt-2 glass-card rounded-2xl p-3 z-50 border border-purple-500/35 shadow-2xl max-h-96 overflow-y-auto">
          {suggestions.length > 0 && (
            <div className="mb-2">
              <p className="px-2 py-1 text-[11px] uppercase tracking-wider text-purple-300 font-semibold flex items-center gap-1.5">
                <Sparkles className="w-3 h-3" /> Matching Characters
              </p>
              <div className="space-y-1">
                {suggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      navigate(`/characters/${s.slug}`);
                    }}
                    className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-purple-500/15 text-left transition"
                  >
                    <img
                      src={s.image_url}
                      alt={s.name}
                      className="w-10 h-10 rounded-lg object-cover object-top border border-white/10"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{s.name}</p>
                      <p className="text-xs text-slate-400 truncate">
                        {s.anime_title} · {s.role_type}
                      </p>
                    </div>
                    {!s.is_official && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30">
                        OC
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {recent.length > 0 && (
            <div>
              <p className="px-2 py-1 text-[11px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1.5">
                <Clock className="w-3 h-3" /> Recently Searched
              </p>
              <div className="flex flex-wrap gap-1.5 px-2 pt-1">
                {recent.map((r, i) => (
                  <button
                    key={`${r.query}-${i}`}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      if (r.slug) {
                        navigate(`/characters/${r.slug}`);
                      } else {
                        handleInput(r.query);
                        if (onSubmitSearch) onSubmitSearch(r.query);
                        else navigate(`/explore?q=${encodeURIComponent(r.query)}`);
                      }
                    }}
                    className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-purple-500/20 border border-white/10 text-slate-200 transition"
                  >
                    {r.image_url && (
                      <img
                        src={r.image_url}
                        alt=""
                        className="w-4 h-4 rounded-full object-cover"
                      />
                    )}
                    <span>{r.name || r.query}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
