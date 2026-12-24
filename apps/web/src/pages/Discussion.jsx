import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SignInLink } from '../components/ui/SignInLink';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, SendHorizontal } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { apiGet, apiSend } from '../lib/api';
import { timeAgo } from '../lib/time';
import { ReportButton } from '../components/moderation/ReportButton';
import { Avatar } from '../components/ui/Avatar';
import { LoadingState, RequestError } from '../components/ui/StatusState';
import { UpvoteButton } from '../components/ui/UpvoteButton';

const ease = [0.22, 1, 0.36, 1];

const ReplyForm = ({ threadId, onPosted }) => {
  const { token, user } = useAuth();
  const toast = useToast();
  const [content, setContent] = useState('');
  const [posting, setPosting] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!content.trim() || posting) return;
    setPosting(true);
    try {
      onPosted(await apiSend('POST', `/api/discussions/${threadId}/replies`, { token, body: { content } }));
      setContent('');
      toast.success('Reply posted.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPosting(false);
    }
  };

  return (
    <form onSubmit={submit} className="reply-form">
      <Avatar user={user} />
      <div>
        <textarea
          aria-label="Write a reply"
          placeholder="Share what you know, or ask a follow-up…"
          rows="3"
          maxLength={2000}
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
        <button type="submit" className="btn-brand" disabled={!content.trim() || posting}>
          <SendHorizontal size={15} strokeWidth={2.25} />
          {posting ? 'Posting…' : 'Reply'}
        </button>
      </div>
    </form>
  );
};

export const Discussion = () => {
  const { id } = useParams();
  const { token } = useAuth();
  const [thread, setThread] = useState(null);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const retry = useCallback(() => setReloadKey((k) => k + 1), []);
  usePageTitle(thread?.title || 'Discussion');

  useEffect(() => {
    const controller = new AbortController();
    setThread(null);
    setError(null);
    apiGet(`/api/discussions/${encodeURIComponent(id)}`, { token, signal: controller.signal })
      .then((result) => (result.ok ? setThread(result.data) : setError(result)))
      .catch(() => {}); // Aborted
    return () => controller.abort();
  }, [id, token, reloadKey]);

  if (error) {
    return (
      <div className="page-container">
        <RequestError
          error={error}
          onRetry={retry}
          notFoundTitle="This discussion doesn't exist"
          notFoundMessage="It may have been removed, or the link is broken."
        >
          <Link to="/discussions" className="btn-ghost">All discussions</Link>
        </RequestError>
      </div>
    );
  }
  if (!thread) {
    return (
      <div className="page-container">
        <LoadingState label="loading discussion" />
      </div>
    );
  }

  const { author, replies } = thread;
  const addReply = (reply) => setThread((current) => ({ ...current, replies: [...current.replies, reply] }));

  return (
    <div className="page-container project-detail discussion-page">
      <Link to="/discussions" className="back-link">
        <ArrowLeft size={16} strokeWidth={2.25} />
        All discussions
      </Link>

      {thread.hiddenAt && (
        <p className="hidden-notice" role="status">
          <strong>This discussion is hidden.</strong> An admin removed it from public view. Only its author and admins can
          see this page.
        </p>
      )}

      <motion.article
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease }}
      >
        <header>
          <h1>{thread.title}</h1>
          <div className="detail-byline">
            <Avatar user={author} />
            <Link to={`/profile/${author.username}`}>@{author.username}</Link>
            {author.school && <span className="detail-school">{author.school}</span>}
            <span className="detail-time">{timeAgo(thread.createdAt)}</span>
          </div>
        </header>

        <p className="description-text">{thread.body}</p>

        <footer className="discussion-actions">
          <UpvoteButton
            key={thread.id}
            path={`/api/discussions/${thread.id}/upvote`}
            what="discussion"
            initialCount={thread._count.upvotes}
            initialHasUpvoted={thread.upvotes?.length > 0}
          />
          {thread.tags.map((tag) => (
            <Link key={tag} to={`/discussions?topic=${encodeURIComponent(tag)}`} className="tech-tag">{tag}</Link>
          ))}
          <ReportButton target={{ threadId: thread.id }} what="discussion" ownerUsername={author.username} />
        </footer>
      </motion.article>

      <section className="comments-section" aria-label="Replies">
        <h2 className="section-label">
          <span>// replies</span>
          <span className="section-count">{replies.length}</span>
        </h2>

        {replies.length === 0 ? (
          <p className="comments-empty">No replies yet. Be the first to weigh in.</p>
        ) : (
          <ul className="comments-list">
            <AnimatePresence initial={false}>
              {replies.map((reply) => (
                <motion.li
                  key={reply.id}
                  className="comment-item"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, ease }}
                >
                  <Avatar user={reply.user} />
                  <div className="comment-body">
                    <div className="comment-meta">
                      <Link to={`/profile/${reply.user.username}`}>@{reply.user.username}</Link>
                      {reply.user.username === author.username && <span className="reply-op">author</span>}
                      <span>{timeAgo(reply.createdAt)}</span>
                      <ReportButton target={{ replyId: reply.id }} what="reply" ownerUsername={reply.user.username} />
                    </div>
                    <p className="comment-text">{reply.content}</p>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}

        {thread.hiddenAt ? null : token ? (
          <ReplyForm threadId={thread.id} onPosted={addReply} />
        ) : (
          <p className="login-prompt">
            <SignInLink>Sign in</SignInLink> to reply.
          </p>
        )}
      </section>
    </div>
  );
};
