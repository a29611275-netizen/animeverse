import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  MessageSquare,
  Plus,
  Lock,
  Globe,
  KeyRound,
  Send,
  ImagePlus,
  Smile,
  Copy,
  Users,
  UserMinus,
  Shield,
  Flag,
  Ban,
  Trash2,
  LogOut,
  X,
} from 'lucide-react';
import { apiFetch, uploadImageFile } from '../lib/api.js';
import { realtime } from '../lib/ws.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const EMOJIS = ['🔥', '⚡', '💀', '😭', '😂', '❤️', '👀', '✨', '⚔️', '👑', '💜', '🐉'];

export default function GroupChatsPage() {
  const [searchParams] = useSearchParams();
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();

  const [publicGroups, setPublicGroups] = useState([]);
  const [myGroups, setMyGroups] = useState([]);
  const [characters, setCharacters] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState(null);

  const [activeGroup, setActiveGroup] = useState(null);
  const [members, setMembers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [typingUser, setTypingUser] = useState('');

  // Inputs & Modals
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [msgText, setMsgText] = useState('');
  const [msgImage, setMsgImage] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);

  // Create group state
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCharId, setNewCharId] = useState(searchParams.get('character') || '');
  const [newPublic, setNewPublic] = useState(true);

  const messagesEndRef = useRef(null);

  const loadGroups = async () => {
    try {
      const res = await apiFetch('/api/groups');
      setPublicGroups(res.publicGroups || []);
      setMyGroups(res.myGroups || []);
      if (!selectedGroupId && res.myGroups?.length > 0) {
        setSelectedGroupId(res.myGroups[0].id);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadGroups();
    apiFetch('/api/characters?limit=50')
      .then((res) => setCharacters(res.characters || []))
      .catch(() => {});
  }, [user]);

  // Open room when selectedGroupId changes
  useEffect(() => {
    if (!selectedGroupId || !user) {
      setActiveGroup(null);
      setMembers([]);
      setMessages([]);
      return;
    }

    let active = true;
    apiFetch(`/api/groups/${selectedGroupId}`)
      .then((res) => {
        if (!active) return;
        setActiveGroup(res.group);
        setMembers(res.members || []);
        setMessages(res.messages || []);
      })
      .catch((err) => {
        if (active) showToast(err.message, 'error');
      });

    const unsub = realtime.subscribe(`group:${selectedGroupId}`, (evt) => {
      if (evt.type === 'message:created') {
        setMessages((prev) =>
          prev.some((m) => m.id === evt.message.id) ? prev : [...prev, evt.message]
        );
      } else if (evt.type === 'message:deleted') {
        setMessages((prev) => prev.filter((m) => m.id !== evt.msgId));
      } else if (evt.type === 'typing' && evt.userId !== user.id) {
        setTypingUser(evt.username);
        setTimeout(() => setTypingUser(''), 2200);
      } else if (evt.type === 'member:joined' || evt.type === 'member:left' || evt.type === 'member:removed') {
        apiFetch(`/api/groups/${selectedGroupId}`)
          .then((res) => {
            setMembers(res.members || []);
          })
          .catch(() => {});
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [selectedGroupId, user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!user) return openAuthModal('login');
    try {
      const res = await apiFetch('/api/groups', {
        method: 'POST',
        body: {
          name: newName,
          description: newDesc,
          character_id: newCharId ? Number(newCharId) : null,
          is_public: newPublic,
        },
      });
      setCreateOpen(false);
      setNewName('');
      setNewDesc('');
      await loadGroups();
      setSelectedGroupId(res.group.id);
      showToast(`Group created! Invite code: ${res.group.invite_code}`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleJoinByCode = async (e) => {
    e.preventDefault();
    if (!user) return openAuthModal('login');
    try {
      const res = await apiFetch('/api/groups/join-code', {
        method: 'POST',
        body: { invite_code: inviteCodeInput.trim() },
      });
      setInviteCodeInput('');
      await loadGroups();
      setSelectedGroupId(res.groupId);
      showToast(`Joined "${res.name}"!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleJoinPublic = async (groupId) => {
    if (!user) return openAuthModal('login');
    try {
      await apiFetch(`/api/groups/${groupId}/join`, { method: 'POST' });
      await loadGroups();
      setSelectedGroupId(groupId);
      showToast('Joined group chat!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleLeaveGroup = async () => {
    try {
      await apiFetch(`/api/groups/${activeGroup.id}/leave`, { method: 'POST' });
      setActiveGroup(null);
      setSelectedGroupId(null);
      await loadGroups();
      showToast('Left group chat.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!user) return openAuthModal('login');
    if (!msgText.trim() && !msgImage) return;
    try {
      const res = await apiFetch(`/api/groups/${activeGroup.id}/messages`, {
        method: 'POST',
        body: { content: msgText.trim(), image_url: msgImage },
      });
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setMsgText('');
      setMsgImage('');
      setEmojiOpen(false);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const url = await uploadImageFile(file);
      setMsgImage(url);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setUploadingImg(false);
    }
  };

  const copyInviteCode = async () => {
    try {
      await navigator.clipboard.writeText(activeGroup.invite_code);
      showToast(`Copied invite code: ${activeGroup.invite_code}`, 'success');
    } catch {
      showToast(`Invite code: ${activeGroup.invite_code}`, 'info');
    }
  };

  const handleDeleteMsg = async (msgId) => {
    try {
      await apiFetch(`/api/groups/${activeGroup.id}/messages/${msgId}`, { method: 'DELETE' });
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleReportMsg = async (msg) => {
    try {
      await apiFetch('/api/users/reports', {
        method: 'POST',
        body: {
          target_type: 'message',
          target_id: msg.id,
          reason: `Reported inappropriate chat message from @${msg.sender_username}`,
        },
      });
      showToast('Message reported to platform admins.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleBlockUser = async (targetUserId, username) => {
    try {
      const res = await apiFetch(`/api/users/${targetUserId}/block`, { method: 'POST' });
      if (res.blocked) {
        setMessages((prev) => prev.filter((m) => m.sender_id !== targetUserId));
        showToast(`Blocked @${username}. Their messages are now hidden.`, 'info');
      } else {
        showToast(`Unblocked @${username}.`, 'info');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleKickMember = async (memberId) => {
    try {
      await apiFetch(`/api/groups/${activeGroup.id}/members/${memberId}`, { method: 'DELETE' });
      setMembers((prev) => prev.filter((m) => m.id !== memberId));
      showToast('Member removed from group.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRoleToggle = async (member) => {
    const nextRole = member.group_role === 'moderator' ? 'member' : 'moderator';
    try {
      await apiFetch(`/api/groups/${activeGroup.id}/members/${member.id}`, {
        method: 'PATCH',
        body: { role: nextRole },
      });
      setMembers((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, group_role: nextRole } : m))
      );
      showToast(`Updated @${member.username} to ${nextRole}.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const myJoinedIds = new Set(myGroups.map((g) => g.id));
  const canManageActive =
    activeGroup &&
    (user?.role === 'admin' ||
      activeGroup.my_role === 'owner' ||
      activeGroup.my_role === 'moderator');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white flex items-center gap-2">
            <MessageSquare className="w-7 h-7 text-purple-400" />
            Real-Time Group Chats
          </h1>
          <p className="text-sm text-slate-400">
            Create character-dedicated rooms, join public fandom chats, or enter an invite code for private groups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <form onSubmit={handleJoinByCode} className="flex items-center gap-1.5">
            <div className="relative">
              <KeyRound className="w-4 h-4 text-sky-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={inviteCodeInput}
                onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                placeholder="Invite code (e.g. SCOUTVIP)"
                className="rounded-xl bg-white/5 border border-white/15 pl-9 pr-3 py-2 text-xs text-white uppercase tracking-wider w-48 focus:outline-none focus:border-sky-400"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-xs font-semibold text-sky-200 transition"
            >
              Join Code
            </button>
          </form>

          <button
            onClick={() => (user ? setCreateOpen(true) : openAuthModal('login'))}
            className="btn-primary px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Create Group
          </button>
        </div>
      </div>

      {/* Main Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[600px]">
        {/* Sidebar: My Groups + Discover Public Groups */}
        <aside className="lg:col-span-4 space-y-4">
          {user && (
            <div className="glass-card rounded-2xl p-4 space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-purple-300">
                My Joined Groups ({myGroups.length})
              </h2>
              {myGroups.length === 0 ? (
                <p className="text-xs text-slate-400">Join a public group below or enter a code.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {myGroups.map((g) => (
                    <button
                      key={g.id}
                      onClick={() => setSelectedGroupId(g.id)}
                      className={`w-full text-left p-3 rounded-xl border transition flex items-center gap-3 ${
                        selectedGroupId === g.id
                          ? 'bg-purple-500/20 border-purple-400/50'
                          : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.07]'
                      }`}
                    >
                      {g.character_image ? (
                        <img
                          src={g.character_image}
                          alt=""
                          className="w-10 h-10 rounded-lg object-cover object-top shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-purple-600/30 flex items-center justify-center shrink-0">
                          <MessageSquare className="w-5 h-5 text-purple-300" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-sm text-white truncate">{g.name}</span>
                          {!g.is_public ? (
                            <Lock className="w-3 h-3 text-amber-300 shrink-0" />
                          ) : (
                            <Globe className="w-3 h-3 text-sky-300 shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 truncate">
                          {g.character_name || 'General Anime'} · {g.member_count} members
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="glass-card rounded-2xl p-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              Discover Public Groups
            </h2>
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {publicGroups.map((g) => {
                const isMember = myJoinedIds.has(g.id);
                return (
                  <div
                    key={g.id}
                    className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm text-white truncate">{g.name}</h3>
                        <p className="text-[11px] text-purple-300 truncate">
                          {g.character_name ? `${g.character_name} · ` : ''}
                          {g.member_count} members
                        </p>
                      </div>
                      {isMember ? (
                        <button
                          onClick={() => setSelectedGroupId(g.id)}
                          className="text-xs px-2.5 py-1 rounded-lg bg-purple-500/25 text-purple-200 border border-purple-400/30 shrink-0"
                        >
                          Open
                        </button>
                      ) : (
                        <button
                          onClick={() => handleJoinPublic(g.id)}
                          className="text-xs px-2.5 py-1 rounded-lg btn-primary text-white font-semibold shrink-0"
                        >
                          Join
                        </button>
                      )}
                    </div>
                    {g.description && (
                      <p className="text-xs text-slate-400 line-clamp-2">{g.description}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Active Chat Area */}
        <section className="lg:col-span-8 glass-card rounded-2xl flex flex-col h-[640px] overflow-hidden border border-purple-500/25">
          {!user ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
              <MessageSquare className="w-12 h-12 text-purple-400" />
              <h2 className="font-display text-xl font-bold text-white">
                Sign in to Join Live Group Chats
              </h2>
              <p className="text-sm text-slate-400 max-w-md">
                Chat in real time with fellow anime fans, share images and emojis, and create
                invite-only groups.
              </p>
              <button
                onClick={() => openAuthModal('login')}
                className="btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold text-white"
              >
                Sign In / Create Account
              </button>
            </div>
          ) : !activeGroup ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <Users className="w-10 h-10 text-sky-400" />
              <h2 className="font-display text-lg font-bold text-white">
                Select or Join a Group Chat
              </h2>
              <p className="text-sm text-slate-400 max-w-sm">
                Pick a room on the left, join a public group, or enter a private invitation code
                (try <code className="text-sky-300">SCOUTVIP</code> or{' '}
                <code className="text-sky-300">GOJO2026</code>).
              </p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 bg-white/[0.02]">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display font-bold text-white text-base sm:text-lg truncate">
                      {activeGroup.name}
                    </h2>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300">
                      {activeGroup.is_public ? 'Public' : 'Private'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 truncate">
                    {activeGroup.character_name
                      ? `Character: ${activeGroup.character_name} · `
                      : ''}
                    {members.length} members
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={copyInviteCode}
                    className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-sky-200 transition"
                    title="Copy invite code to share with friends"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Code: {activeGroup.invite_code}
                  </button>
                  <button
                    onClick={() => setMembersOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 transition"
                  >
                    <Users className="w-3.5 h-3.5" /> Members
                  </button>
                  {activeGroup.owner_id !== user.id && (
                    <button
                      onClick={handleLeaveGroup}
                      className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-200 border border-white/10 transition"
                      title="Leave group"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
                {messages.map((m) => {
                  const isMine = m.sender_id === user.id;
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`group relative max-w-[82%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 border ${
                          isMine
                            ? 'bg-purple-600/30 border-purple-400/40 text-white'
                            : 'bg-white/[0.06] border-white/10 text-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1 text-[11px]">
                          <span className="font-semibold text-sky-300">
                            @{m.sender_username}
                          </span>
                          <span className="text-slate-400">
                            {new Date(m.created_at + 'Z').toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        {m.content && (
                          <p className="text-sm whitespace-pre-wrap break-words">{m.content}</p>
                        )}
                        {m.image_url && (
                          <img
                            src={m.image_url}
                            alt="Shared attachment"
                            className="mt-2 rounded-xl max-h-56 object-contain border border-white/15"
                          />
                        )}

                        {/* Message actions */}
                        <div className="mt-1.5 flex items-center gap-2 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition text-[11px]">
                          {!isMine && (
                            <>
                              <button
                                onClick={() => handleReportMsg(m)}
                                className="text-slate-400 hover:text-amber-300 inline-flex items-center gap-0.5"
                              >
                                <Flag className="w-3 h-3" /> Report
                              </button>
                              <button
                                onClick={() => handleBlockUser(m.sender_id, m.sender_username)}
                                className="text-slate-400 hover:text-rose-300 inline-flex items-center gap-0.5"
                              >
                                <Ban className="w-3 h-3" /> Block
                              </button>
                            </>
                          )}
                          {(isMine || canManageActive) && (
                            <button
                              onClick={() => handleDeleteMsg(m.id)}
                              className="text-slate-400 hover:text-rose-400 inline-flex items-center gap-0.5"
                            >
                              <Trash2 className="w-3 h-3" /> Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {typingUser && (
                  <p className="text-xs italic text-purple-300">@{typingUser} is typing...</p>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSendMessage}
                className="p-3.5 border-t border-white/10 bg-[#0b0717]/80 space-y-2 relative"
              >
                {msgImage && (
                  <div className="relative inline-block">
                    <img src={msgImage} alt="Preview" className="h-20 rounded-xl border border-white/15" />
                    <button
                      type="button"
                      onClick={() => setMsgImage('')}
                      className="absolute -top-2 -right-2 bg-rose-600 text-white rounded-full w-5 h-5 text-xs"
                    >
                      ×
                    </button>
                  </div>
                )}

                {emojiOpen && (
                  <div className="absolute bottom-16 left-3 glass-card rounded-xl p-2 flex flex-wrap gap-1.5 max-w-xs border border-purple-400/30 z-20">
                    {EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setMsgText((t) => t + em)}
                        className="text-lg hover:scale-125 transition p-1"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEmojiOpen((v) => !v)}
                    className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-amber-300"
                    title="Insert emoji"
                  >
                    <Smile className="w-4 h-4" />
                  </button>
                  <label
                    className="cursor-pointer p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sky-300"
                    title="Share image"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleImageUpload}
                      disabled={uploadingImg}
                    />
                  </label>
                  <input
                    type="text"
                    value={msgText}
                    onChange={(e) => {
                      setMsgText(e.target.value);
                      realtime.sendTyping(`group:${activeGroup.id}`);
                    }}
                    placeholder="Send a real-time message..."
                    className="flex-1 rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-purple-400"
                  />
                  <button
                    type="submit"
                    className="btn-primary px-4 py-2.5 rounded-xl text-sm font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    <Send className="w-4 h-4" /> Send
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>

      {/* Create Group Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreateGroup} className="glass-card rounded-2xl p-6 max-w-md w-full space-y-4 relative">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="font-display text-xl font-bold text-white">Create Group Chat</h3>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Group Name</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Sukuna Shrine Watchers"
                className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Dedicated Character (Optional)</label>
              <select
                value={newCharId}
                onChange={(e) => setNewCharId(e.target.value)}
                className="w-full rounded-xl bg-[#0e091b] border border-white/10 px-3.5 py-2.5 text-sm text-white"
              >
                <option value="">General Anime Discussion</option>
                {characters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.name} ({ch.anime_title})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Description</label>
              <textarea
                rows={2}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="What will members talk about?"
                className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setNewPublic(true)}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold border ${
                  newPublic
                    ? 'bg-purple-500/30 border-purple-400 text-white'
                    : 'bg-white/5 border-white/10 text-slate-400'
                }`}
              >
                <Globe className="w-3.5 h-3.5 inline mr-1" /> Public Group
              </button>
              <button
                type="button"
                onClick={() => setNewPublic(false)}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold border ${
                  !newPublic
                    ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                    : 'bg-white/5 border-white/10 text-slate-400'
                }`}
              >
                <Lock className="w-3.5 h-3.5 inline mr-1" /> Private (Invite Code)
              </button>
            </div>
            <button type="submit" className="w-full btn-primary py-2.5 rounded-xl text-sm font-semibold text-white">
              Create Room
            </button>
          </form>
        </div>
      )}

      {/* Members Management Modal */}
      {membersOpen && activeGroup && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card rounded-2xl p-6 max-w-md w-full space-y-4 relative max-h-[80vh] overflow-y-auto">
            <button
              onClick={() => setMembersOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="font-display text-lg font-bold text-white">
              Group Members ({members.length})
            </h3>
            <div className="space-y-2.5">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/[0.04] border border-white/10"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">@{m.username}</p>
                    <p className="text-[11px] text-purple-300 capitalize">{m.group_role}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(activeGroup.owner_id === user.id || user.role === 'admin') &&
                      m.id !== activeGroup.owner_id && (
                        <button
                          onClick={() => handleRoleToggle(m)}
                          className="text-xs px-2 py-1 rounded-lg bg-sky-500/20 text-sky-200 border border-sky-400/30"
                          title="Toggle moderator role"
                        >
                          <Shield className="w-3.5 h-3.5 inline mr-1" />
                          {m.group_role === 'moderator' ? 'Demote' : 'Make Mod'}
                        </button>
                      )}
                    {canManageActive && m.id !== activeGroup.owner_id && m.id !== user.id && (
                      <button
                        onClick={() => handleKickMember(m.id)}
                        className="text-xs px-2 py-1 rounded-lg bg-rose-500/20 text-rose-200 border border-rose-400/30"
                        title="Remove user from group"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
