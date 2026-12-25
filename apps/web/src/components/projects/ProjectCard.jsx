import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { MessageCircle, MessageSquareText, CodeXml, Users } from 'lucide-react';
import { Screenshot } from '../ui/Screenshot';
import { UpvoteButton } from '../ui/UpvoteButton';
import { plainText } from '../../lib/markdown';
import { webUrl } from '../../lib/links';

const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800';

export const gridVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};

const cardVariants = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } },
};

// Cursor-following glow: write CSS variables directly, no re-render.
export const trackPointer = (e) => {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
};

/**
 * `author` overrides project.author (profile responses omit it per project).
 */
export const ProjectCard = ({ project, author = project.author }) => {
  const navigate = useNavigate();
  const open = () => navigate(`/projects/${project.id}`);

  return (
    <motion.article
      variants={cardVariants}
      className="project-card"
      onClick={open}
      onPointerMove={trackPointer}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          open();
        }
      }}
      tabIndex={0}
      role="link"
      aria-label={`Open ${project.title}`}
    >
      <div className="card-image-wrapper">
        <Screenshot
          url={project.imageUrl}
          widths={[400, 800]}
          sizes="(max-width: 760px) 100vw, 380px"
          alt={`${project.title} screenshot`}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.removeAttribute('srcset');
            e.currentTarget.src = FALLBACK_IMAGE;
          }}
        />
        {author?.school && <span className="school-badge">{author.school}</span>}
        {project.feedbackRequest && (
          <span className="feedback-request-badge">
            <MessageSquareText size={12} strokeWidth={2.25} />
            Wants feedback
          </span>
        )}
      </div>

      <div className="card-body">
        <div className="card-header">
          <h3>{project.title}</h3>
          {author?.username && <p className="author-tag">@{author.username}</p>}
        </div>

        <p className="card-description">{plainText(project.description)}</p>

        {project.lookingFor?.length > 0 && (
          <p className="card-looking">
            <Users size={14} strokeWidth={2.25} aria-hidden="true" />
            <span>
              Looking for <strong>{project.lookingFor.slice(0, 2).join(', ')}</strong>
              {project.lookingFor.length > 2 && ` +${project.lookingFor.length - 2}`}
            </span>
          </p>
        )}

        {project.tags?.length > 0 && (
          <div className="card-tags">
            {project.tags.map((tag) => (
              <span key={tag} className="tech-tag">
                {tag}
              </span>
            ))}
          </div>
        )}

        <div className="card-footer" onClick={(e) => e.stopPropagation()}>
          <div className="stats-group">
            <UpvoteButton
              projectId={project.id}
              initialCount={project._count?.upvotes ?? 0}
              initialHasUpvoted={project.upvotes?.length > 0}
            />
            <span className="stat-pill comment-pill" title="Comments">
              <MessageCircle size={14} strokeWidth={2.25} />
              {project._count?.comments ?? 0}
            </span>
          </div>

          {webUrl(project.githubUrl) && (
            <a
              href={project.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-github-link"
            >
              <CodeXml size={14} strokeWidth={2.25} />
              Source
            </a>
          )}
        </div>
      </div>
    </motion.article>
  );
};
