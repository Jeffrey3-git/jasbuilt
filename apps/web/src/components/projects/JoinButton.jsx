import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Hand, Inbox } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { apiSend } from '../../lib/api';
import { Dialog } from '../ui/Dialog';
import { SignInLink } from '../ui/SignInLink';

const SENT = {
  PENDING: 'Your request is with the builder.',
  ACCEPTED: 'The builder accepted your request.',
  DECLINED: "The builder isn't taking this further.",
};

const JoinDialog = ({ project, onClose, onSent }) => {
  const { token } = useAuth();
  const toast = useToast();
  const [role, setRole] = useState(project.lookingFor.length === 1 ? project.lookingFor[0] : '');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      const request = await apiSend('POST', `/api/projects/${project.id}/requests`, { token, body: { role, message } });
      toast.success(`@${project.author.username} will see your message.`, { title: 'Request sent' });
      onSent(request);
      onClose();
    } catch (err) {
      toast.error(err.message);
      setSending(false);
    }
  };

  return (
    <Dialog command="jasbuilt join ./project" title={`Help with ${project.title}`} onSubmit={submit} onClose={onClose}>
      <fieldset>
        <legend>How would you help?</legend>
        {project.lookingFor.map((option) => (
          <label key={option} className={role === option ? 'active' : ''}>
            <input
              type="radio"
              name="role"
              value={option}
              required
              checked={role === option}
              onChange={() => setRole(option)}
            />
            {option}
          </label>
        ))}
      </fieldset>

      <textarea
        aria-label="Message to the builder"
        placeholder="Say what you've worked on and how much time you have"
        rows="4"
        required
        maxLength={1000}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
      />
      <p className="dialog-text">
        Only the builder sees this, unless they report it to an admin. If they accept, you'll see each other's <strong>email address</strong>.
      </p>

      <div className="report-actions">
        <button type="button" className="btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="btn-brand" disabled={!role || !message.trim() || sending}>
          {sending ? 'Sending…' : 'Send request'}
        </button>
      </div>
    </Dialog>
  );
};

/** Offers to help with a project, or shows where the viewer's request stands. */
export const JoinButton = ({ project }) => {
  const { isAuthenticated, user } = useAuth();
  const [open, setOpen] = useState(false);
  const [request, setRequest] = useState(project.joinRequests?.[0]);

  if (user?.username && user.username === project.author?.username) {
    return (
      <Link to="/requests" className="btn-ghost btn-sm">
        <Inbox size={14} strokeWidth={2.25} />
        {project.pendingRequests > 0 ? `See requests (${project.pendingRequests} new)` : 'See requests'}
      </Link>
    );
  }

  if (request) {
    return (
      <p className="join-status">
        {SENT[request.status]} <Link to="/requests">See your requests</Link>
      </p>
    );
  }

  if (!isAuthenticated) {
    return (
      <SignInLink className="btn-brand">
        <Hand size={15} strokeWidth={2.25} />
        Sign in to offer help
      </SignInLink>
    );
  }

  return (
    <>
      <button type="button" className="btn-brand" onClick={() => setOpen(true)}>
        <Hand size={15} strokeWidth={2.25} />
        I'm interested
      </button>
      {open && <JoinDialog project={project} onClose={() => setOpen(false)} onSent={setRequest} />}
    </>
  );
};
