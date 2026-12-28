import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Mail, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { apiGet, apiSend } from '../lib/api';
import { timeAgo } from '../lib/time';
import { ReportButton } from '../components/moderation/ReportButton';
import { PageHeader } from '../components/layout/PageHeader';
import { Avatar } from '../components/ui/Avatar';
import { LoadingState, RequestError } from '../components/ui/StatusState';

const STATUS = { PENDING: 'Waiting', ACCEPTED: 'Accepted', DECLINED: 'Declined' };

/** One request. `person` is whoever is on the other side of it. */
const RequestRow = ({ request, person, children }) => (
  <li className="request-row">
    <Avatar user={person} />
    <div className="request-main">
      <p className="request-meta">
        <Link to={`/profile/${person.username}`}>@{person.username}</Link>
        {person.school && <span>{person.school}</span>}
        <span>{timeAgo(request.createdAt)}</span>
        <span className={`request-status is-${request.status.toLowerCase()}`}>{STATUS[request.status]}</span>
      </p>
      <h3>
        {request.hackathon ? (
          <>Teammate for <Link to={`/opportunities/${request.hackathon.id}/team`}>{request.hackathon.title}</Link></>
        ) : (
          <>{request.role} for <Link to={`/projects/${request.project.id}`}>{request.project.title}</Link></>
        )}
      </h3>
      <p className="request-message">{request.message}</p>
      {person.email && (
        <a href={`mailto:${person.email}`} className="request-email">
          <Mail size={14} strokeWidth={2.25} />
          {person.email}
        </a>
      )}
      {children && <div className="request-actions">{children}</div>}
    </div>
  </li>
);

const Section = ({ label, empty, items, children }) => (
  <section aria-label={label}>
    <h2 className="section-label">
      <span>// {label.toLowerCase()}</span>
      <span className="section-count">{items.length}</span>
    </h2>
    {items.length === 0 ? <p className="requests-empty">{empty}</p> : <ul className="request-list">{items.map(children)}</ul>}
  </section>
);

// Which list a request is in, and its address: hackathon teams have their own
const placeOf = (request) =>
  request.hackathon
    ? { received: 'teamReceived', sent: 'teamSent', url: `/api/team-requests/${request.id}` }
    : { received: 'received', sent: 'sent', url: `/api/requests/${request.id}` };

export const Requests = () => {
  usePageTitle('Requests');
  const { token } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    apiGet('/api/requests', { token, signal: controller.signal })
      .then((result) => (result.ok ? setData(result.data) : setError(result)))
      .catch(() => {}); // Aborted
    return () => controller.abort();
  }, [token, reloadKey]);

  const run = async (action) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      toast.error(err.message);
      retry(); // It may have changed in the meantime
    } finally {
      setBusy(false);
    }
  };

  const answer = (request, status) =>
    run(async () => {
      const { received: list, url } = placeOf(request);
      const changes = await apiSend('PATCH', url, { token, body: { status } });
      setData((current) => ({
        ...current,
        [list]: current[list].map((item) => (item.id === request.id ? { ...item, ...changes } : item)),
      }));
      toast.success(
        status === 'ACCEPTED' ? `You and @${request.user.username} can now see each other's email.` : 'Request declined.'
      );
    });

  const withdraw = (request) =>
    run(async () => {
      const { sent: list, url } = placeOf(request);
      await apiSend('DELETE', url, { token });
      setData((current) => ({ ...current, [list]: current[list].filter((item) => item.id !== request.id) }));
      toast.success('Request withdrawn.');
    });

  const receivedRow = (request) => (
    <RequestRow key={request.id} request={request} person={request.user}>
      {request.status !== 'ACCEPTED' && (
        <>
          <button type="button" className="btn-brand" disabled={busy} onClick={() => answer(request, 'ACCEPTED')}>
            <Check size={14} strokeWidth={2.5} />
            Accept and share emails
          </button>
          {request.status === 'PENDING' && (
            <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => answer(request, 'DECLINED')}>
              <X size={14} strokeWidth={2.5} />
              Decline
            </button>
          )}
        </>
      )}
      <ReportButton
        target={request.hackathon ? { teamRequestId: request.id } : { joinRequestId: request.id }}
        what="message"
        ownerUsername={request.user.username}
        note="An admin will be able to read this message."
      />
    </RequestRow>
  );

  const sent = data && [...data.sent, ...(data.teamSent ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="page-container requests-page">
      <PageHeader
        command="~/requests"
        title="Requests"
        subtitle="People who want to work with you, and requests you've sent. Email addresses are shared only after a request is accepted."
      />

      {error ? (
        <RequestError error={error} onRetry={retry} />
      ) : !data ? (
        <LoadingState label="loading requests" />
      ) : (
        <>
          <Section
            label="For your projects"
            items={data.received}
            empty={'Nothing yet. Edit a project and choose who you\'re "Looking for", so people know you need help.'}
          >
            {receivedRow}
          </Section>

          {data.teamReceived?.length > 0 && (
            <Section label="For your hackathon teams" items={data.teamReceived}>{receivedRow}</Section>
          )}

          <Section
            label="Sent by you"
            items={sent}
            empty="Nothing sent yet. Use the role filter on the feed to find projects that need you, or look for teammates on a hackathon."
          >
            {(request) => (
              <RequestRow key={request.id} request={request} person={request.hackathon ? request.user : request.project.author}>
                {request.status === 'PENDING' && request.teamOpen === false && <span className="request-note">They've stopped looking.</span>}
                {request.status === 'PENDING' && (
                  <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => withdraw(request)}>
                    Withdraw
                  </button>
                )}
              </RequestRow>
            )}
          </Section>
        </>
      )}
    </div>
  );
};
