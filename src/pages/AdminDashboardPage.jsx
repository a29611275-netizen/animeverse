import React, { useEffect, useState } from 'react';
import {
  ShieldAlert,
  CheckCircle,
  XCircle,
  Edit3,
  Plus,
  Trash2,
  Users,
  MessageSquare,
  Flag,
  Sparkles,
  BarChart3,
  Upload,
} from 'lucide-react';
import { apiFetch, uploadImageFile } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState('submissions');
  const [stats, setStats] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [characters, setCharacters] = useState([]);
  const [users, setUsers] = useState([]);
  const [reports, setReports] = useState([]);
  const [groups, setGroups] = useState([]);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [editingSub, setEditingSub] = useState(null);
  const [editingChar, setEditingChar] = useState(null);
  const [newCharOpen, setNewCharOpen] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [st, sub, ch, usr, rep, grp, pst] = await Promise.all([
        apiFetch('/api/admin/stats'),
        apiFetch('/api/admin/submissions'),
        apiFetch('/api/characters?limit=50'),
        apiFetch('/api/admin/users'),
        apiFetch('/api/admin/reports'),
        apiFetch('/api/admin/groups'),
        apiFetch('/api/admin/posts'),
      ]);
      setStats(st.stats);
      setSubmissions(sub.submissions || []);
      setCharacters(ch.characters || []);
      setUsers(usr.users || []);
      setReports(rep.reports || []);
      setGroups(grp.groups || []);
      setPosts(pst.posts || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') loadAll();
    else setLoading(false);
  }, [user?.id, user?.role]);

  if (authLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="glass-card rounded-2xl h-64 animate-pulse" />
      </div>
    );
  }

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-3">
        <ShieldAlert className="w-12 h-12 text-rose-400 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-white">403 — Admin Access Only</h1>
        <p className="text-sm text-slate-400">
          This control center is protected by server-side role-based access control.
        </p>
      </div>
    );
  }

  const reviewSubmission = async (id, action, notes = '', edits = null) => {
    try {
      await apiFetch(`/api/admin/submissions/${id}/review`, {
        method: 'POST',
        body: { action, admin_notes: notes, edits },
      });
      setEditingSub(null);
      await loadAll();
      showToast(`Submission ${action === 'approve' ? 'approved & published' : 'rejected'}.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const updateUser = async (id, patch) => {
    try {
      await apiFetch(`/api/admin/users/${id}`, { method: 'PATCH', body: patch });
      await loadAll();
      showToast('User updated.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const resolveReport = async (id, status, deleteTarget = false) => {
    try {
      await apiFetch(`/api/admin/reports/${id}`, {
        method: 'PATCH',
        body: { status, deleteTarget },
      });
      await loadAll();
      showToast('Report handled.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const deleteGroup = async (id) => {
    try {
      await apiFetch(`/api/admin/groups/${id}`, { method: 'DELETE' });
      await loadAll();
      showToast('Group deleted.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const deletePost = async (id) => {
    try {
      await apiFetch(`/api/admin/posts/${id}`, { method: 'DELETE' });
      await loadAll();
      showToast('Post removed.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const deleteCharacter = async (id) => {
    try {
      await apiFetch(`/api/admin/characters/${id}`, { method: 'DELETE' });
      await loadAll();
      showToast('Character removed.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const tabs = [
    { id: 'submissions', label: `OC Queue (${stats?.pendingSubmissions ?? 0} pending)`, icon: Sparkles },
    { id: 'characters', label: `Characters (${characters.length})`, icon: BarChart3 },
    { id: 'reports', label: `Reports (${stats?.openReports ?? 0} open)`, icon: Flag },
    { id: 'posts', label: `Discussions (${posts.length})`, icon: MessageSquare },
    { id: 'groups', label: `Groups (${groups.length})`, icon: Users },
    { id: 'users', label: `Users (${users.length})`, icon: ShieldAlert },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4" /> Server-Verified RBAC Control Center
          </div>
          <h1 className="font-display text-3xl font-bold text-white">Admin Dashboard</h1>
        </div>
        <button
          onClick={() => setNewCharOpen(true)}
          className="btn-primary px-4 py-2.5 rounded-xl text-sm font-semibold text-white inline-flex items-center gap-1.5 self-start"
        >
          <Plus className="w-4 h-4" /> Add Official Character
        </button>
      </div>

      {/* Platform Stats */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
          <StatCard label="Total Users" value={stats.totalUsers} sub={`${stats.activeUsers} active`} />
          <StatCard label="Official Characters" value={stats.officialCharacters} sub={`${stats.approvedOCs} OCs live`} />
          <StatCard label="Pending OCs" value={stats.pendingSubmissions} highlight />
          <StatCard label="Posts & Comments" value={stats.totalPosts + stats.totalComments} sub={`${stats.totalGroups} groups`} />
          <StatCard label="Open Reports" value={stats.openReports} highlight={stats.openReports > 0} />
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
              tab === id
                ? 'bg-purple-500/25 border-purple-400 text-white'
                : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="glass-card rounded-2xl h-56 animate-pulse" />
      ) : (
        <>
          {/* OC Submissions Tab */}
          {tab === 'submissions' && (
            <div className="space-y-3">
              {submissions.length === 0 ? (
                <p className="text-sm text-slate-400">No OC submissions yet.</p>
              ) : (
                submissions.map((sub) => (
                  <div key={sub.id} className="glass-card rounded-2xl p-5 flex flex-col md:flex-row gap-4">
                    <img
                      src={sub.image_url}
                      alt={sub.name}
                      className="w-24 h-28 rounded-xl object-cover shrink-0 border border-white/10"
                    />
                    <div className="flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-lg font-bold text-white">{sub.name}</h3>
                        <span
                          className={`text-[11px] uppercase px-2 py-0.5 rounded-full border ${
                            sub.status === 'pending'
                              ? 'bg-amber-500/20 text-amber-300 border-amber-400/30'
                              : sub.status === 'approved'
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
                                : 'bg-rose-500/20 text-rose-300 border-rose-400/30'
                          }`}
                        >
                          {sub.status}
                        </span>
                        <span className="text-xs text-slate-400">by @{sub.creator_username}</span>
                      </div>
                      <p className="text-xs text-sky-300">{sub.anime_title}</p>
                      <p className="text-sm text-slate-300">{sub.full_biography}</p>
                    </div>
                    <div className="flex md:flex-col gap-2 shrink-0">
                      <button
                        onClick={() => reviewSubmission(sub.id, 'approve', 'Approved by AnimeVerse Admin')}
                        className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-semibold text-emerald-200 inline-flex items-center gap-1"
                      >
                        <CheckCircle className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        onClick={() => setEditingSub(sub)}
                        className="px-3 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-xs font-semibold text-sky-200 inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit &amp; Approve
                      </button>
                      <button
                        onClick={() => reviewSubmission(sub.id, 'reject', 'Needs more detail or violates guidelines')}
                        className="px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-xs font-semibold text-rose-200 inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Characters Tab */}
          {tab === 'characters' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {characters.map((ch) => (
                <div key={ch.id} className="glass-card rounded-2xl p-4 flex items-center gap-4">
                  <img src={ch.image_url} alt={ch.name} className="w-16 h-20 rounded-xl object-cover object-top shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-white truncate">{ch.name}</h3>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-white/10 text-slate-300">
                        {ch.is_official ? 'Official' : 'OC'}
                      </span>
                    </div>
                    <p className="text-xs text-purple-300 truncate">{ch.anime_title}</p>
                    <p className="text-xs text-slate-400">Popularity: {ch.popularity}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => setEditingChar(ch)}
                      className="p-2 rounded-xl bg-white/5 hover:bg-sky-500/20 text-sky-300 border border-white/10"
                      title="Edit character"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => deleteCharacter(ch.id)}
                      className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-rose-300 border border-white/10"
                      title="Delete character"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Reports Tab */}
          {tab === 'reports' && (
            <div className="space-y-3">
              {reports.length === 0 ? (
                <p className="text-sm text-slate-400">No reports filed.</p>
              ) : (
                reports.map((rep) => (
                  <div key={rep.id} className="glass-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="uppercase font-semibold px-2 py-0.5 rounded bg-purple-500/20 text-purple-200">
                          {rep.target_type} #{rep.target_id}
                        </span>
                        <span
                          className={`uppercase font-semibold px-2 py-0.5 rounded ${
                            rep.status === 'open'
                              ? 'bg-rose-500/25 text-rose-200'
                              : 'bg-white/10 text-slate-400'
                          }`}
                        >
                          {rep.status}
                        </span>
                        <span className="text-slate-400">by @{rep.reporter_username}</span>
                      </div>
                      <p className="text-sm text-white">{rep.reason}</p>
                      {rep.target_preview && (
                        <p className="text-xs text-slate-400 italic">Preview: "{rep.target_preview}"</p>
                      )}
                    </div>
                    {rep.status === 'open' && (
                      <div className="flex flex-wrap gap-2 shrink-0">
                        <button
                          onClick={() => resolveReport(rep.id, 'resolved', true)}
                          className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-xs font-semibold text-rose-200"
                        >
                          Delete Content &amp; Resolve
                        </button>
                        <button
                          onClick={() => resolveReport(rep.id, 'dismissed', false)}
                          className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs text-slate-300"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* Posts Tab */}
          {tab === 'posts' && (
            <div className="space-y-3">
              {posts.map((p) => (
                <div key={p.id} className="glass-card rounded-2xl p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs text-sky-300">
                      {p.community_name} · by @{p.author_username}
                    </p>
                    <h3 className="font-semibold text-white truncate">{p.title}</h3>
                    <p className="text-xs text-slate-400 line-clamp-1">{p.content}</p>
                  </div>
                  <button
                    onClick={() => deletePost(p.id)}
                    className="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-400/30 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Groups Tab */}
          {tab === 'groups' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {groups.map((g) => (
                <div key={g.id} className="glass-card rounded-2xl p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-white truncate">{g.name}</h3>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-white/10 text-slate-300">
                        {g.is_public ? 'Public' : 'Private'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      Owner: @{g.owner_username} · Code: <code className="text-sky-300">{g.invite_code}</code> · {g.member_count} members · {g.message_count} msgs
                    </p>
                  </div>
                  <button
                    onClick={() => deleteGroup(g.id)}
                    className="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-400/30 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Users Tab */}
          {tab === 'users' && (
            <div className="space-y-3">
              {users.map((u) => (
                <div key={u.id} className="glass-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">@{u.username}</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-purple-500/20 text-purple-200 uppercase">
                        {u.role}
                      </span>
                      <span
                        className={`text-xs px-2 py-0.5 rounded uppercase ${
                          u.status === 'active'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : u.status === 'suspended'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {u.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {u.email} · {u.posts_count} posts · {u.submissions_count} OC submissions
                    </p>
                  </div>

                  {u.id !== user.id && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => updateUser(u.id, { role: u.role === 'admin' ? 'user' : 'admin' })}
                        className="text-xs px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-sky-200"
                      >
                        {u.role === 'admin' ? 'Demote to User' : 'Promote Admin'}
                      </button>
                      {u.status !== 'active' && (
                        <button
                          onClick={() => updateUser(u.id, { status: 'active' })}
                          className="text-xs px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-200"
                        >
                          Activate
                        </button>
                      )}
                      {u.status !== 'suspended' && (
                        <button
                          onClick={() => updateUser(u.id, { status: 'suspended' })}
                          className="text-xs px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-200"
                        >
                          Suspend
                        </button>
                      )}
                      {u.status !== 'banned' && (
                        <button
                          onClick={() => updateUser(u.id, { status: 'banned' })}
                          className="text-xs px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/30 text-rose-200"
                        >
                          Ban
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Edit & Approve Submission Modal */}
      {editingSub && (
        <EditSubmissionModal
          sub={editingSub}
          onClose={() => setEditingSub(null)}
          onApprove={(edits, notes) => reviewSubmission(editingSub.id, 'approve', notes, edits)}
        />
      )}

      {/* Edit Character Modal */}
      {editingChar && (
        <CharacterEditorModal
          initial={editingChar}
          title={`Edit ${editingChar.name}`}
          onClose={() => setEditingChar(null)}
          onSave={async (payload) => {
            await apiFetch(`/api/admin/characters/${editingChar.id}`, { method: 'PUT', body: payload });
            setEditingChar(null);
            await loadAll();
            showToast('Character updated!', 'success');
          }}
        />
      )}

      {/* Add Official Character Modal */}
      {newCharOpen && (
        <CharacterEditorModal
          initial={{
            name: '',
            anime_title: '',
            image_url: '',
            short_description: '',
            full_biography: '',
            age: 'Unknown',
            gender: 'Male',
            birthday: 'Unknown',
            personality: '',
            appearance: '',
            powers_abilities: [],
            skills: [],
            backstory: '',
            quotes: [],
            role_type: 'Supporting',
            category: 'Shonen',
            popularity: 85,
            is_featured: false,
            is_trending: false,
            is_official: true,
          }}
          title="Add New Official Character"
          onClose={() => setNewCharOpen(false)}
          onSave={async (payload) => {
            await apiFetch('/api/admin/characters', { method: 'POST', body: payload });
            setNewCharOpen(false);
            await loadAll();
            showToast('Official character added!', 'success');
          }}
        />
      )}
    </div>
  );
}

function StatCard({ label, value, sub, highlight = false }) {
  return (
    <div
      className={`glass-card rounded-2xl p-4 border ${
        highlight ? 'border-amber-400/40' : 'border-white/10'
      }`}
    >
      <p className="text-xs text-slate-400">{label}</p>
      <p className="font-display text-2xl font-bold text-white mt-1">{value}</p>
      {sub && <p className="text-[11px] text-purple-300 mt-0.5">{sub}</p>}
    </div>
  );
}

function EditSubmissionModal({ sub, onClose, onApprove }) {
  const [name, setName] = useState(sub.name);
  const [animeTitle, setAnimeTitle] = useState(sub.anime_title);
  const [imageUrl, setImageUrl] = useState(sub.image_url);
  const [shortDesc, setShortDesc] = useState(sub.short_description);
  const [fullBio, setFullBio] = useState(sub.full_biography);
  const [notes, setNotes] = useState('Edited & approved by Admin');

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="glass-card rounded-2xl p-6 max-w-lg w-full space-y-3 max-h-[90vh] overflow-y-auto">
        <h3 className="font-display text-lg font-bold text-white">Edit &amp; Approve OC</h3>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name"
          className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white"
        />
        <input
          value={animeTitle}
          onChange={(e) => setAnimeTitle(e.target.value)}
          placeholder="Universe"
          className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white"
        />
        <input
          value={imageUrl}
          onChange={(e) => setImageUrl(e.target.value)}
          placeholder="Image URL"
          className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white"
        />
        <input
          value={shortDesc}
          onChange={(e) => setShortDesc(e.target.value)}
          placeholder="Short description"
          className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white"
        />
        <textarea
          rows={4}
          value={fullBio}
          onChange={(e) => setFullBio(e.target.value)}
          className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white"
        />
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Admin notes"
          className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white"
        />
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="px-4 py-2 rounded-xl bg-white/5 text-sm text-slate-300">
            Cancel
          </button>
          <button
            onClick={() =>
              onApprove(
                {
                  name,
                  anime_title: animeTitle,
                  image_url: imageUrl,
                  short_description: shortDesc,
                  full_biography: fullBio,
                },
                notes
              )
            }
            className="btn-primary px-4 py-2 rounded-xl text-sm font-semibold text-white"
          >
            Save &amp; Publish
          </button>
        </div>
      </div>
    </div>
  );
}

function CharacterEditorModal({ initial, title, onClose, onSave }) {
  const { showToast } = useToast();
  const [form, setForm] = useState({
    ...initial,
    powers_abilities: Array.isArray(initial.powers_abilities)
      ? initial.powers_abilities.join(', ')
      : initial.powers_abilities || '',
    skills: Array.isArray(initial.skills) ? initial.skills.join(', ') : initial.skills || '',
    quotes: Array.isArray(initial.quotes) ? initial.quotes.join('\n') : initial.quotes || '',
  });
  const [saving, setSaving] = useState(false);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file);
      setForm((f) => ({ ...f, image_url: url }));
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(form);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={submit}
        className="glass-card rounded-2xl p-6 max-w-2xl w-full space-y-3 max-h-[90vh] overflow-y-auto"
      >
        <h3 className="font-display text-xl font-bold text-white">{title}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Character Name *"
            className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white"
          />
          <input
            required
            value={form.anime_title}
            onChange={(e) => setForm({ ...form, anime_title: e.target.value })}
            placeholder="Anime Title *"
            className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white"
          />
        </div>
        <div className="flex gap-2">
          <input
            value={form.image_url}
            onChange={(e) => setForm({ ...form, image_url: e.target.value })}
            placeholder="Image URL (or upload)"
            className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white"
          />
          <label className="cursor-pointer px-3 py-2 rounded-xl bg-white/5 border border-white/15 text-xs text-sky-300 inline-flex items-center gap-1">
            <Upload className="w-3.5 h-3.5" /> Upload
            <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
          </label>
        </div>
        <input
          value={form.short_description}
          onChange={(e) => setForm({ ...form, short_description: e.target.value })}
          placeholder="Short description"
          className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white"
        />
        <textarea
          required
          rows={3}
          value={form.full_biography}
          onChange={(e) => setForm({ ...form, full_biography: e.target.value })}
          placeholder="Full biography *"
          className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white"
        />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <input
            value={form.age}
            onChange={(e) => setForm({ ...form, age: e.target.value })}
            placeholder="Age"
            className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
          />
          <input
            value={form.gender}
            onChange={(e) => setForm({ ...form, gender: e.target.value })}
            placeholder="Gender"
            className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
          />
          <input
            value={form.role_type}
            onChange={(e) => setForm({ ...form, role_type: e.target.value })}
            placeholder="Role"
            className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
          />
          <input
            type="number"
            value={form.popularity}
            onChange={(e) => setForm({ ...form, popularity: Number(e.target.value) })}
            placeholder="Popularity (1-100)"
            className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
          />
        </div>
        <input
          value={form.powers_abilities}
          onChange={(e) => setForm({ ...form, powers_abilities: e.target.value })}
          placeholder="Powers (comma-separated)"
          className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
        />
        <div className="flex flex-wrap gap-4 text-xs text-slate-300 pt-1">
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={Boolean(form.is_featured)}
              onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
            />
            Featured
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={Boolean(form.is_trending)}
              onChange={(e) => setForm({ ...form, is_trending: e.target.checked })}
            />
            Trending
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={Boolean(form.is_official)}
              onChange={(e) => setForm({ ...form, is_official: e.target.checked })}
            />
            Official Canon Character
          </label>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl bg-white/5 text-sm text-slate-300">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="btn-primary px-5 py-2 rounded-xl text-sm font-semibold text-white"
          >
            {saving ? 'Saving...' : 'Save Character'}
          </button>
        </div>
      </form>
    </div>
  );
}
