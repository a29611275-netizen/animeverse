import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import SearchBar from '../components/SearchBar.jsx';
import CharacterCard from '../components/CharacterCard.jsx';

export default function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [meta, setMeta] = useState({ animes: [], categories: [], roles: [], genders: [] });
  const [characters, setCharacters] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);

  const q = searchParams.get('q') || '';
  const anime = searchParams.get('anime') || 'all';
  const category = searchParams.get('category') || 'all';
  const role = searchParams.get('role') || 'all';
  const gender = searchParams.get('gender') || 'all';
  const origin = searchParams.get('origin') || 'all';
  const sort = searchParams.get('sort') || 'popularity';
  const page = Number(searchParams.get('page') || 1);

  useEffect(() => {
    apiFetch('/api/characters/filters/meta')
      .then(setMeta)
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (anime !== 'all') params.set('anime', anime);
    if (category !== 'all') params.set('category', category);
    if (role !== 'all') params.set('role', role);
    if (gender !== 'all') params.set('gender', gender);
    if (origin !== 'all') params.set('origin', origin);
    params.set('sort', sort);
    params.set('page', String(page));
    params.set('limit', '12');

    apiFetch(`/api/characters?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setCharacters(res.characters || []);
        setPagination(res.pagination || { page: 1, totalPages: 1, total: 0 });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [q, anime, category, role, gender, origin, sort, page]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'all') next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const resetAll = () => setSearchParams({});

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-white">Explore Characters</h1>
        <p className="text-sm text-slate-400">
          Search by character name, anime title, gender, abilities, skills, or role.
        </p>
      </div>

      <SearchBar
        value={q}
        onSubmitSearch={(val) => updateParam('q', val)}
        placeholder="Search by name, anime, ability (e.g. Domain Expansion), gender, or role..."
      />

      {/* Filter Bar */}
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5" /> Filters &amp; Sorting
          </span>
          <button
            onClick={resetAll}
            className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <SelectFilter
            label="Anime"
            value={anime}
            onChange={(v) => updateParam('anime', v)}
            options={meta.animes.map((a) => ({
              value: a.anime_title,
              label: `${a.anime_title} (${a.count})`,
            }))}
          />
          <SelectFilter
            label="Category"
            value={category}
            onChange={(v) => updateParam('category', v)}
            options={meta.categories.map((c) => ({ value: c, label: c }))}
          />
          <SelectFilter
            label="Role"
            value={role}
            onChange={(v) => updateParam('role', v)}
            options={meta.roles.map((r) => ({ value: r, label: r }))}
          />
          <SelectFilter
            label="Gender"
            value={gender}
            onChange={(v) => updateParam('gender', v)}
            options={meta.genders.map((g) => ({ value: g, label: g }))}
          />
          <SelectFilter
            label="Origin"
            value={origin}
            onChange={(v) => updateParam('origin', v)}
            options={[
              { value: 'official', label: 'Official Canon' },
              { value: 'original', label: 'Fan-Made OC' },
            ]}
          />
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Sort By</label>
            <select
              value={sort}
              onChange={(e) => updateParam('sort', e.target.value)}
              className="w-full rounded-xl bg-[#0e091b] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-400"
            >
              <option value="popularity">Popularity</option>
              <option value="recent">Recently Added</option>
              <option value="name">Alphabetical (A–Z)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results summary */}
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>
          Showing <strong className="text-white">{characters.length}</strong> of{' '}
          <strong className="text-white">{pagination.total}</strong> characters
        </span>
        <span>
          Page {pagination.page} of {pagination.totalPages}
        </span>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="glass-card rounded-2xl h-80 animate-pulse" />
          ))}
        </div>
      ) : characters.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center space-y-3">
          <p className="text-lg font-semibold text-white">No characters matched your search</p>
          <p className="text-sm text-slate-400">
            Try clearing a filter or searching by another anime or ability keyword.
          </p>
          <button onClick={resetAll} className="btn-primary px-4 py-2 rounded-xl text-sm text-white">
            Clear All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {characters.map((ch) => (
            <CharacterCard key={ch.id} character={ch} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-4">
          <button
            disabled={page <= 1}
            onClick={() => updateParam('page', String(page - 1))}
            className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm text-slate-200 disabled:opacity-40 hover:bg-white/10 transition flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" /> Prev
          </button>
          {Array.from({ length: pagination.totalPages }).map((_, idx) => {
            const pNum = idx + 1;
            return (
              <button
                key={pNum}
                onClick={() => updateParam('page', String(pNum))}
                className={`w-9 h-9 rounded-xl text-sm font-semibold transition ${
                  pNum === page
                    ? 'btn-primary text-white'
                    : 'bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                {pNum}
              </button>
            );
          })}
          <button
            disabled={page >= pagination.totalPages}
            onClick={() => updateParam('page', String(page + 1))}
            className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm text-slate-200 disabled:opacity-40 hover:bg-white/10 transition flex items-center gap-1"
          >
            Next <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

function SelectFilter({ label, value, onChange, options }) {
  return (
    <div>
      <label className="block text-[11px] text-slate-400 mb-1">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl bg-[#0e091b] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-400"
      >
        <option value="all">All</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
