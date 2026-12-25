import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { SignInLink } from '../components/ui/SignInLink';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  MessageSquareText,
  Link as LinkIcon,
  Check,
  CodeXml,
  ExternalLink,
  MessageCircle,
  Users,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { Screenshot } from '../components/ui/Screenshot';
import { apiGet, apiSend } from '../lib/api';
import { timeAgo } from '../lib/time';
import { ReportButton } from '../components/moderation/ReportButton';
import { Avatar } from '../components/ui/Avatar';
import { Markdown } from '../components/ui/Markdown';
import { UpvoteButton } from '../components/ui/UpvoteButton';
import { LoadingState, RequestError } from '../components/ui/StatusState';
import { HelpfulMark } from '../components/projects/HelpfulMark';
import { JoinButton } from '../components/projects/JoinButton';
import { OwnerActions } from '../components/projects/OwnerActions';
import { CommentForm, ReviewForm } from '../components/projects/ReviewForm';
import { webUrl } from '../lib/links';

const ease = [0.22, 1, 0.36, 1];

export const ProjectDetail = () => {
  const { id } = useParams();
  const { token, user } = useAuth();
  const toast = useToast();

  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  const [copied, setCopied] = useState(false);

  usePageTitle(project?.title || 'Project');

  useEffect(() => {
    const controller = new AbortController();

    (async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await apiGet(`/api/projects/${encodeURIComponent(id)}`, {
          signal: controller.signal,
          token,
        });
        if (result.ok) setProject(result.data);
        else setError(result);
        setLoading(false);
      } catch {
        // Aborted.
      }
    })();

    return () => controller.abort();
  }, [id, reloadKey, token]);

  const sendComment = async (content) => {
    const data = await apiSend('POST', `/api/projects/${id}/comments`, { token, body: { content } });
    // Fill in the author locally in case the API response omits it.
    const newComment = { ...data, user: data.user || { username: user?.username, name: user?.name } };
    setProject((prev) => ({ ...prev, comments: [newComment, ...(prev.comments || [])] }));
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      toast.success('Link copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy the link.');
    }
  };

  if (loading) {
    return (
      <div className="page-container">
        <LoadingState label="loading build" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-container">
        <RequestError
          error={error}
          onRetry={retry}
          notFoundTitle="This build doesn't exist"
          notFoundMessage="It may have been removed, or the link is broken."
        >
          <Link to="/" className="btn-ghost">
            Back to feed
          </Link>
        </RequestError>
      </div>
    );
  }

  const comments = project.comments || [];
  const isOwner = Boolean(user) && user.username === project.author?.username;

  return (
    <div className="page-container project-detail">
      <Link to="/" className="back-link">
        <ArrowLeft size={16} strokeWidth={2.25} />
        Back to feed
      </Link>

      {project.hiddenAt && (
        <p className="hidden-notice" role="status">
          <strong>This project is hidden.</strong> An admin removed it from public view. Only its author and admins can
          see this page.
        </p>
      )}

      <motion.header
        className="detail-header"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease }}
      >
        <div>
          {project.tags?.length > 0 && (
            <p className="page-command">
              <span className="page-command-prompt">$</span> stack: {project.tags.join(' + ')}
            </p>
          )}
          <h1>{project.title}</h1>
          <p className="detail-byline">
            by{' '}
            <Link to={`/profile/${project.author?.username}`}>@{project.author?.username}</Link>
            {project.author?.school && <span className="detail-school">{project.author.school}</span>}
            {project.createdAt && <span className="detail-time">{timeAgo(project.createdAt)}</span>}
          </p>
        </div>

        <div className="detail-actions">
          {webUrl(project.liveUrl) && (
            <a href={project.liveUrl} target="_blank" rel="noopener noreferrer" className="btn-brand">
              <ExternalLink size={15} strokeWidth={2.25} />
              Live demo
            </a>
          )}
          {webUrl(project.githubUrl) && (
            <a href={project.githubUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost">
              <CodeXml size={15} strokeWidth={2.25} />
              Source
            </a>
          )}
          <button type="button" className="btn-ghost btn-icon" onClick={handleCopyLink} aria-label="Copy link">
            {copied ? <Check size={15} strokeWidth={2.5} /> : <LinkIcon size={15} strokeWidth={2.25} />}
          </button>
          <OwnerActions project={project} />
        </div>
      </motion.header>

      <motion.div
        className="detail-media"
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, ease, delay: 0.1 }}
      >
        <Screenshot
          url={project.imageUrl}
          widths={[640, 1280]}
          sizes="(max-width: 1080px) 100vw, 1020px"
          alt={`${project.title} screenshot`}
        />
      </motion.div>

      <motion.div
        className="detail-layout"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease, delay: 0.2 }}
      >
        <div className="detail-main">
          <div className="section-label">
            <span>// about</span>
          </div>
          <Markdown className="description-text">{project.description}</Markdown>

          {project.feedbackRequest && (
            <div className="feedback-request-callout">
              <MessageSquareText size={18} strokeWidth={2.25} />
              <div>
                <strong>The builder wants feedback on</strong>
                <p>{project.feedbackRequest}</p>
              </div>
            </div>
          )}

          {project.lookingFor?.length > 0 && (
            <div className="feedback-request-callout">
              <Users size={18} strokeWidth={2.25} />
              <div>
                <strong>The builder is looking for</strong>
                <ul className="looking-roles">
                  {project.lookingFor.map((role) => (
                    <li key={role}>{role}</li>
                  ))}
                </ul>
                {project.lookingNote && <p>{project.lookingNote}</p>}
                <div className="join-action">
                  <JoinButton key={project.id} project={project} />
                </div>
              </div>
            </div>
          )}

          <section className="comments-section" aria-label="Comments">
            <div className="section-label">
              <span>// thread</span>
              <span className="section-count">{comments.length}</span>
            </div>

            {token ? (
              isOwner ? (
                <CommentForm onSend={sendComment} />
              ) : (
                <ReviewForm key={project.id} onSend={sendComment} startGuided={Boolean(project.feedbackRequest)} />
              )
            ) : (
              <p className="login-prompt">
                <SignInLink>Sign in</SignInLink> to join the thread.
              </p>
            )}

            {comments.length === 0 ? (
              <p className="comments-empty">No comments yet. Be the first reviewer.</p>
            ) : (
              <ul className="comments-list">
                <AnimatePresence initial={false}>
                  {comments.map((comment) => (
                    <motion.li
                      key={comment.id}
                      className="comment-item"
                      layout
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.35, ease }}
                    >
                      <Avatar user={comment.user} />
                      <div className="comment-body">
                        <p className="comment-meta">
                          <Link to={`/profile/${comment.user?.username}`}>@{comment.user?.username}</Link>
                          {comment.createdAt && <span>{timeAgo(comment.createdAt)}</span>}
                          <ReportButton
                            target={{ commentId: comment.id }}
                            what="comment"
                            ownerUsername={comment.user?.username}
                          />
                        </p>
                        <Markdown className="comment-text">{comment.content}</Markdown>
                        <HelpfulMark comment={comment} ownerUsername={project.author?.username} />
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </section>
        </div>

        <aside className="detail-aside">
          <div className="aside-stat">
            <UpvoteButton
              projectId={project.id}
              initialCount={project._count?.upvotes ?? 0}
              initialHasUpvoted={project.upvotes?.length > 0}
            />
            <span className="aside-label">
              {token ? 'upvotes' : <><SignInLink>Sign in</SignInLink> to upvote</>}
            </span>
          </div>
          <div className="aside-stat">
            <MessageCircle size={17} strokeWidth={2.25} className="aside-icon" />
            <div>
              <strong>{comments.length}</strong>
              <span>comments</span>
            </div>
          </div>
          {project.tags?.length > 0 && (
            <div className="aside-tags">
              {project.tags.map((tag) => (
                <span key={tag} className="tech-tag">
                  {tag}
                </span>
              ))}
            </div>
          )}
          <ReportButton target={{ projectId: project.id }} what="project" ownerUsername={project.author?.username} />
        </aside>
      </motion.div>
    </div>
  );
};
