import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Ban, Briefcase, Check, Eye, EyeOff, Flag, FolderGit2, ImageOff, MapPin, MessageSquareOff, MessagesSquare, Newspaper, Plus, RefreshCw, Search, ShieldCheck, Undo2, Users } from 'lucide-react';
import { OPPORTUNITY_TYPES } from '@shared/index';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { apiGet, apiSend } from '../lib/api';
import { formatDay } from '../lib/time';
import { responsiveImage } from '../lib/image';
import { PageHeader } from '../components/layout/PageHeader';
import { Avatar } from '../components/ui/Avatar';
import { SkeletonRows } from '../components/ui/Skeleton';
import { RequestError, StatusState } from '../components/ui/StatusState';
import { REPORT_REASONS } from '../components/moderation/reasons';

const TABS = [
  { id: 'reports', label: 'Reports', icon: Flag },
  { id: 'projects', label: 'Projects', icon: FolderGit2 },
  { id: 'threads', label: 'Discussions', icon: MessagesSquare },
  { id: 'comments', label: 'Comments', icon: MessageSquareOff },
  { id: 'opportunities', label: 'Opportunities', icon: Briefcase },
  { id: 'news', label: 'News', icon: Newspaper },
  { id: 'users', label: 'Users', icon: Users },
];

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const formatDate = (iso) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Loads an admin endpoint; `reload` refreshes in place without a loading flash. */
const useAdminData = (path) => {
  const { token } = useAuth();
  const [state, setState] = useState({ data: null, error: null });
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    apiGet(path, { token, signal: controller.signal })
      .then((result) => setState(result.ok ? { data: result.data, error: null } : { data: null, error: result }))
      .catch(() => {}); // Aborted
    return () => controller.abort();
  }, [path, token, version]);

  return { ...state, reload };
};

/** Runs one moderation action at a time and reports how it went. */
const useAction = (onDone) => {
  const { token } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const run = async (method, path, body, message) => {
    setBusy(true);
    try {
      const data = await apiSend(method, path, { token, body });
      toast.success(typeof message === 'function' ? message(data) : message);
      onDone();
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { busy, run };
};

const useSearch = () => {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  return { text, setText, query };
};

const SearchBox = ({ label, value, onChange }) => (
  <div className="filter-bar">
    <label className="filter-search">
      <Search size={16} strokeWidth={2.25} aria-hidden="true" />
      <input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  </div>
);

// What people can report. `api` is the admin path that hides one; an opportunity opens its own link.
const KINDS = {
  project: { api: 'projects', pageOf: (item) => `/projects/${item.id}` },
  comment: { api: 'comments', pageOf: (item) => `/projects/${item.projectId}` },
  thread: { api: 'threads', name: 'discussion', pageOf: (item) => `/discussions/${item.id}` },
  reply: { api: 'replies', pageOf: (item) => `/discussions/${item.threadId}` },
  joinRequest: { api: 'requests', name: 'private message', pageOf: (item) => `/projects/${item.project.id}` },
  teamPost: { api: 'team-posts', name: 'team post', pageOf: (item) => `/opportunities/${item.opportunityId}/team` },
  teamRequest: { api: 'team-requests', name: 'private message', pageOf: (item) => `/opportunities/${item.teamPost.opportunityId}/team` },
  opportunity: { api: 'opportunities', hide: { status: 'REJECTED' } },
};
const reported = (report) => {
  const kind = Object.keys(KINDS).find((key) => report[key]);
  return { kind, item: report[kind] };
};

const ReportsTab = ({ onChange }) => {
  const { data, error, reload } = useAdminData('/api/admin/reports');
  const { busy, run } = useAction(() => {
    reload();
    onChange();
  });

  // Several people can report the same thing; show it once.
  const groups = useMemo(() => {
    const byTarget = new Map();
    for (const report of data || []) {
      const key = reported(report).item.id;
      if (!byTarget.has(key)) byTarget.set(key, []);
      byTarget.get(key).push(report);
    }
    return [...byTarget.values()];
  }, [data]);

  if (error) return <RequestError error={error} onRetry={reload} />;
  if (!data) return <SkeletonRows count={3} />;
  if (groups.length === 0) {
    return <StatusState icon={ShieldCheck} title="All clear" message="There are no open reports to review." />;
  }

  return (
    <ul className="report-list">
      <AnimatePresence initial={false}>
        {groups.map((reports) => {
          const [first] = reports;
          const { kind, item } = reported(first);
          const { api, name = kind, pageOf, hide = { hidden: true } } = KINDS[kind];
          const author = item.author ?? item.user ?? item.submittedBy;
          const excerpt = item.description ?? item.body;

          return (
            <motion.li key={item.id} layout exit={{ opacity: 0, x: 40 }} className="report-item">
              <div className="report-target">
                <p className="report-kind">
                  {name} by{' '}
                  {author ? <Link to={`/profile/${author.username}`}>@{author.username}</Link> : 'a deleted account'}
                  <span className="report-count">
                    {plural(reports.length, 'report')}
                  </span>
                </p>
                {item.title ? <h2>{item.title}</h2> : <blockquote>{item.content ?? item.message ?? item.note ?? `Needs: ${item.needs.join(', ')}`}</blockquote>}
                {item.url && <p className="report-excerpt">{item.organization}, {item.url}</p>}
                {excerpt && <p className="report-excerpt">{excerpt}</p>}
              </div>

              <ul className="report-reasons">
                {reports.map((report) => (
                  <li key={report.id}>
                    <strong>{REPORT_REASONS[report.reason]}</strong>
                    {report.details && <span> “{report.details}”</span>}
                    <small>
                      @{report.reporter.username}, {formatDate(report.createdAt)}
                    </small>
                  </li>
                ))}
              </ul>

              <div className="admin-actions">
                {pageOf ? (
                  <Link to={pageOf(item)} className="btn-ghost btn-sm">
                    <Eye size={14} /> View
                  </Link>
                ) : (
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="btn-ghost btn-sm">
                    <Eye size={14} /> Open link
                  </a>
                )}
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  disabled={busy}
                  onClick={() => run('POST', `/api/admin/reports/${first.id}/dismiss`, null, 'Kept. The report is closed.')}
                >
                  <Check size={14} /> Keep it
                </button>
                <button
                  type="button"
                  className="btn-danger btn-sm"
                  disabled={busy}
                  onClick={() => run('PATCH', `/api/admin/${api}/${item.id}`, hide, `The ${name} is now hidden.`)}
                >
                  <EyeOff size={14} /> Hide {name}
                </button>
              </div>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
};

const ProjectsTab = ({ onChange }) => {
  const search = useSearch();
  const { data, error, reload } = useAdminData(`/api/admin/projects?q=${encodeURIComponent(search.query)}`);
  const { busy, run } = useAction(() => {
    reload();
    onChange();
  });

  return (
    <>
      <SearchBox label="Search by title or username" value={search.text} onChange={search.setText} />
      {error ? (
        <RequestError error={error} onRetry={reload} />
      ) : !data ? (
        <SkeletonRows />
      ) : data.length === 0 ? (
        <StatusState code="0" title="No projects found" />
      ) : (
        <ul className="admin-list">
          {data.map((project) => (
            <li key={project.id} className={project.hiddenAt ? 'is-off' : ''}>
              <img {...responsiveImage(project.imageUrl, [80, 160], '76px')} alt="" loading="lazy" />
              <div className="admin-main">
                <Link to={`/projects/${project.id}`}>{project.title}</Link>
                <p>
                  @{project.author.username}, {formatDate(project.createdAt)}
                </p>
              </div>
              {project._count.reports > 0 && <span className="admin-tag warn">{project._count.reports} open</span>}
              {project.hiddenAt && <span className="admin-tag">Hidden</span>}
              <button
                type="button"
                className={`${project.hiddenAt ? 'btn-ghost' : 'btn-danger'} btn-sm`}
                disabled={busy}
                aria-label={`${project.hiddenAt ? 'Restore' : 'Hide'} ${project.title}`}
                onClick={() =>
                  run(
                    'PATCH',
                    `/api/admin/projects/${project.id}`,
                    { hidden: !project.hiddenAt },
                    project.hiddenAt ? `"${project.title}" is public again.` : `"${project.title}" is now hidden.`
                  )
                }
              >
                {project.hiddenAt ? <Undo2 size={14} /> : <EyeOff size={14} />}
                {project.hiddenAt ? 'Restore' : 'Hide'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
};

const ThreadsTab = ({ onChange }) => {
  const search = useSearch();
  const { data, error, reload } = useAdminData(`/api/admin/threads?q=${encodeURIComponent(search.query)}`);
  const { busy, run } = useAction(() => {
    reload();
    onChange();
  });

  return (
    <>
      <SearchBox label="Search by title or username" value={search.text} onChange={search.setText} />
      {error ? (
        <RequestError error={error} onRetry={reload} />
      ) : !data ? (
        <SkeletonRows />
      ) : data.length === 0 ? (
        <StatusState code="0" title="No discussions found" />
      ) : (
        <ul className="admin-list">
          {data.map((thread) => {
            const hidden = Boolean(thread.hiddenAt);
            return (
              <li key={thread.id} className={hidden ? 'is-off' : ''}>
                <Avatar user={thread.author} />
                <div className="admin-main">
                  <Link to={`/discussions/${thread.id}`}>{thread.title}</Link>
                  <p>
                    @{thread.author.username}, {formatDate(thread.createdAt)}
                  </p>
                </div>
                {thread._count.reports > 0 && <span className="admin-tag warn">{thread._count.reports} open</span>}
                {hidden && <span className="admin-tag">Hidden</span>}
                <button
                  type="button"
                  className={`${hidden ? 'btn-ghost' : 'btn-danger'} btn-sm`}
                  disabled={busy}
                  aria-label={`${hidden ? 'Restore' : 'Hide'} ${thread.title}`}
                  onClick={() =>
                    run(
                      'PATCH',
                      `/api/admin/threads/${thread.id}`,
                      { hidden: !hidden },
                      `"${thread.title}" is ${hidden ? 'public again' : 'now hidden'}.`
                    )
                  }
                >
                  {hidden ? <Undo2 size={14} /> : <EyeOff size={14} />}
                  {hidden ? 'Restore' : 'Hide'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
};

// Comments and replies are hidden from the reports list; this is where that gets undone.
const CommentsTab = ({ onChange }) => {
  const search = useSearch();
  const { data, error, reload } = useAdminData(`/api/admin/comments?q=${encodeURIComponent(search.query)}`);
  const { busy, run } = useAction(() => {
    reload();
    onChange();
  });

  return (
    <>
      <SearchBox label="Search by text or username" value={search.text} onChange={search.setText} />
      {error ? (
        <RequestError error={error} onRetry={reload} />
      ) : !data ? (
        <SkeletonRows />
      ) : data.length === 0 ? (
        <StatusState
          code="0"
          title={search.query ? 'No hidden comments found' : 'No hidden comments'}
          message={search.query ? undefined : 'Comments and replies you hide from a report show up here, so you can restore them.'}
        />
      ) : (
        <ul className="admin-list">
          {data.map((comment) => {
            const kind = comment.thread ? 'reply' : 'comment';
            const parent = comment.thread ?? comment.project;
            return (
              <li key={comment.id}>
                <Avatar user={comment.user} />
                <div className="admin-main">
                  <blockquote>{comment.content}</blockquote>
                  <p>
                    <Link to={`/profile/${comment.user.username}`}>@{comment.user.username}</Link> on{' '}
                    <Link to={`/${comment.thread ? 'discussions' : 'projects'}/${parent.id}`}>{parent.title}</Link>, hidden{' '}
                    {formatDate(comment.hiddenAt)}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  disabled={busy}
                  aria-label={`Restore ${kind} by @${comment.user.username}`}
                  onClick={() =>
                    run('PATCH', `/api/admin/${KINDS[kind].api}/${comment.id}`, { hidden: false }, `The ${kind} is public again.`)
                  }
                >
                  <Undo2 size={14} />
                  Restore
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
};

/** Switches a review list between statuses, such as waiting and published. */
const ViewChips = ({ views, view, onChange }) =>
  Object.entries(views).map(([status, label]) => (
    <button
      key={status}
      type="button"
      className={`filter-chip ${view === status ? 'active' : ''}`}
      aria-pressed={view === status}
      onClick={() => onChange(status)}
    >
      {label}
    </button>
  ));

const OPPORTUNITY_VIEWS = { PENDING: 'To review', PUBLISHED: 'Published', REJECTED: 'Rejected' };
const typeLabel = (type) => OPPORTUNITY_TYPES.find((t) => t.id === type)?.label;

// Opened by hand: some of these sites don't allow automatic collection.
const PLACES_TO_LOOK = [
  { name: 'GDG Accra', url: 'https://gdg.community.dev/gdg-accra/', about: 'Google developer events in Accra' },
  { name: 'Eventbrite', url: 'https://www.eventbrite.com/d/ghana--accra/hackathon/', about: 'hackathons listed in Accra' },
  { name: 'Devpost', url: 'https://devpost.com/hackathons', about: 'search it for Ghana' },
  { name: 'Zindi', url: 'https://zindi.world/competitions', about: 'data and AI competitions' },
  { name: 'MLH', url: 'https://www.mlh.com/events', about: 'student hackathons, many online' },
];

const WhereToLook = () => (
  <details className="where-to-look">
    <summary>Where to look for hackathons</summary>
    <ul>
      {PLACES_TO_LOOK.map(({ name, url, about }) => (
        <li key={name}>
          <a href={url} target="_blank" rel="noopener noreferrer">{name}</a>: {about}
        </li>
      ))}
    </ul>
    <p>
      Found a good one? Check it on the organiser&apos;s own site, then{' '}
      <Link to="/opportunities/new">add it</Link> with a link to that page.
    </p>
  </details>
);

const OpportunitiesTab = ({ onChange }) => {
  const [view, setView] = useState('PENDING');
  const { data, error, reload } = useAdminData(`/api/admin/opportunities?status=${view}`);
  const { busy, run } = useAction(() => {
    reload();
    onChange();
  });
  const move = (item, status, message) => run('PATCH', `/api/admin/opportunities/${item.id}`, { status }, message);

  return (
    <>
      <div className="filter-bar news-filters">
        <ViewChips views={OPPORTUNITY_VIEWS} view={view} onChange={setView} />
      </div>
      <WhereToLook />
      {error ? (
        <RequestError error={error} onRetry={reload} />
      ) : !data ? (
        <SkeletonRows />
      ) : data.length === 0 ? (
        <StatusState
          icon={Briefcase}
          title={view === 'PENDING' ? 'All caught up' : 'Nothing here yet'}
          message={view === 'PENDING' ? 'Opportunities people share will wait here for your check.' : undefined}
        />
      ) : (
        <ul className="admin-list news-review">
          {data
            .filter((item) => item.status === view) // The last view's list shows until the new one loads
            .map((item) => (
              <li key={item.id}>
                <div className="admin-main">
                  <a href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a>
                  {new Date(item.expiresAt) < new Date() && <span className="admin-tag">closed</span>}
                  <p>
                    {typeLabel(item.type)}, {item.field}, {item.organization}, {item.location}. Shared by{' '}
                    {item.submittedBy ? `@${item.submittedBy.username}` : 'a deleted account'}.
                  </p>
                  <p>
                    {item.eventDate && `Takes place ${formatDay(item.eventDate)}. `}
                    {item.deadline ? `Closes ${formatDay(item.deadline)}.` : 'No deadline given.'}
                  </p>
                  <p className="review-link">{item.url}</p>
                  <p className="review-text">{item.description}</p>
                </div>
                {view !== 'REJECTED' && (
                  <button
                    type="button"
                    className={`${view === 'PUBLISHED' ? 'btn-danger' : 'btn-ghost'} btn-sm`}
                    disabled={busy}
                    aria-label={`${view === 'PUBLISHED' ? 'Take down' : 'Reject'} ${item.title}`}
                    onClick={() => move(item, 'REJECTED', view === 'PUBLISHED' ? 'Taken off the page.' : 'Rejected.')}
                  >
                    <EyeOff size={14} /> {view === 'PUBLISHED' ? 'Take down' : 'Reject'}
                  </button>
                )}
                {view !== 'PUBLISHED' && (
                  <button
                    type="button"
                    className="btn-brand btn-sm"
                    disabled={busy}
                    aria-label={`Publish ${item.title}`}
                    onClick={() => move(item, 'PUBLISHED', 'Published on the opportunities page.')}
                  >
                    <Check size={14} /> Publish
                  </button>
                )}
              </li>
            ))}
        </ul>
      )}
    </>
  );
};

const NEWS_VIEWS = { PENDING: 'To review', PUBLISHED: 'Published', SKIPPED: 'Skipped' };

const fetchedMessage = ({ added, failed }) =>
  (added ? `${plural(added, 'new headline')} to review.` : 'Nothing new right now.') +
  (failed.length ? ` Couldn't reach ${failed.join(', ')}.` : '');

const NewsForm = ({ onPosted }) => {
  const [story, setStory] = useState({ title: '', url: '', source: '', isLocal: false });
  const { busy, run } = useAction(onPosted);
  const field = (name) => ({
    id: `news-${name}`,
    value: story[name],
    onChange: (e) => setStory({ ...story, [name]: e.target.value }),
  });

  const submit = async (e) => {
    e.preventDefault();
    await run('POST', '/api/admin/news', story, 'Your story is on the news page.');
  };

  return (
    <form className="news-form" onSubmit={submit}>
      <div className="news-field news-wide">
        <label htmlFor="news-title">Headline</label>
        <input {...field('title')} type="text" required maxLength={200} autoFocus />
      </div>
      <div className="news-field">
        <label htmlFor="news-url">Link</label>
        <input {...field('url')} type="url" required placeholder="https://" />
      </div>
      <div className="news-field">
        <label htmlFor="news-source">
          Source <span>optional</span>
        </label>
        <input {...field('source')} type="text" maxLength={60} placeholder="Uses the site's address if empty" />
      </div>
      <label className="check-line news-wide">
        <input type="checkbox" checked={story.isLocal} onChange={(e) => setStory({ ...story, isLocal: e.target.checked })} />
        It's about Ghana or a campus here
      </label>
      <button type="submit" className="btn-brand" disabled={busy}>
        {busy ? 'Posting…' : 'Post story'}
      </button>
    </form>
  );
};

const NewsTab = ({ onChange }) => {
  const [view, setView] = useState('PENDING');
  const [writing, setWriting] = useState(false);
  const { data, error, reload } = useAdminData(`/api/admin/news?status=${view}`);
  const refresh = () => {
    reload();
    onChange();
  };
  const { busy, run } = useAction(refresh);
  const move = (story, status, message) => run('PATCH', `/api/admin/news/${story.id}`, { status }, message);

  return (
    <>
      <div className="filter-bar news-filters">
        <ViewChips views={NEWS_VIEWS} view={view} onChange={setView} />
        <button
          type="button"
          className="btn-ghost"
          disabled={busy}
          onClick={() => run('POST', '/api/admin/news/fetch', undefined, fetchedMessage)}
        >
          <RefreshCw size={14} /> {busy ? 'Working…' : 'Check for news'}
        </button>
        <button type="button" className="btn-ghost" aria-expanded={writing} onClick={() => setWriting(!writing)}>
          {writing ? 'Cancel' : <><Plus size={14} /> Post a story</>}
        </button>
      </div>
      {writing && (
        <NewsForm
          onPosted={() => {
            setWriting(false);
            setView('PUBLISHED');
            refresh();
          }}
        />
      )}
      {view === 'SKIPPED' && (
        <p className="news-note">Skipped and taken-down stories are deleted after 7 days. Publish one to keep it.</p>
      )}
      {error ? (
        <RequestError error={error} onRetry={reload} />
      ) : !data ? (
        <SkeletonRows />
      ) : data.length === 0 ? (
        <StatusState
          icon={Newspaper}
          title={view === 'PENDING' ? 'All caught up' : 'Nothing here yet'}
          message={view === 'PENDING' ? 'New headlines arrive about once a day.' : undefined}
        />
      ) : (
        <ul className="admin-list news-review">
          {data
            .filter((story) => story.status === view) // The last view's list shows until the new one loads
            .map((story) => (
              <li key={story.id}>
                <div className="admin-main">
                  <a href={story.url} target="_blank" rel="noopener noreferrer">{story.title}</a>
                  <p>
                    {story.source}, {formatDate(story.publishedAt)}
                    {story.submittedBy && `, suggested by @${story.submittedBy.username}`}
                  </p>
                </div>
                <button
                  type="button"
                  className={`btn-ghost btn-sm local-toggle ${story.isLocal ? 'active' : ''}`}
                  disabled={busy}
                  aria-pressed={story.isLocal}
                  aria-label={`Ghana & campus: ${story.title}`}
                  title="Show under Ghana & campus"
                  onClick={() =>
                    run('PATCH', `/api/admin/news/${story.id}`, { isLocal: !story.isLocal },
                      story.isLocal ? 'Removed from Ghana & campus.' : 'Added to Ghana & campus.')
                  }
                >
                  <MapPin size={14} /> Local
                </button>
                {view === 'PENDING' && (
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    disabled={busy}
                    aria-label={`Skip ${story.title}`}
                    onClick={() => move(story, 'SKIPPED', 'Skipped.')}
                  >
                    <EyeOff size={14} /> Skip
                  </button>
                )}
                {view === 'PUBLISHED' ? (
                  <button
                    type="button"
                    className="btn-danger btn-sm"
                    disabled={busy}
                    aria-label={`Take down ${story.title}`}
                    onClick={() => move(story, 'SKIPPED', 'Taken off the news page.')}
                  >
                    <EyeOff size={14} /> Take down
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-brand btn-sm"
                    disabled={busy}
                    aria-label={`Publish ${story.title}`}
                    onClick={() => move(story, 'PUBLISHED', 'Published on the news page.')}
                  >
                    <Check size={14} /> Publish
                  </button>
                )}
              </li>
            ))}
        </ul>
      )}
    </>
  );
};

const UsersTab = ({ onChange }) => {
  const search = useSearch();
  const { data, error, reload } = useAdminData(`/api/admin/users?q=${encodeURIComponent(search.query)}`);
  const { busy, run } = useAction(() => {
    reload();
    onChange();
  });

  return (
    <>
      <SearchBox label="Search by name or username" value={search.text} onChange={search.setText} />
      {error ? (
        <RequestError error={error} onRetry={reload} />
      ) : !data ? (
        <SkeletonRows />
      ) : data.length === 0 ? (
        <StatusState code="0" title="No users found" />
      ) : (
        <ul className="admin-list">
          {data.map((user) => (
            <li key={user.id} className={user.suspendedAt ? 'is-off' : ''}>
              <Avatar user={user} />
              <div className="admin-main">
                <Link to={`/profile/${user.username}`}>@{user.username}</Link>
                <p>
                  {user.name}, {user.school}. {plural(user._count.projects, 'build')}, {plural(user._count.comments, 'comment')}
                </p>
              </div>
              {user.avatarUrl && (
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  disabled={busy}
                  aria-label={`Remove photo of @${user.username}`}
                  onClick={() => {
                    if (!window.confirm(`Remove @${user.username}'s photo? Their initials will show instead.`)) return;
                    run('DELETE', `/api/admin/users/${user.id}/avatar`, undefined, `Removed @${user.username}'s photo.`);
                  }}
                >
                  <ImageOff size={14} />
                  Remove photo
                </button>
              )}
              {user.role === 'ADMIN' ? (
                <span className="admin-tag brand">Admin</span>
              ) : (
                <>
                  {user.suspendedAt && <span className="admin-tag">Suspended</span>}
                  <button
                    type="button"
                    className={`${user.suspendedAt ? 'btn-ghost' : 'btn-danger'} btn-sm`}
                    disabled={busy}
                    aria-label={`${user.suspendedAt ? 'Unsuspend' : 'Suspend'} @${user.username}`}
                    onClick={() => {
                      if (
                        !user.suspendedAt &&
                        !window.confirm(`Suspend @${user.username}? They won't be able to sign in or post until you lift it.`)
                      ) {
                        return;
                      }
                      run(
                        'PATCH',
                        `/api/admin/users/${user.id}`,
                        { suspended: !user.suspendedAt },
                        user.suspendedAt ? `@${user.username} can sign in again.` : `@${user.username} is suspended.`
                      );
                    }}
                  >
                    {user.suspendedAt ? <Undo2 size={14} /> : <Ban size={14} />}
                    {user.suspendedAt ? 'Unsuspend' : 'Suspend'}
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
};

export const Admin = () => {
  usePageTitle('Admin');
  const [tab, setTab] = useState('reports');
  const { data: stats, reload: reloadStats } = useAdminData('/api/admin/stats');

  const cards = [
    { label: 'open reports', value: stats?.openReports },
    { label: 'users', value: stats?.users },
    { label: 'projects', value: stats?.projects },
    { label: 'discussions', value: stats?.discussions },
    { label: 'hidden projects', value: stats?.hiddenProjects },
    { label: 'suspended users', value: stats?.suspendedUsers },
  ];
  const Tab = { reports: ReportsTab, projects: ProjectsTab, threads: ThreadsTab, comments: CommentsTab, opportunities: OpportunitiesTab, news: NewsTab, users: UsersTab }[tab];
  const waiting = { reports: stats?.openReports, opportunities: stats?.pendingOpportunities, news: stats?.pendingNews };

  return (
    <div className="page-container admin-page">
      <PageHeader
        command="sudo jasbuilt admin"
        title="Moderation"
        subtitle="Keep JASBuilt credible. You can restore hidden posts and suspended accounts, but not hidden private messages."
      />

      <dl className="admin-stats">
        {cards.map((card) => (
          <div key={card.label}>
            <dt>{card.label}</dt>
            <dd>{card.value ?? '—'}</dd>
          </div>
        ))}
      </dl>

      <div className="admin-tabs" role="group" aria-label="Admin sections">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
            <Icon size={15} strokeWidth={2.25} />
            {label}
            {waiting[id] > 0 && <span className="report-count">{waiting[id]}</span>}
            {tab === id && <motion.span layoutId="admin-tab" className="admin-tab-indicator" />}
          </button>
        ))}
      </div>

      <Tab onChange={reloadStats} />
    </div>
  );
};
