import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowUpRight, MapPin, Newspaper, Plus } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { apiGet } from '../lib/api';
import { timeAgo } from '../lib/time';
import { PageHeader } from '../components/layout/PageHeader';
import { trackPointer } from '../components/projects/ProjectCard';
import { SkeletonRows } from '../components/ui/Skeleton';
import { RequestError, StatusState } from '../components/ui/StatusState';

const listVariants = { hidden: {}, show: { transition: { staggerChildren: 0.04 } } };
const rowVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } },
};

export const News = () => {
  usePageTitle('Tech news');
  const toast = useToast();
  const { isAuthenticated } = useAuth();
  const [params, setParams] = useSearchParams();
  const local = params.get('local') === '1';
  const [list, setList] = useState(null); // { stories, hasMore, page }
  const [error, setError] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setList(null);
    setError(null);
    apiGet(`/api/news${local ? '?local=1' : ''}`, { signal: controller.signal })
      .then((result) => (result.ok ? setList({ ...result.data, page: 1 }) : setError(result)))
      .catch(() => {}); // Aborted
    return () => controller.abort();
  }, [reloadKey, local]);

  const loadMore = async () => {
    setLoadingMore(true);
    const page = list.page + 1;
    const result = await apiGet(`/api/news?page=${page}${local ? '&local=1' : ''}`);
    if (result.ok) {
      // A story published since the last page shifts the rest down; don't show one twice.
      const seen = new Set(list.stories.map((s) => s.id));
      const fresh = result.data.stories.filter((s) => !seen.has(s.id));
      setList({ stories: [...list.stories, ...fresh], hasMore: result.data.hasMore, page });
    } else {
      toast.error(result.message);
    }
    setLoadingMore(false);
  };

  const renderList = () => {
    if (error) return <RequestError error={error} onRetry={retry} />;
    if (!list) return <SkeletonRows label="Loading news" />;
    if (list.stories.length === 0) {
      return local ? (
        <StatusState
          icon={MapPin}
          title="No local stories yet"
          message="Seen tech news from Ghana or your campus? Suggest it and help get this going."
        />
      ) : (
        <StatusState icon={Newspaper} title="No stories yet" message="Fresh tech headlines will show up here soon." />
      );
    }
    return (
      <>
        <motion.ul className="thread-list" variants={listVariants} initial="hidden" animate="show">
          {list.stories.map((story) => (
            <motion.li key={story.id} variants={rowVariants} className="thread-row news-row" onPointerMove={trackPointer}>
              <div className="thread-main">
                <h2>
                  <a href={story.url} target="_blank" rel="noopener noreferrer" className="thread-title">
                    {story.title}
                  </a>
                </h2>
                <div className="thread-meta">
                  <span className="tech-tag">{story.source}</span>
                  {story.isLocal && <span className="local-tag"><MapPin size={12} aria-hidden="true" /> Local</span>}
                  <span>{timeAgo(story.publishedAt)}</span>
                </div>
              </div>
              <ArrowUpRight size={18} strokeWidth={2.25} className="news-arrow" aria-hidden="true" />
            </motion.li>
          ))}
        </motion.ul>
        {list.hasMore && (
          <div className="thread-more">
            <button type="button" className="btn-ghost" onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? 'Loading…' : 'Load more'}
            </button>
          </div>
        )}
      </>
    );
  };

  return (
    <div className="page-container">
      <PageHeader
        command="~/news --latest"
        title="Tech news"
        subtitle="Headlines from Africa and beyond, picked for student devs. Each one opens on the site that reported it."
        actions={
          <Link to="/news/suggest" className="btn-brand">
            <Plus size={16} strokeWidth={2.25} />
            {isAuthenticated ? 'Suggest a story' : 'Sign in to suggest'}
          </Link>
        }
      />
      <div className="filter-bar news-scope" role="group" aria-label="Filter news">
        <button type="button" className={`filter-chip ${local ? '' : 'active'}`} aria-pressed={!local} onClick={() => setParams({}, { replace: true })}>
          All news
        </button>
        <button type="button" className={`filter-chip ${local ? 'active' : ''}`} aria-pressed={local} onClick={() => setParams({ local: '1' }, { replace: true })}>
          <MapPin size={14} strokeWidth={2.25} /> Ghana &amp; campus
        </button>
      </div>
      {renderList()}
    </div>
  );
};
