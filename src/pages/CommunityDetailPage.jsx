import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Users,
  ThumbsUp,
  ThumbsDown,
  Share2,
  Flag,
  MessageSquare,
  Send,
  Trash2,
  ImagePlus,
  CornerDownRight,
  ArrowLeft,
} from 'lucide-react';
import { apiFetch, uploadImageFile } from '../lib/api.js';
import { realtime } from '../lib/ws.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const POST_TAGS = ['Discussion', 'Theory', 'Power Scaling', 'Appreciation', 'Fan Art'];

export default function CommunityDetailPage() {
  const { slug } = useParams();
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();

  const [community, setCommunity] = useState(null);
  const [members, setMembers] = useState([]);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Create Post State
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tag, setTag] = useState('Discussion');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [posting, setPosting] = useState(false);

  const [reportModal, setReportModal] = useState(null); // { target_type, target_id }
  const [reportReason, setReportReason] = useState('');

  const loadCommunity = async () => {
    try {
      const res = await apiFetch(`/api/communities/${slug}`);
      setCommunity(res.community);
      setMembers(res.members || []);
      setPosts(res.posts || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    loadCommunity();
  }, [slug]);

  // Real-time WebSocket subscription for posts, votes, and comments
  useEffect(() => {
    if (!community?.id) return;
    const unsub = realtime.subscribe(`community:${community.id}`, (evt) => {
      if (evt.type === 'post:created') {
        setPosts((prev) =>
          prev.some((p) => p.id === evt.post.id) ? prev : [evt.post, ...prev]
        );
      } else if (evt.type === 'post:deleted') {
        setPosts((prev) => prev.filter((p) => p.id !== evt.postId));
      } else if (evt.type === 'post:voted') {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === evt.postId
              ? { ...p, likes_count: evt.likes_count, dislikes_count: evt.dislikes_count }
              : p
          )
        );
      } else if (evt.type === 'comment:created') {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === evt.postId && !p.comments.some((c) => c.id === evt.comment.id)
              ? { ...p, comments: [...p.comments, evt.comment] }
              : p
          )
        );
      } else if (evt.type === 'comment:deleted') {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === evt.postId
              ? { ...p, comments: p.comments.filter((c) => c.id !== evt.commentId) }
              : p
          )
        );
      }
    });
    return unsub;
  }, [community?.id]);

  const toggleJoin = async () => {
    if (!user) return openAuthModal('login');
    try {
      const res = await apiFetch(`/api/communities/${community.id}/join`, { method: 'POST' });
      setCommunity((c) => ({ ...c, is_member: res.joined, member_count: res.member_count }));
      loadCommunity();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleImagePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const url = await uploadImageFile(file);
      setImageUrl(url);
      showToast('Image attached!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleCreatePost = async (e) => {
    e.preventDefault();
    if (!user) return openAuthModal('login');
    setPosting(true);
    try {
      const res = await apiFetch(`/api/communities/${community.id}/posts`, {
        method: 'POST',
        body: { title, content, tag, image_url: imageUrl },
      });
      setPosts((prev) => (prev.some((p) => p.id === res.post.id) ? prev : [res.post, ...prev]));
      setTitle('');
      setContent('');
      setImageUrl('');
      showToast('Post published!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setPosting(false);
    }
  };

  const handleVote = async (postId, vote) => {
    if (!user) return openAuthModal('login');
    try {
      const res = await apiFetch(`/api/communities/posts/${postId}/vote`, {
        method: 'POST',
        body: { vote },
      });
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                user_vote: res.user_vote,
                likes_count: res.likes_count,
                dislikes_count: res.dislikes_count,
              }
            : p
        )
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSharePost = async (post) => {
    const url = `${window.location.origin}/communities/${slug}#post-${post.id}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Post link copied!', 'success');
    } catch {
      showToast('Share URL ready in browser bar.', 'info');
    }
  };

  const handleDeletePost = async (postId) => {
    try {
      await apiFetch(`/api/communities/posts/${postId}`, { method: 'DELETE' });
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      showToast('Post deleted.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const submitReport = async (e) => {
    e.preventDefault();
    if (!user) return openAuthModal('login');
    try {
      await apiFetch('/api/users/reports', {
        method: 'POST',
        body: { ...reportModal, reason: reportReason },
      });
      showToast('Report submitted to admins.', 'success');
      setReportModal(null);
      setReportReason('');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="glass-card rounded-3xl h-72 animate-pulse" />
      </div>
    );
  }

  if (!community) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Community not found</h1>
        <Link to="/communities" className="btn-primary px-5 py-2.5 rounded-xl text-sm text-white">
          Browse Communities
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <Link
        to="/communities"
        className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white transition"
      >
        <ArrowLeft className="w-4 h-4" /> All Communities
      </Link>

      {/* Community Header */}
      <div className="glass-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5 border border-purple-500/30">
        <div className="flex items-center gap-4">
          <img
            src={community.character_image}
            alt={community.character_name}
            className="w-20 h-24 rounded-2xl object-cover object-top border border-purple-400/40 shrink-0"
          />
          <div>
            <p className="text-xs font-semibold text-sky-300 uppercase tracking-wider">
              {community.anime_title}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              {community.name}
            </h1>
            <p className="text-sm text-slate-300 mt-1 max-w-xl">{community.description}</p>
            <div className="flex items-center gap-4 text-xs text-slate-400 mt-2">
              <span>{community.member_count} members</span>
              <span>{posts.length} discussions</span>
              <Link to={`/characters/${community.character_slug}`} className="text-purple-300 hover:underline">
                View Character Wiki →
              </Link>
            </div>
          </div>
        </div>

        <button
          onClick={toggleJoin}
          className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition shrink-0 ${
            community.is_member
              ? 'bg-white/10 hover:bg-rose-500/20 border border-white/20 text-slate-100'
              : 'btn-primary text-white'
          }`}
        >
          {community.is_member ? 'Joined ✓' : 'Join Community'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Feed + Composer */}
        <div className="lg:col-span-2 space-y-6">
          <form onSubmit={handleCreatePost} className="glass-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-white">
              Start a Discussion about {community.character_name}
            </h2>
            <div className="flex flex-wrap gap-2">
              {POST_TAGS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTag(t)}
                  className={`text-xs px-3 py-1 rounded-lg border transition ${
                    tag === t
                      ? 'bg-purple-500/30 border-purple-400 text-purple-100'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Post title (e.g. Theory on their strongest technique...)"
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-purple-400"
            />
            <textarea
              rows={3}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Share your thoughts, theories, or favourite moments..."
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-purple-400"
            />
            {imageUrl && (
              <div className="relative inline-block">
                <img src={imageUrl} alt="Upload preview" className="h-28 rounded-xl border border-white/15" />
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="absolute -top-2 -right-2 bg-rose-600 text-white rounded-full w-6 h-6 text-xs"
                >
                  ×
                </button>
              </div>
            )}
            <div className="flex items-center justify-between pt-1">
              <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white px-3 py-2 rounded-xl bg-white/5 border border-white/10">
                <ImagePlus className="w-4 h-4 text-sky-400" />
                {uploadingImg ? 'Uploading...' : 'Attach Image'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleImagePick}
                  disabled={!user || uploadingImg}
                />
              </label>
              <button
                type="submit"
                disabled={posting}
                className="btn-primary text-white text-sm font-semibold px-5 py-2 rounded-xl inline-flex items-center gap-2 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {posting ? 'Posting...' : 'Publish Post'}
              </button>
            </div>
          </form>

          {/* Posts Feed */}
          {posts.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-slate-400 text-sm">
              No discussions yet. Be the first to post about {community.character_name}!
            </div>
          ) : (
            <div className="space-y-4">
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUser={user}
                  onVote={handleVote}
                  onShare={handleSharePost}
                  onDelete={handleDeletePost}
                  onReport={(target) => {
                    if (!user) return openAuthModal('login');
                    setReportModal(target);
                  }}
                  onCommentAdded={(newComment) =>
                    setPosts((prev) =>
                      prev.map((p) =>
                        p.id === post.id && !p.comments.some((c) => c.id === newComment.id)
                          ? { ...p, comments: [...p.comments, newComment] }
                          : p
                      )
                    )
                  }
                  onCommentDeleted={(commentId) =>
                    setPosts((prev) =>
                      prev.map((p) =>
                        p.id === post.id
                          ? { ...p, comments: p.comments.filter((c) => c.id !== commentId) }
                          : p
                      )
                    )
                  }
                />
              ))}
            </div>
          )}
        </div>

        {/* Members Sidebar */}
        <aside className="space-y-4">
          <div className="glass-card rounded-2xl p-5 space-y-4">
            <h3 className="font-display font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-purple-400" /> Community Members ({community.member_count})
            </h3>
            {members.length === 0 ? (
              <p className="text-xs text-slate-400">Join to appear in the member roster!</p>
            ) : (
              <div className="space-y-2.5">
                {members.map((m) => (
                  <Link
                    key={m.id}
                    to={`/u/${m.username}`}
                    className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-white/5 transition"
                  >
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-sky-400 flex items-center justify-center text-xs font-bold overflow-hidden shrink-0">
                      {m.avatar_url ? (
                        <img src={m.avatar_url} alt={m.username} className="w-full h-full object-cover" />
                      ) : (
                        m.username[0]?.toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-white truncate">@{m.username}</p>
                      <p className="text-[11px] text-slate-400">
                        {m.role === 'admin' ? 'Platform Admin' : 'Member'}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Report Modal */}
      {reportModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={submitReport} className="glass-card rounded-2xl p-6 max-w-md w-full space-y-4">
            <h3 className="font-display text-lg font-bold text-white">Report Content</h3>
            <p className="text-xs text-slate-400">
              Explain why this {reportModal.target_type} violates AnimeVerse guidelines.
            </p>
            <textarea
              rows={3}
              required
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Spam, harassment, untagged spoilers, etc..."
              className="w-full rounded-xl bg-white/5 border border-white/10 p-3 text-sm text-white focus:outline-none focus:border-purple-400"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportModal(null)}
                className="px-4 py-2 rounded-xl bg-white/5 text-sm text-slate-300"
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary px-4 py-2 rounded-xl text-sm text-white">
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function PostCard({
  post,
  currentUser,
  onVote,
  onShare,
  onDelete,
  onReport,
  onCommentAdded,
  onCommentDeleted,
}) {
  const { openAuthModal } = useAuth();
  const { showToast } = useToast();
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const sendComment = async (e) => {
    e.preventDefault();
    if (!currentUser) return openAuthModal('login');
    if (!commentText.trim()) return;
    setSubmitting(true);
    try {
      const res = await apiFetch(`/api/communities/posts/${post.id}/comments`, {
        method: 'POST',
        body: { content: commentText.trim(), parent_id: replyTo?.id || null },
      });
      onCommentAdded(res.comment);
      setCommentText('');
      setReplyTo(null);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const deleteComment = async (commentId) => {
    try {
      await apiFetch(`/api/communities/comments/${commentId}`, { method: 'DELETE' });
      onCommentDeleted(commentId);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const topComments = (post.comments || []).filter((c) => !c.parent_id);
  const repliesMap = new Map();
  for (const c of post.comments || []) {
    if (c.parent_id) {
      if (!repliesMap.has(c.parent_id)) repliesMap.set(c.parent_id, []);
      repliesMap.get(c.parent_id).push(c);
    }
  }

  return (
    <article id={`post-${post.id}`} className="glass-card rounded-2xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Link to={`/u/${post.author_username}`} className="font-semibold text-purple-300 hover:underline">
              @{post.author_username}
            </Link>
            <span>·</span>
            <span>{new Date(post.created_at + 'Z').toLocaleString()}</span>
            <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-200 border border-purple-400/30">
              {post.tag}
            </span>
          </div>
          <h3 className="font-display text-lg font-bold text-white mt-1.5">{post.title}</h3>
        </div>
        {(currentUser?.id === post.author_id || currentUser?.role === 'admin') && (
          <button
            onClick={() => onDelete(post.id)}
            className="text-slate-400 hover:text-rose-400 p-1.5"
            title="Delete post"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      <p className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">{post.content}</p>

      {post.image_url && (
        <img
          src={post.image_url}
          alt={post.title}
          className="rounded-xl max-h-80 object-contain border border-white/10"
        />
      )}

      {/* Action Bar */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10 text-xs">
        <button
          onClick={() => onVote(post.id, 1)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition ${
            post.user_vote === 1
              ? 'bg-purple-500/30 border-purple-400 text-purple-100'
              : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
          }`}
        >
          <ThumbsUp className="w-3.5 h-3.5" /> {post.likes_count}
        </button>
        <button
          onClick={() => onVote(post.id, -1)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition ${
            post.user_vote === -1
              ? 'bg-rose-500/25 border-rose-400 text-rose-100'
              : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
          }`}
        >
          <ThumbsDown className="w-3.5 h-3.5" /> {post.dislikes_count}
        </button>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 text-slate-300">
          <MessageSquare className="w-3.5 h-3.5" /> {post.comments?.length || 0} comments
        </span>
        <button
          onClick={() => onShare(post)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 transition"
        >
          <Share2 className="w-3.5 h-3.5" /> Share
        </button>
        <button
          onClick={() => onReport({ target_type: 'post', target_id: post.id })}
          className="ml-auto inline-flex items-center gap-1 text-slate-400 hover:text-rose-300 transition"
        >
          <Flag className="w-3.5 h-3.5" /> Report
        </button>
      </div>

      {/* Comments & Replies */}
      <div className="space-y-3 pt-2">
        {topComments.map((c) => (
          <div key={c.id} className="space-y-2">
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Link to={`/u/${c.author_username}`} className="font-semibold text-sky-300 hover:underline">
                    @{c.author_username}
                  </Link>
                  <span className="text-slate-500">
                    {new Date(c.created_at + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setReplyTo(c)}
                    className="text-purple-300 hover:text-purple-200"
                  >
                    Reply
                  </button>
                  <button
                    onClick={() => onReport({ target_type: 'comment', target_id: c.id })}
                    className="text-slate-500 hover:text-rose-300"
                    title="Report comment"
                  >
                    <Flag className="w-3 h-3" />
                  </button>
                  {(currentUser?.id === c.author_id || currentUser?.role === 'admin') && (
                    <button
                      onClick={() => deleteComment(c.id)}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
              <p className="text-slate-200 mt-1 text-sm">{c.content}</p>
            </div>

            {(repliesMap.get(c.id) || []).map((rep) => (
              <div
                key={rep.id}
                className="ml-6 rounded-xl bg-white/[0.02] border border-white/10 p-2.5 text-xs flex items-start gap-2"
              >
                <CornerDownRight className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-purple-300">@{rep.author_username}</span>
                    {(currentUser?.id === rep.author_id || currentUser?.role === 'admin') && (
                      <button
                        onClick={() => deleteComment(rep.id)}
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <p className="text-slate-200 mt-0.5 text-sm">{rep.content}</p>
                </div>
              </div>
            ))}
          </div>
        ))}

        {/* Add Comment Form */}
        <form onSubmit={sendComment} className="space-y-1.5">
          {replyTo && (
            <div className="flex items-center justify-between text-xs text-purple-300 bg-purple-500/10 px-3 py-1 rounded-lg">
              <span>Replying to @{replyTo.author_username}</span>
              <button type="button" onClick={() => setReplyTo(null)} className="text-slate-300">
                Cancel
              </button>
            </div>
          )}
          <div className="flex gap-2">
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={replyTo ? `Reply to @${replyTo.author_username}...` : 'Write a comment...'}
              className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3.5 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-purple-400"
            />
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white disabled:opacity-50"
            >
              Send
            </button>
          </div>
        </form>
      </div>
    </article>
  );
}
