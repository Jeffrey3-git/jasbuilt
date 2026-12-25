import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { MessageCircle } from 'lucide-react';
import { timeAgo } from '../../lib/time';
import { plainText } from '../../lib/markdown';
import { trackPointer } from '../projects/ProjectCard';
import { Avatar } from '../ui/Avatar';
import { UpvoteButton } from '../ui/UpvoteButton';

const rowVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } },
};

/** One thread in the list. The title link covers the whole row (see .thread-title). */
export const ThreadRow = ({ thread }) => {
  const replies = thread._count.replies;

  return (
    <motion.li variants={rowVariants} className="thread-row" onPointerMove={trackPointer}>
      <Avatar user={thread.author} />
      <div className="thread-main">
        <h2>
          <Link to={`/discussions/${thread.id}`} className="thread-title">
            {thread.title}
          </Link>
        </h2>
        <p className="thread-excerpt">{plainText(thread.body)}</p>
        <div className="thread-meta">
          {thread.tags.map((tag) => (
            <span key={tag} className="tech-tag">{tag}</span>
          ))}
          <span>
            <Link to={`/profile/${thread.author.username}`}>@{thread.author.username}</Link> · {timeAgo(thread.createdAt)}
          </span>
          {replies > 0 && <span>last reply {timeAgo(thread.lastActivityAt)}</span>}
        </div>
      </div>
      <div className="thread-stats">
        <UpvoteButton
          path={`/api/discussions/${thread.id}/upvote`}
          what="discussion"
          initialCount={thread._count.upvotes}
          initialHasUpvoted={thread.upvotes?.length > 0}
        />
        <span className="thread-replies" title={`${replies} ${replies === 1 ? 'reply' : 'replies'}`}>
          <MessageCircle size={14} strokeWidth={2.25} aria-hidden="true" />
          {replies}
          <span className="sr-only"> {replies === 1 ? 'reply' : 'replies'}</span>
        </span>
      </div>
    </motion.li>
  );
};
