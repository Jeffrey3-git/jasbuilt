import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Inbox, Pencil, Send, UserCheck } from 'lucide-react';
import { TEAM_ROLES } from '@shared/index';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { apiGet, apiSend } from '../lib/api';
import { formatDay } from '../lib/time';
import { PageHeader } from '../components/layout/PageHeader';
import { ReportButton } from '../components/moderation/ReportButton';
import { Avatar } from '../components/ui/Avatar';
import { Dialog } from '../components/ui/Dialog';
import { LoadingState, RequestError, StatusState } from '../components/ui/StatusState';

const ASKED = { PENDING: 'You asked to team up', ACCEPTED: "You're teammates", DECLINED: "They aren't taking this further" };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const Roles = ({ label, roles }) => (
  <div className="team-roles">
    <span>{label}</span>
    <ul className="skill-list" aria-label={label}>
      {roles.map((role) => <li key={role} className="tech-tag">{role}</li>)}
    </ul>
  </div>
);

const RolePicker = ({ label, value, onChange }) => (
  <div className="form-group" role="group" aria-label={label}>
    <span className="form-label">{label}</span>
    <div className="tags-grid">
      {TEAM_ROLES.map((role) => {
        const active = value.includes(role);
        return (
          <button
            type="button"
            key={role}
            className={`tag-chip ${active ? 'active' : ''}`}
            aria-pressed={active}
            onClick={() => onChange(active ? value.filter((r) => r !== role) : [...value, role])}
          >
            {role}
          </button>
        );
      })}
    </div>
  </div>
);

const PostForm = ({ mine, busy, onSave, onCancel }) => {
  const [form, setForm] = useState({ brings: mine?.brings ?? [], needs: mine?.needs ?? [], note: mine?.note ?? '' });
  const set = (field) => (value) => setForm((current) => ({ ...current, [field]: value }));
  const submit = (e) => {
    e.preventDefault();
    onSave(form);
  };
  return (
    <div className="submit-container team-form">
      <form className="submit-card" onSubmit={submit}>
        <RolePicker label="What you bring" value={form.brings} onChange={set('brings')} />
        <RolePicker label="Who you need" value={form.needs} onChange={set('needs')} />
        <div className="form-group">
          <label htmlFor="team-note">Note <span className="optional">optional</span></label>
          <textarea
            id="team-note"
            rows="3"
            maxLength={300}
            value={form.note}
            onChange={(e) => set('note')(e.target.value)}
            placeholder="e.g. We want to build something for campus transport. Free on weekends."
          />
        </div>
        <p className="submit-sub">
          This shares your profile with signed-in students looking at this hackathon. Don't put your phone number here.
        </p>
        <div className="team-actions">
          <button type="submit" className="btn-brand" disabled={busy || !form.brings.length || !form.needs.length}>
            <Check size={15} strokeWidth={2.5} />
            {busy ? 'Saving…' : 'Share my profile'}
          </button>
          {onCancel && <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>}
        </div>
      </form>
    </div>
  );
};

const AskDialog = ({ post, onClose, onAsked }) => {
  const { token } = useAuth();
  const toast = useToast();
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      await apiSend('POST', `/api/team-posts/${post.id}/requests`, { token, body: { message } });
      toast.success(`@${post.user.username} will see your message and profile.`, { title: 'Request sent' });
      onAsked();
      onClose();
    } catch (err) {
      toast.error(err.message);
      setSending(false);
    }
  };

  return (
    <Dialog command="jasbuilt team --ask" title={`Team up with ${post.user.name}`} onSubmit={submit} onClose={onClose}>
      <textarea
        aria-label={`Message to ${post.user.name}`}
        placeholder="Say what you'd do on the team and what you've built before"
        rows="4"
        required
        maxLength={1000}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
      />
      <p className="dialog-text">
        This shares your profile with them. Only they see your message, unless they report it to an admin. If they accept,
        you'll see each other's <strong>email address</strong>.
      </p>
      <div className="report-actions">
        <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
        <button type="submit" className="btn-brand" disabled={!message.trim() || sending}>
          {sending ? 'Sending…' : 'Send request'}
        </button>
      </div>
    </Dialog>
  );
};

const PostCard = ({ post, onAsk }) => {
  const { user } = post;
  return (
    <li className="person-card team-card">
      <div className="person-top">
        <Avatar user={user} letters={2} className="person-avatar" width={112} />
        <div className="person-identity">
          <h2><Link to={`/profile/${user.username}`}>{user.name}</Link></h2>
          <p>@{user.username} <span>{user.school}</span></p>
        </div>
      </div>
      <Roles label="Needs" roles={post.needs} />
      <Roles label="Brings" roles={post.brings} />
      {post.note && <p className="person-bio">{post.note}</p>}
      {user.skills.length > 0 && <p className="team-skills">Also knows {user.skills.join(', ')}</p>}
      <p className="person-record">
        {plural(user._count.projects, 'project')}
        {user._count.comments > 0 && <>, <strong>{plural(user._count.comments, 'helpful review')}</strong></>}
      </p>
      <div className="team-actions">
        {post.myRequest ? (
          <Link to="/requests" className="team-asked">{ASKED[post.myRequest]}</Link>
        ) : (
          <button type="button" className="btn-brand btn-sm" aria-label={`Ask ${user.name} to team up`} onClick={() => onAsk(post)}>
            <Send size={14} strokeWidth={2.25} />
            Ask to team up
          </button>
        )}
        <ReportButton target={{ teamPostId: post.id }} what="team post" />
      </div>
    </li>
  );
};

export const HackathonTeam = () => {
  usePageTitle('Find teammates');
  const { id } = useParams();
  const { token } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  const path = `/api/opportunities/${id}/team`;

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    apiGet(path, { token, signal: controller.signal })
      .then((result) => (result.ok ? setData(result.data) : setError(result)))
      .catch(() => {}); // Aborted
    return () => controller.abort();
  }, [path, token, reloadKey]);

  const run = async (method, body, message) => {
    setBusy(true);
    try {
      await apiSend(method, path, { token, body });
      toast.success(message);
      setEditing(false);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const back = (
    <Link to="/opportunities?type=HACKATHON" className="btn-ghost btn-sm">
      <ArrowLeft size={14} strokeWidth={2.25} />
      All hackathons
    </Link>
  );

  if (error) {
    return (
      <div className="page-container">
        <RequestError
          error={error}
          onRetry={reload}
          notFoundTitle="This hackathon is closed"
          notFoundMessage="Registration has ended or it's no longer listed. Your teammates are still on your Requests page."
        >
          {back}
        </RequestError>
      </div>
    );
  }
  if (!data) return <div className="page-container"><LoadingState label="finding teammates" /></div>;

  const { hackathon, mine, posts, hasSkills } = data;
  const looking = mine?.open && !mine.hiddenAt;

  return (
    <div className="page-container">
      <PageHeader
        command="~/hackathons --find=team"
        title="Find teammates"
        subtitle={`${hackathon.title}, ${hackathon.location}${hackathon.eventDate ? `, ${formatDay(hackathon.eventDate)}` : ''}`}
        actions={back}
      />

      <section aria-label="Your post" className="team-mine">
        {mine?.hiddenAt ? (
          <p>An admin removed your post for this hackathon.</p>
        ) : editing ? (
          <PostForm mine={mine} busy={busy} onSave={(form) => run('PUT', form, 'Students can now find you here.')} onCancel={() => setEditing(false)} />
        ) : looking ? (
          <>
            <h2>You're looking for teammates</h2>
            <Roles label="Needs" roles={mine.needs} />
            <Roles label="Brings" roles={mine.brings} />
            {mine.note && <p>{mine.note}</p>}
            <div className="team-actions">
              <Link to="/requests" className="btn-brand btn-sm">
                <Inbox size={14} strokeWidth={2.25} />
                {mine.pending ? `See requests (${mine.pending} new)` : 'See requests'}
              </Link>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setEditing(true)}>
                <Pencil size={14} strokeWidth={2.25} /> Edit
              </button>
              <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => run('DELETE', undefined, 'Your post is off the list. Your teammates stay on your Requests page.')}>
                <UserCheck size={14} strokeWidth={2.25} /> Team is full
              </button>
            </div>
          </>
        ) : (
          <>
            <h2>Need a team?</h2>
            <p>Share your profile here, or ask someone below. You see each other's email only after one of you accepts.</p>
            <div className="team-actions">
              <button type="button" className="btn-brand" onClick={() => setEditing(true)}>
                {mine ? 'Look for teammates again' : 'Look for teammates'}
              </button>
            </div>
          </>
        )}
        {!hasSkills && !editing && (
          <p className="team-hint">
            <Link to="/settings/skills">Add skills to your profile</Link> so people can see what you're good at.
          </p>
        )}
      </section>

      <h2 className="section-label">
        <span>// looking for teammates</span>
        <span className="section-count">{posts.length}</span>
      </h2>
      {posts.length === 0 ? (
        <StatusState
          code="0"
          title={looking ? 'Nobody else yet' : 'Nobody is looking yet'}
          message={looking ? "You're on the list. We'll notify you when someone asks to team up." : 'Be the first, and others can find you here.'}
        />
      ) : (
        <ul className="people-grid">
          {posts.map((post) => <PostCard key={post.id} post={post} onAsk={setAsking} />)}
        </ul>
      )}
      {asking && <AskDialog post={asking} onClose={() => setAsking(null)} onAsked={reload} />}
    </div>
  );
};
