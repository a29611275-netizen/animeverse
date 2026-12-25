import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  User,
  Heart,
  Sparkles,
  Users,
  MessageSquare,
  FileText,
  Edit3,
  Upload,
  Ban,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch, uploadImageFile } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import CharacterCard from '../components/CharacterCard.jsx';

export default function ProfilePage() {
  const { username } = useParams(); // if present, viewing public profile
  const isPublicView = Boolean(username);

  const { user, setUser, openAuthModal } = useAuth();
  const { showToast } = useToast();

  const [dashboard, setDashboard] = useState(null);
  const [publicData, setPublicData] = useState(null);
  const [tab, setTab] = useState('favourites');
  const [loading, setLoading] = useState(true);

  const [editing, setEditing] = useState(false);
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      if (isPublicView) {
        const res = await apiFetch(`/api/users/${username}`);
        setPublicData(res);
      } else if (user) {
        const res = await apiFetch('/api/users/me/dashboard');
        setDashboard(res);
        setEditUsername(res.user.username);
        setEditBio(res.user.bio || '');
        setEditAvatar(res.user.avatar_url || '');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [username, user?.id]);

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file);
      setEditAvatar(url);
      showToast('Avatar uploaded! Click Save Changes.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: { username: editUsername, bio: editBio, avatar_url: editAvatar },
      });
      setUser(res.user);
      setEditing(false);
      await loadData();
      showToast('Profile updated!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUnblock = async (targetId) => {
    try {
      await apiFetch(`/api/users/${targetId}/block`, { method: 'POST' });
      await loadData();
      showToast('User unblocked.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (!isPublicView && !user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <User className="w-12 h-12 text-purple-400 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-white">Sign in to view your Profile</h1>
        <p className="text-sm text-slate-400">
          Manage your favourite characters, custom OC submissions, joined communities, and group chats.
        </p>
        <button
          onClick={() => openAuthModal('login')}
          className="btn-primary px-6 py-2.5 rounded-xl text-sm font-semibold text-white"
        >
          Sign In / Sign Up
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="glass-card rounded-3xl h-72 animate-pulse" />
      </div>
    );
  }

  if (isPublicView) {
    if (!publicData) {
      return <div className="max-w-3xl mx-auto px-4 py-16 text-center text-white">User not found.</div>;
    }
    const pUser = publicData.user;
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <div className="glass-card rounded-3xl p-6 sm:p-8 flex items-center gap-6">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-purple-500 to-sky-400 flex items-center justify-center text-2xl font-bold overflow-hidden shrink-0">
            {pUser.avatar_url ? (
              <img src={pUser.avatar_url} alt={pUser.username} className="w-full h-full object-cover" />
            ) : (
              pUser.username[0]?.toUpperCase()
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-white">@{pUser.username}</h1>
              {pUser.role === 'admin' && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30">
                  Admin
                </span>
              )}
            </div>
            <p className="text-sm text-slate-300 mt-1">{pUser.bio || 'AnimeVerse member'}</p>
          </div>
        </div>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold text-white">Favourite Characters</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {publicData.favourites.map((c) => (
              <Link key={c.id} to={`/characters/${c.slug}`} className="glass-card glass-card-hover rounded-2xl p-3 flex items-center gap-3">
                <img src={c.image_url} alt={c.name} className="w-12 h-14 rounded-lg object-cover object-top" />
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-white truncate">{c.name}</p>
                  <p className="text-xs text-slate-400 truncate">{c.anime_title}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {publicData.approvedCreations.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-display text-xl font-bold text-white">Created Original Characters</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {publicData.approvedCreations.map((c) => (
                <Link key={c.id} to={`/characters/${c.slug}`} className="glass-card glass-card-hover rounded-2xl p-4 flex items-center gap-3">
                  <img src={c.image_url} alt={c.name} className="w-14 h-16 rounded-xl object-cover" />
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{c.name}</p>
                    <p className="text-xs text-sky-300 truncate">{c.anime_title}</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  const d = dashboard;
  const tabs = [
    { id: 'favourites', label: `Favourites (${d.favourites.length})`, icon: Heart },
    { id: 'submissions', label: `OC Submissions (${d.submissions.length})`, icon: Sparkles },
    { id: 'communities', label: `Communities (${d.communities.length})`, icon: Users },
    { id: 'groups', label: `Group Chats (${d.groups.length})`, icon: MessageSquare },
    { id: 'posts', label: `My Posts (${d.posts.length})`, icon: FileText },
    { id: 'blocked', label: `Blocked (${d.blockedUsers.length})`, icon: Ban },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Profile Banner */}
      <div className="glass-card rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 border border-purple-500/30">
        <div className="flex items-center gap-5">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-purple-500 to-sky-400 flex items-center justify-center text-3xl font-bold overflow-hidden border border-white/20 shrink-0">
            {d.user.avatar_url ? (
              <img src={d.user.avatar_url} alt={d.user.username} className="w-full h-full object-cover" />
            ) : (
              d.user.username[0]?.toUpperCase()
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                @{d.user.username}
              </h1>
              {d.user.role === 'admin' && (
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30">
                  <ShieldCheck className="w-3.5 h-3.5" /> Admin
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">{d.user.email}</p>
            <p className="text-sm text-slate-200 mt-2 max-w-xl">
              {d.user.bio || 'No bio added yet. Click Edit Profile to customize!'}
            </p>
          </div>
        </div>

        <button
          onClick={() => setEditing((v) => !v)}
          className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-purple-500/20 border border-white/15 text-sm font-semibold text-white inline-flex items-center gap-2 self-start sm:self-center transition"
        >
          <Edit3 className="w-4 h-4 text-purple-300" />
          {editing ? 'Close Editor' : 'Edit Profile'}
        </button>
      </div>

      {/* Edit Profile Panel */}
      {editing && (
        <form onSubmit={handleSaveProfile} className="glass-card rounded-2xl p-6 space-y-4 max-w-2xl">
          <h2 className="font-display text-lg font-bold text-white">Edit Profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Username</label>
              <input
                type="text"
                required
                value={editUsername}
                onChange={(e) => setEditUsername(e.target.value)}
                className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Profile Picture</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={editAvatar}
                  onChange={(e) => setEditAvatar(e.target.value)}
                  placeholder="Avatar URL"
                  className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
                />
                <label className="cursor-pointer px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-sky-300 inline-flex items-center gap-1">
                  <Upload className="w-3.5 h-3.5" /> Upload
                  <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
                </label>
              </div>
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Bio</label>
            <textarea
              rows={3}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="btn-primary px-5 py-2 rounded-xl text-sm font-semibold text-white"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium border transition ${
              tab === id
                ? 'bg-purple-500/25 border-purple-400 text-white'
                : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'favourites' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {d.favourites.length === 0 ? (
            <p className="text-sm text-slate-400 col-span-full">No favourite characters yet.</p>
          ) : (
            d.favourites.map((ch) => (
              <CharacterCard
                key={ch.id}
                character={ch}
                onFavouriteChange={() => loadData()}
              />
            ))
          )}
        </div>
      )}

      {tab === 'submissions' && (
        <div className="space-y-3">
          {d.submissions.length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-sm text-slate-400">
              You haven’t submitted any original characters yet.{' '}
              <Link to="/create" className="text-sky-300 underline">
                Create one now →
              </Link>
            </div>
          ) : (
            d.submissions.map((oc) => (
              <div key={oc.id} className="glass-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                <img src={oc.image_url} alt={oc.name} className="w-16 h-20 rounded-xl object-cover" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-white">{oc.name}</h3>
                    <span
                      className={`text-[11px] uppercase font-semibold px-2.5 py-0.5 rounded-full border ${
                        oc.status === 'approved'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
                          : oc.status === 'pending'
                            ? 'bg-amber-500/20 text-amber-300 border-amber-400/30'
                            : 'bg-rose-500/20 text-rose-300 border-rose-400/30'
                      }`}
                    >
                      {oc.status}
                    </span>
                  </div>
                  <p className="text-xs text-purple-300">{oc.anime_title}</p>
                  <p className="text-xs text-slate-400 mt-1 line-clamp-2">{oc.short_description}</p>
                  {oc.admin_notes && (
                    <p className="text-xs text-sky-300 mt-1">Admin note: {oc.admin_notes}</p>
                  )}
                </div>
                {oc.status === 'approved' && (
                  <Link
                    to={`/characters/${oc.slug}`}
                    className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold text-white shrink-0"
                  >
                    View Page
                  </Link>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'communities' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {d.communities.length === 0 ? (
            <p className="text-sm text-slate-400">You haven’t joined any communities yet.</p>
          ) : (
            d.communities.map((cm) => (
              <Link
                key={cm.id}
                to={`/communities/${cm.slug}`}
                className="glass-card glass-card-hover rounded-2xl p-4 flex items-center gap-3"
              >
                <img src={cm.character_image} alt="" className="w-14 h-16 rounded-xl object-cover" />
                <div>
                  <h3 className="font-semibold text-white">{cm.name}</h3>
                  <p className="text-xs text-slate-400">{cm.member_count} members</p>
                </div>
              </Link>
            ))
          )}
        </div>
      )}

      {tab === 'groups' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {d.groups.length === 0 ? (
            <p className="text-sm text-slate-400">You haven’t joined any group chats yet.</p>
          ) : (
            d.groups.map((g) => (
              <Link
                key={g.id}
                to="/chats"
                className="glass-card glass-card-hover rounded-2xl p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-white">{g.name}</h3>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-purple-500/20 text-purple-200">
                    {g.my_role}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Invite code: <code className="text-sky-300">{g.invite_code}</code> · {g.member_count} members
                </p>
              </Link>
            ))
          )}
        </div>
      )}

      {tab === 'posts' && (
        <div className="space-y-3">
          {d.posts.length === 0 ? (
            <p className="text-sm text-slate-400">No community posts yet.</p>
          ) : (
            d.posts.map((p) => (
              <Link
                key={p.id}
                to={`/communities/${p.community_slug}`}
                className="block glass-card glass-card-hover rounded-2xl p-4"
              >
                <div className="flex items-center justify-between text-xs text-sky-300 mb-1">
                  <span>{p.community_name}</span>
                  <span>{p.comments_count} replies</span>
                </div>
                <h3 className="font-semibold text-white">{p.title}</h3>
                <p className="text-xs text-slate-400 mt-1 line-clamp-2">{p.content}</p>
              </Link>
            ))
          )}
        </div>
      )}

      {tab === 'blocked' && (
        <div className="space-y-2.5 max-w-lg">
          {d.blockedUsers.length === 0 ? (
            <p className="text-sm text-slate-400">No blocked users.</p>
          ) : (
            d.blockedUsers.map((b) => (
              <div key={b.id} className="glass-card rounded-xl p-3 flex items-center justify-between">
                <span className="text-sm text-white">@{b.username}</span>
                <button
                  onClick={() => handleUnblock(b.id)}
                  className="text-xs px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200"
                >
                  Unblock
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
