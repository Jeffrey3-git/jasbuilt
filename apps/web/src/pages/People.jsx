import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ChevronDown, Handshake, Search, UserPlus } from 'lucide-react';
import { GH_SCHOOLS } from '@shared/index';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { apiGet } from '../lib/api';
import { PageHeader } from '../components/layout/PageHeader';
import { trackPointer } from '../components/projects/ProjectCard';
import { Avatar } from '../components/ui/Avatar';
import { SkeletonRows } from '../components/ui/Skeleton';
import { RequestError, StatusState } from '../components/ui/StatusState';

const listVariants = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } };
const cardVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } },
};
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const PersonCard = ({ person }) => (
  <motion.li className="person-card" variants={cardVariants} onPointerMove={trackPointer}>
    <div className="person-top">
      <Avatar user={person} letters={2} className="person-avatar" width={112} />
      <div className="person-identity">
        <h2><Link to={`/profile/${person.username}`}>{person.name}</Link></h2>
        <p>@{person.username} <span>{person.school}</span></p>
      </div>
    </div>
    {person.openToTeam && <p className="open-badge"><Handshake size={13} strokeWidth={2.25} aria-hidden="true" /> Open to teaming up</p>}
    {person.bio && <p className="person-bio">{person.bio}</p>}
    <ul className="skill-list" aria-label="Skills">
      {person.skills.map((skill) => <li key={skill} className="tech-tag">{skill}</li>)}
    </ul>
    <p className="person-record">
      {plural(person._count.projects, 'project')}
      {person._count.comments > 0 && <>, <strong>{plural(person._count.comments, 'helpful review')}</strong></>}
    </p>
  </motion.li>
);

export const People = () => {
  usePageTitle('People');
  const { token } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const school = params.get('school') || '';
  const open = params.get('open') === '1';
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

  const [list, setList] = useState(null); // { people, hasMore, page, filters }
  const [error, setError] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const retry = useCallback(() => setReloadKey((k) => k + 1), []);
  const filters = new URLSearchParams({ ...(query && { q: query }), ...(school && { school }), ...(open && { open: '1' }) }).toString();

  useEffect(() => {
    const controller = new AbortController();
    setList(null);
    setError(null);
    apiGet(`/api/users?${filters}`, { token, signal: controller.signal })
      .then((result) => (result.ok ? setList({ ...result.data, page: 1, filters }) : setError(result)))
      .catch(() => {}); // Aborted: the filters changed
    return () => controller.abort();
  }, [filters, token, reloadKey]);

  const loadMore = async () => {
    setLoadingMore(true);
    const page = list.page + 1;
    const result = await apiGet(`/api/users?${filters}&page=${page}`, { token });
    if (result.ok) {
      setList((current) => {
        if (current?.filters !== filters) return current; // The filters changed meanwhile
        const seen = new Set(current.people.map((p) => p.id));
        const fresh = result.data.people.filter((p) => !seen.has(p.id));
        return { ...current, people: [...current.people, ...fresh], hasMore: result.data.hasMore, page };
      });
    } else {
      toast.error(result.message);
    }
    setLoadingMore(false);
  };

  const addLink = (
    <Link to="/settings/skills" className="btn-brand">
      <UserPlus size={16} strokeWidth={2.25} />
      Add your skills
    </Link>
  );

  const renderList = () => {
    if (error) return <RequestError error={error} onRetry={retry} />;
    if (!list) return <SkeletonRows label="Loading people" />;
    if (list.people.length === 0) {
      return filters ? (
        <StatusState code="0" title="Nobody matches that yet" message="Try another skill, or a shorter search.">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              setSearch('');
              setQuery('');
              setParams({}, { replace: true });
            }}
          >
            Clear filters
          </button>
        </StatusState>
      ) : (
        <StatusState code="0" title="Be the first one here" message="Add your skills so other students can find you.">
          {addLink}
        </StatusState>
      );
    }
    return (
      <>
        <motion.ul className="people-grid" variants={listVariants} initial="hidden" animate="show">
          {list.people.map((person) => <PersonCard key={person.id} person={person} />)}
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
        command="~/people --find=teammate"
        title="People"
        subtitle="Find student devs by what they can do, and see what they've shipped."
        actions={addLink}
      />

      <section className="filter-bar" aria-label="Filter people">
        <label className="filter-search">
          <Search size={16} strokeWidth={2.25} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search people"
            placeholder="Search a skill or name"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div className="filter-select">
          <select aria-label="Filter by school" value={school} onChange={(e) => setParam('school', e.target.value)}>
            <option value="">All schools</option>
            {GH_SCHOOLS.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </div>
        <button type="button" className={`filter-chip ${open ? 'active' : ''}`} aria-pressed={open} onClick={() => setParam('open', open ? '' : '1')}>
          <Handshake size={14} strokeWidth={2.25} /> Open to teaming up
        </button>
      </section>

      {renderList()}
    </div>
  );
};
