import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, MessageCircle, Pin, Send, Sparkles, Trash2, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { CommunityPost } from '../types';

export const CommunityPage: React.FC = () => {
  const {
    t,
    currentUser,
    platformSettings,
    communityPosts,
    communityComments,
    createCommunityPost,
    addCommunityComment,
    toggleLikePost,
    adminModeratePost,
  } = useApp();

  if (!platformSettings.community_enabled && currentUser?.role !== 'admin') {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="foodloop-card p-8 space-y-3">
          <h1 className="text-xl font-extrabold">Community Temporarily Paused</h1>
          <p className="text-sm text-[#525E55] dark:text-[#AAB5AD]">
            FoodLoop Community stories and comments are currently paused by platform governance settings.
          </p>
        </div>
      </div>
    );
  }

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<CommunityPost['category']>('story');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});

  const visiblePosts = communityPosts.filter((p) => !p.is_hidden || currentUser?.role === 'admin');

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setPosting(true);
    setError(null);
    const res = await createCommunityPost({ title, content, category, photoFile });
    setPosting(false);
    if (res.error) setError(res.error);
    else {
      setTitle('');
      setContent('');
      setPhotoFile(null);
    }
  };

  const handleAddComment = async (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    const txt = commentInputs[postId] || '';
    const res = await addCommunityComment(postId, txt);
    if (!res.error) setCommentInputs((p) => ({ ...p, [postId]: '' }));
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EEE7DC] dark:bg-[#1B221E] px-3 py-1 text-xs font-bold text-[#C65D32]">
          <Sparkles className="w-3.5 h-3.5" /> {t('nav.community')}
        </div>
        <h1 className="text-3xl font-extrabold text-[#20251F] dark:text-[#FBF8F3]">
          {t('comm.title')}
        </h1>
        <p className="text-sm text-[#525E55] dark:text-[#AAB5AD]">
          {t('comm.sub')}
        </p>
      </div>

      {/* Create Post Form */}
      {currentUser ? (
        <form onSubmit={handleCreatePost} className="foodloop-card p-6 space-y-4">
          <h2 className="text-base font-bold">Share a Story or Milestone</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              minLength={2}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Headline (e.g., Rescued 50 meals in Thane!)"
              className="input-field sm:col-span-2"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CommunityPost['category'])}
              className="input-field"
            >
              <option value="story">Rescue Story</option>
              <option value="achievement">Achievement</option>
              <option value="milestone">Milestone</option>
              {currentUser.role === 'admin' && <option value="announcement">Official Announcement</option>}
            </select>
          </div>
          <textarea
            rows={3}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write about your food rescue experience..."
            className="input-field"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="btn-outline !text-xs cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{photoFile ? photoFile.name : 'Attach Photo (Optional)'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </label>
            <button type="submit" disabled={posting} className="btn-primary !text-xs">
              <Send className="w-3.5 h-3.5" /> {posting ? t('common.loading') : 'Publish Post'}
            </button>
          </div>
          {error && <p className="text-xs font-bold text-rose-600">{error}</p>}
        </form>
      ) : (
        <div className="foodloop-card p-5 flex items-center justify-between gap-4">
          <span className="text-sm font-medium text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300">
            Sign in to share rescue stories, upload photos, and comment.
          </span>
          <Link to="/login" className="btn-primary !text-xs">{t('nav.login')}</Link>
        </div>
      )}

      {/* Posts Feed */}
      <div className="space-y-6">
        {visiblePosts.length === 0 ? (
          <div className="foodloop-card p-10 text-center text-sm text-[#525E55] dark:text-[#AAB5AD]">
            No community posts yet. Be the first to share a rescue story!
          </div>
        ) : (
          visiblePosts.map((post) => {
            const comments = communityComments.filter((c) => c.post_id === post.id && !c.is_hidden);
            return (
              <article
                key={post.id}
                className={`foodloop-card p-6 space-y-4 ${post.is_pinned ? 'border-[#C65D32]/50' : ''} ${
                  post.is_hidden ? 'opacity-60' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {post.is_pinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#EEE7DC] dark:bg-[#1B221E] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#C65D32]">
                          <Pin className="w-3 h-3" /> Pinned
                        </span>
                      )}
                      <span className="rounded-full bg-[#143D2B] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#DCE7DF]">
                        {post.category}
                      </span>
                      <span className="text-xs font-semibold text-[#525E55] dark:text-[#AAB5AD]">
                        {post.author_name} • {new Date(post.created_at).toLocaleDateString('en-IN')}
                      </span>
                    </div>
                    <h2 className="text-xl font-extrabold text-[#20251F] dark:text-[#FBF8F3] mt-1">{post.title}</h2>
                  </div>

                  {currentUser?.role === 'admin' && (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => adminModeratePost(post.id, { is_pinned: !post.is_pinned })}
                        className="btn-outline !px-2.5 !py-1 !text-[11px]"
                      >
                        {post.is_pinned ? 'Unpin' : 'Pin'}
                      </button>
                      <button
                        type="button"
                        onClick={() => adminModeratePost(post.id, { is_hidden: !post.is_hidden })}
                        className="btn-outline !px-2.5 !py-1 !text-[11px]"
                      >
                        {post.is_hidden ? 'Unhide' : 'Hide'}
                      </button>
                      <button
                        type="button"
                        onClick={() => adminModeratePost(post.id, { delete: true })}
                        className="btn-outline !px-2.5 !py-1 !text-[11px] text-rose-600"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>

                {post.photo_url && (
                  <img
                    src={post.photo_url}
                    alt={post.title}
                    className="w-full max-h-80 object-cover rounded-2xl border border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732]"
                  />
                )}

                <p className="text-sm text-[#143D2B] dark:text-[#DCE7DF] dark:text-neutral-300 leading-relaxed whitespace-pre-line">
                  {post.content}
                </p>

                <div className="flex items-center gap-4 pt-2 border-t border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732] text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => toggleLikePost(post.id)}
                    className="inline-flex items-center gap-1.5 text-[#C65D32] hover:opacity-80 cursor-pointer"
                  >
                    <Heart className="w-4 h-4 fill-current" /> {post.likes_count} Applauds
                  </button>
                  <span className="inline-flex items-center gap-1.5 text-[#525E55] dark:text-[#AAB5AD]">
                    <MessageCircle className="w-4 h-4" /> {comments.length} Comments
                  </span>
                </div>

                {/* Comments */}
                <div className="space-y-2.5 pt-2">
                  {comments.map((c) => (
                    <div key={c.id} className="rounded-xl bg-[#1F2421]/70 dark:bg-[#2A312D]/60 px-3.5 py-2.5 text-xs">
                      <span className="font-bold text-[#20251F] dark:text-[#FBF8F3]">{c.author_name}: </span>
                      <span className="text-[#3D4A40] dark:text-[#C8D1CA] dark:text-neutral-300">{c.content}</span>
                    </div>
                  ))}
                  {currentUser && (
                    <form onSubmit={(e) => handleAddComment(post.id, e)} className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Write a supportive comment..."
                        value={commentInputs[post.id] || ''}
                        onChange={(e) => setCommentInputs((p) => ({ ...p, [post.id]: e.target.value }))}
                        className="input-field !py-1.5 !text-xs"
                      />
                      <button type="submit" className="btn-secondary !px-3.5 !py-1.5 !text-xs shrink-0">
                        Comment
                      </button>
                    </form>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
