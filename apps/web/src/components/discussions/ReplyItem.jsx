import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Reply as ReplyIcon } from 'lucide-react';
import { timeAgo } from '../../lib/time';
import { ReportButton } from '../moderation/ReportButton';
import { Avatar } from '../ui/Avatar';
import { Markdown } from '../ui/Markdown';
import { ReplyForm } from '../ui/ReplyForm';

const ease = [0.22, 1, 0.36, 1];

/** A list of replies, each with the answers to it underneath. Without `onReply`, they can only be read. */
export const ReplyList = ({ nodes, authorName, onReply, className }) => (
  <ul className={className}>
    <AnimatePresence initial={false}>
      {nodes.map((node) => (
        <ReplyItem key={node.reply.id} node={node} authorName={authorName} onReply={onReply} />
      ))}
    </AnimatePresence>
  </ul>
);

const ReplyItem = ({ node: { reply, children, answering }, authorName, onReply }) => {
  const [open, setOpen] = useState(false);

  return (
    <motion.li
      className="reply-node"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease }}
    >
      {reply.removed ? (
        <p className="reply-removed">This reply was removed.</p>
      ) : (
        <div className="comment-item">
          <Avatar user={reply.user} />
          <div className="comment-body">
            <div className="comment-meta">
              <Link to={`/profile/${reply.user.username}`}>@{reply.user.username}</Link>
              {reply.user.username === authorName && <span className="reply-op">author</span>}
              {answering && <span>to @{answering}</span>}
              <span>{timeAgo(reply.createdAt)}</span>
              <ReportButton target={{ replyId: reply.id }} what="reply" ownerUsername={reply.user.username} />
            </div>
            <Markdown className="comment-text">{reply.content}</Markdown>
            {onReply && (
              <button
                type="button"
                className="reply-button"
                aria-expanded={open}
                aria-label={open ? 'Cancel reply' : `Reply to @${reply.user.username}`}
                onClick={() => setOpen(!open)}
              >
                <ReplyIcon size={14} strokeWidth={2.25} />
                {open ? 'Cancel' : 'Reply'}
              </button>
            )}
            {open && onReply && (
              <ReplyForm
                autoFocus
                onSend={async (content) => {
                  await onReply(content, reply.id);
                  setOpen(false);
                }}
                label={`Your reply to @${reply.user.username}`}
                placeholder={`Reply to @${reply.user.username}…`}
                button="Reply"
                sent="Reply posted."
              />
            )}
          </div>
        </div>
      )}
      {children.length > 0 && (
        <ReplyList nodes={children} authorName={authorName} onReply={onReply} className="reply-children" />
      )}
    </motion.li>
  );
};
