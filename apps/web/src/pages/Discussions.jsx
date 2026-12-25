import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ChevronDown, PenLine, Search } from 'lucide-react';
import { DISCUSSION_TOPICS } from '@shared/index';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { apiGet } from '../lib/api';
import { PageHeader } from '../components/layout/PageHeader';
import { ThreadRow } from '../components/discussions/ThreadRow';
import { SkeletonRows } from '../components/ui/Skeleton';
import { RequestError, StatusState } from '../components/ui/StatusState';

const listVariants = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } };

export const Discussions = () => {
  usePageTitle('Discussions');
  const { isAuthenticated, token } = useAuth();
  const toast = useToast();

  // Topic and sort live in the URL, so a filtered list can be shared.
  const [params, setParams] = useSearchParams();
  const tag = params.get('topic') || '';
  const sort = ['active', 'top'].includes(params.get('sort')) ? params.get('sort') : 'newest';
  const setParam = (key, value) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true }
    );

  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const [list, setList] = useState(null); // { threads, hasMore, page, filters }
  const [error, setError] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  const filters = new URLSearchParams({ sort, ...(tag && { tag }), ...(query && { q: query }) }).toString();

  useEffect(() => {
    const controller = new AbortController();
    setList(null);
    setError(null);
    apiGet(`/api/discussions?${filters}`, { token, signal: controller.signal })
      .then((result) => (result.ok ? setList({ ...result.data, page: 1, filters }) : setError(result)))
      .catch(() => {}); // Aborted: the filters changed
    return () => controller.abort();
  }, [filters, token, reloadKey]);

  const loadMore = async () => {
    setLoadingMore(true);
    const page = list.page + 1;
    const result = await apiGet(`/api/discussions?${filters}&page=${page}`, { token });
    if (result.ok) {
      setList((current) => {
        if (current?.filters !== filters) return current; // The filters changed meanwhile
        // A thread posted since the last page shifts the rest down; don't show one twice.
        const seen = new Set(current.threads.map((t) => t.id));
        const fresh = result.data.threads.filter((t) => !seen.has(t.id));
        return { ...current, threads: [...current.threads, ...fresh], hasMore: result.data.hasMore, page };
      });
    } else {
      toast.error(result.message);
    }
    setLoadingMore(false);
  };

  const startLink = (
    <Link to="/discussions/new" className="btn-brand">
      <PenLine size={16} strokeWidth={2.25} />
      {isAuthenticated ? 'Start a discussion' : 'Sign in to post'}
    </Link>
  );

  const renderList = () => {
    if (error) return <RequestError error={error} onRetry={retry} />;
    if (!list) return <SkeletonRows label="Loading discussions" />;
    if (list.threads.length === 0) {
      return tag || query ? (
        <StatusState code="0" title="Nothing matches that" message="Try another topic or a shorter search.">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              setSearch('');
              setQuery('');
              setParam('topic', '');
            }}
          >
            Clear filters
          </button>
        </StatusState>
      ) : (
        <StatusState code="0" title="No discussions yet" message="Ask the question you've been stuck on. Someone here has probably hit it too.">
          {startLink}
        </StatusState>
      );
    }
    return (
      <>
        <motion.ul className="thread-list" variants={listVariants} initial="hidden" animate="show">
          {list.threads.map((thread) => (
            <ThreadRow key={thread.id} thread={thread} />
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
    <div className="page-container discussions-page">
      <PageHeader
        command={`~/discussions --sort=${sort}`}
        title="Discussions"
        subtitle="Ask questions, compare tools and talk tech with student devs across Ghana."
        actions={startLink}
      />

      <section className="filter-bar" aria-label="Filter discussions">
        <label className="filter-search">
          <Search size={16} strokeWidth={2.25} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search discussions"
            placeholder="Search discussions or @devs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="filter-select">
          <select aria-label="Filter by topic" value={tag} onChange={(e) => setParam('topic', e.target.value)}>
            <option value="">All topics</option>
            {DISCUSSION_TOPICS.map((topic) => (
              <option key={topic} value={topic}>{topic}</option>
            ))}
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </div>
        <div className="filter-select">
          <select
            aria-label="Sort discussions"
            value={sort}
            onChange={(e) => setParam('sort', e.target.value === 'newest' ? '' : e.target.value)}
          >
            <option value="newest">Newest</option>
            <option value="active">Latest activity</option>
            <option value="top">Most upvoted</option>
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </div>
      </section>

      {renderList()}
    </div>
  );
};
