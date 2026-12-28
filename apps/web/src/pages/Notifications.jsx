import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAuth } from '../hooks/useAuth';
import { useNotifications } from '../hooks/useNotifications';
import { usePageTitle } from '../hooks/usePageTitle';
import { apiGet, apiSend } from '../lib/api';
import { timeAgo } from '../lib/time';
import { PageHeader } from '../components/layout/PageHeader';
import { Avatar } from '../components/ui/Avatar';
import { LoadingState, RequestError, StatusState } from '../components/ui/StatusState';

// What happened, and where it leads
const KINDS = {
  COMMENT: ({ project }) => ({ text: 'commented on', title: project.title, to: `/projects/${project.id}` }),
  REPLY: ({ thread, toMyReply }) => ({
    text: toMyReply ? 'replied to you in' : 'replied to',
    title: thread.title,
    to: `/discussions/${thread.id}`,
  }),
  HELPFUL: ({ project }) => ({ text: 'found your feedback helpful on', title: project.title, to: `/projects/${project.id}` }),
  REQUEST: ({ project, role }) => ({ text: `offered to help as ${role} on`, title: project.title, to: '/requests' }),
  REQUEST_ACCEPTED: ({ project }) => ({ text: 'accepted your offer to help with', title: project.title, to: '/requests' }),
  TEAM_REQUEST: ({ hackathon }) => ({ text: 'asked to team up for', title: hackathon.title, to: '/requests' }),
  TEAM_ACCEPTED: ({ hackathon }) => ({ text: 'is now your teammate for', title: hackathon.title, to: '/requests' }),
};

export const Notifications = () => {
  usePageTitle('Notifications');
  const { token } = useAuth();
  const { clearUnread } = useNotifications();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    apiGet('/api/notifications', { token, signal: controller.signal })
      .then((result) => {
        if (!result.ok) return setError(result);
        setItems(result.data.filter((item) => KINDS[item.type]));
        if (!result.data.some((item) => item.isNew)) return undefined;
        // They stay highlighted until the next visit
        return apiSend('POST', '/api/notifications/read', { token, body: { upTo: result.data[0].createdAt } }).then(
          clearUnread,
          () => {} // Still unread, so the bell keeps its count
        );
      })
      .catch(() => {}); // Aborted
    return () => controller.abort();
  }, [token, reloadKey, clearUnread]);

  return (
    <div className="page-container notifications-page">
      <PageHeader
        command="~/notifications"
        title="Notifications"
        subtitle="Comments on your projects, replies to you, offers to help and hackathon teams."
      />

      {error ? (
        <RequestError error={error} onRetry={retry} />
      ) : !items ? (
        <LoadingState label="loading notifications" />
      ) : items.length === 0 ? (
        <StatusState
          code="0"
          title="Nothing here yet"
          message="When someone comments, replies or offers to help, you'll see it here."
        >
          <Link to="/" className="btn-ghost">
            Back to feed
          </Link>
        </StatusState>
      ) : (
        <motion.ul className="notification-list" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          {items.map((item) => {
            const { text, title, to } = KINDS[item.type](item);
            return (
              <li key={item.id} className={item.isNew ? 'is-new' : ''}>
                <Avatar user={item.actor} />
                <p>
                  <Link to={`/profile/${item.actor.username}`}>@{item.actor.username}</Link> {text}{' '}
                  <Link to={to} className="notification-target">
                    {title}
                  </Link>
                  <small>
                    {item.isNew && <span>New</span>}
                    {timeAgo(item.createdAt)}
                  </small>
                </p>
              </li>
            );
          })}
        </motion.ul>
      )}
    </div>
  );
};
