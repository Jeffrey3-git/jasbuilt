import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowUpRight, Building2, CalendarDays, ChevronDown, Clock, MapPin, Plus, Search, Users } from 'lucide-react';
import { LOCATIONS, OPPORTUNITY_FIELDS, OPPORTUNITY_TYPES } from '@shared/index';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { apiGet } from '../lib/api';
import { formatDay } from '../lib/time';
import { PageHeader } from '../components/layout/PageHeader';
import { ReportButton } from '../components/moderation/ReportButton';
import { SafetyNotice } from '../components/opportunities/SafetyNotice';
import { trackPointer } from '../components/projects/ProjectCard';
import { SkeletonRows } from '../components/ui/Skeleton';
import { RequestError, StatusState } from '../components/ui/StatusState';

const listVariants = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } };
const cardVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } },
};

const DAY = 24 * 60 * 60 * 1000;
const isEvent = (type) => type === 'HACKATHON' || type === 'EVENT';

/** "today", "tomorrow" or "in 5 days" when it's a week away or less. */
const closingSoon = (iso) => {
  const days = Math.floor((new Date(iso) - Date.now()) / DAY);
  if (days > 7) return null;
  return days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
};

const OpportunityCard = ({ item }) => {
  const soon = item.deadline && closingSoon(item.deadline);
  const event = isEvent(item.type);
  return (
    <motion.li variants={cardVariants} className="opp-card" onPointerMove={trackPointer}>
      <div className="opp-main">
        <span className={`opp-type ${event ? 'is-event' : ''}`}>
          {OPPORTUNITY_TYPES.find((type) => type.id === item.type)?.label} / {item.field}
        </span>
        <h2>{item.title}</h2>
        <ul className="opp-facts">
          <li><Building2 size={14} aria-hidden="true" /> {item.organization}</li>
          <li><MapPin size={14} aria-hidden="true" /> {item.location}</li>
          {item.eventDate && <li><CalendarDays size={14} aria-hidden="true" /> {formatDay(item.eventDate)}</li>}
          {item.deadline && (
            <li className={soon ? 'is-soon' : ''}>
              <Clock size={14} aria-hidden="true" /> {soon ? `Closes ${soon}` : `Closes ${formatDay(item.deadline)}`}
            </li>
          )}
        </ul>
        <p className="opp-text">{item.description}</p>
        {item.tags.length > 0 && (
          <div className="opp-tags">
            {item.tags.map((tag) => <span key={tag} className="tech-tag">{tag}</span>)}
          </div>
        )}
      </div>
      <div className="opp-apply">
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-brand"
          aria-label={`${event ? 'Register for' : 'Apply for'} ${item.title}`}
        >
          {event ? 'Register' : 'Apply'} <ArrowUpRight size={15} strokeWidth={2.5} />
        </a>
        <span>on {new URL(item.url).hostname}</span>
        {item.type === 'HACKATHON' && (
          <Link to={`/opportunities/${item.id}/team`} className="btn-ghost btn-sm" aria-label={`Find teammates for ${item.title}`}>
            <Users size={14} strokeWidth={2.25} />
            Find teammates{item.lookingForTeam > 0 && ` (${item.lookingForTeam})`}
          </Link>
        )}
        <ReportButton target={{ opportunityId: item.id }} what="opportunity" />
      </div>
    </motion.li>
  );
};

const FilterSelect = ({ label, value, onChange, children }) => (
  <div className="filter-select">
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {children}
    </select>
    <ChevronDown size={15} aria-hidden="true" />
  </div>
);

export const Opportunities = () => {
  usePageTitle('Opportunities');
  const { isAuthenticated } = useAuth();
  const toast = useToast();

  // Filters live in the URL, so a filtered list can be shared.
  const [params, setParams] = useSearchParams();
  const get = (key) => params.get(key) || '';
  const setParam = (key) => (value) =>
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

  const [list, setList] = useState(null); // { opportunities, hasMore, page, filters }
  const [error, setError] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  const active = { type: get('type'), location: get('location'), field: get('field'), q: query };
  const filtered = Object.values(active).some(Boolean);
  const filters = new URLSearchParams(
    Object.entries({ ...active, sort: get('sort') }).filter(([, value]) => value)
  ).toString();

  useEffect(() => {
    const controller = new AbortController();
    setList(null);
    setError(null);
    apiGet(`/api/opportunities?${filters}`, { signal: controller.signal })
      .then((result) => (result.ok ? setList({ ...result.data, page: 1, filters }) : setError(result)))
      .catch(() => {}); // Aborted: the filters changed
    return () => controller.abort();
  }, [filters, reloadKey]);

  const loadMore = async () => {
    setLoadingMore(true);
    const page = list.page + 1;
    const result = await apiGet(`/api/opportunities?${filters}&page=${page}`);
    if (result.ok) {
      setList((current) => {
        if (current?.filters !== filters) return current; // The filters changed meanwhile
        const seen = new Set(current.opportunities.map((o) => o.id));
        const fresh = result.data.opportunities.filter((o) => !seen.has(o.id));
        return { ...current, opportunities: [...current.opportunities, ...fresh], hasMore: result.data.hasMore, page };
      });
    } else {
      toast.error(result.message);
    }
    setLoadingMore(false);
  };

  const clear = () => {
    setSearch('');
    setQuery('');
    setParams({}, { replace: true });
  };

  const shareLink = (
    <Link to="/opportunities/new" className="btn-brand">
      <Plus size={16} strokeWidth={2.25} />
      {isAuthenticated ? 'Share an opportunity' : 'Sign in to share'}
    </Link>
  );

  const renderList = () => {
    if (error) return <RequestError error={error} onRetry={retry} />;
    if (!list) return <SkeletonRows label="Loading opportunities" />;
    if (list.opportunities.length === 0) {
      return filtered ? (
        <StatusState code="0" title="Nothing matches that" message="Try fewer filters, or check back soon.">
          <button type="button" className="btn-ghost" onClick={clear}>Clear filters</button>
        </StatusState>
      ) : (
        <StatusState code="0" title="Nothing open right now" message="Seen an internship or a hackathon? Share it with everyone here.">
          {shareLink}
        </StatusState>
      );
    }
    return (
      <>
        <motion.ul className="thread-list" variants={listVariants} initial="hidden" animate="show">
          {list.opportunities.map((item) => <OpportunityCard key={item.id} item={item} />)}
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
        command="~/opportunities --open"
        title="Opportunities"
        subtitle="Internships, jobs, national service and hackathons for student devs across Ghana."
        actions={shareLink}
      />

      <SafetyNotice />

      <section className="filter-bar" aria-label="Filter opportunities">
        <label className="filter-search">
          <Search size={16} strokeWidth={2.25} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search opportunities"
            placeholder="Search roles or companies"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <FilterSelect label="Filter by type" value={active.type} onChange={setParam('type')}>
          <option value="">All types</option>
          {OPPORTUNITY_TYPES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </FilterSelect>
        <FilterSelect label="Filter by location" value={active.location} onChange={setParam('location')}>
          <option value="">Anywhere</option>
          {LOCATIONS.map((place) => <option key={place}>{place}</option>)}
        </FilterSelect>
        <FilterSelect label="Filter by field" value={active.field} onChange={setParam('field')}>
          <option value="">All fields</option>
          {OPPORTUNITY_FIELDS.map((field) => <option key={field}>{field}</option>)}
        </FilterSelect>
        <FilterSelect label="Sort opportunities" value={get('sort')} onChange={setParam('sort')}>
          <option value="">Newest</option>
          <option value="closing">Closing soon</option>
        </FilterSelect>
      </section>

      {renderList()}
    </div>
  );
};
