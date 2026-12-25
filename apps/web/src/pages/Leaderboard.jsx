import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowBigUp, MessageCircle, Crown, Rocket } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePageTitle } from '../hooks/usePageTitle';
import { Screenshot } from '../components/ui/Screenshot';
import { apiGet } from '../lib/api';
import { PageHeader } from '../components/layout/PageHeader';
import { SkeletonRows } from '../components/ui/Skeleton';
import { StatusState, RequestError } from '../components/ui/StatusState';
import { trackPointer } from '../components/projects/ProjectCard';

const ease = [0.22, 1, 0.36, 1];

// Visual order on the podium: 2nd, 1st, 3rd.
const PODIUM_ORDER = [1, 0, 2];

const PodiumCard = ({ project, rank, delay }) => {
  const navigate = useNavigate();

  return (
    <motion.button
      type="button"
      className={`podium-card podium-${rank}`}
      onClick={() => navigate(`/projects/${project.id}`)}
      onPointerMove={trackPointer}
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease, delay }}
    >
      <span className="podium-rank">
        {rank === 1 && <Crown size={16} strokeWidth={2.25} />}#{rank}
      </span>
      <div className="podium-thumb">
        <Screenshot url={project.imageUrl} widths={[400, 800]} sizes="(max-width: 720px) 100vw, 340px" alt="" />
      </div>
      <h3>{project.title}</h3>
      <p className="podium-author">
        @{project.author?.username}
        {project.author?.school && <span> · {project.author.school}</span>}
      </p>
      <span className="podium-votes">
        <ArrowBigUp size={16} strokeWidth={2.5} />
        {project._count?.upvotes || 0}
      </span>
      <span className="podium-base" aria-hidden="true" />
    </motion.button>
  );
};

export function Leaderboard() {
  usePageTitle('Leaderboard');
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [rankedBuilds, setRankedBuilds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    const controller = new AbortController();

    (async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await apiGet('/api/projects/leaderboard', { signal: controller.signal });
        if (result.ok) setRankedBuilds(result.data);
        else setError(result);
        setLoading(false);
      } catch {
        // Aborted on unmount.
      }
    })();

    return () => controller.abort();
  }, [reloadKey]);

  const podium = rankedBuilds.slice(0, 3);
  const rest = rankedBuilds.slice(3);

  const renderBody = () => {
    if (loading) return <SkeletonRows />;
    if (error) return <RequestError error={error} onRetry={retry} />;

    if (rankedBuilds.length === 0) {
      return (
        <StatusState
          code="0"
          title="No rankings yet"
          message="The board fills up as people upvote builds on the feed."
        >
          <Link to={isAuthenticated ? '/submit' : '/'} className="btn-brand">
            <Rocket size={16} strokeWidth={2.25} />
            {isAuthenticated ? 'Ship a build' : 'Browse the feed'}
          </Link>
        </StatusState>
      );
    }

    return (
      <>
        <section className="podium" aria-label="Top three builds">
          {PODIUM_ORDER.filter((i) => podium[i]).map((i) => (
            <PodiumCard
              key={podium[i].id}
              project={podium[i]}
              rank={i + 1}
              delay={0.15 + i * 0.12}
            />
          ))}
        </section>

        {rest.length > 0 && (
          <ol className="leaderboard-list" start={4}>
            {rest.map((project, index) => (
              <motion.li
                key={project.id}
                className="leaderboard-row"
                onClick={() => navigate(`/projects/${project.id}`)}
                onPointerMove={trackPointer}
                initial={{ opacity: 0, x: -16 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.45, ease, delay: Math.min(index * 0.04, 0.3) }}
              >
                <span className="rank-number">{String(index + 4).padStart(2, '0')}</span>

                <Screenshot url={project.imageUrl} widths={[80, 160]} sizes="76px" alt="" className="row-thumb" loading="lazy" />

                <div className="project-details-col">
                  <h3>
                    <Link to={`/projects/${project.id}`} onClick={(e) => e.stopPropagation()}>
                      {project.title}
                    </Link>
                  </h3>
                  <p>
                    <Link
                      to={`/profile/${project.author?.username}`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      @{project.author?.username}
                    </Link>
                    {project.author?.school && (
                      <span className="school-text"> · {project.author.school}</span>
                    )}
                  </p>
                </div>

                <div className="metrics-col">
                  <span className="metric-pill upvotes" title="Upvotes">
                    <ArrowBigUp size={15} strokeWidth={2.5} />
                    {project._count?.upvotes || 0}
                  </span>
                  <span className="metric-pill comments" title="Comments">
                    <MessageCircle size={14} strokeWidth={2.25} />
                    {project._count?.comments || 0}
                  </span>
                </div>
              </motion.li>
            ))}
          </ol>
        )}
      </>
    );
  };

  return (
    <div className="leaderboard-container">
      <PageHeader
        command="~/leaderboard --sort=upvotes"
        title="Top builds"
        subtitle="The 20 most upvoted projects of all time. Ship something good and climb."
      />
      {renderBody()}
    </div>
  );
}
