import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useReturnState } from '../ui/SignInLink';
import { Flag } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { apiSend } from '../../lib/api';
import { Dialog } from '../ui/Dialog';
import { REPORT_REASONS } from './reasons';

const ReportDialog = ({ target, what, note, onClose }) => {
  const { token } = useAuth();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      await apiSend('POST', '/api/reports', { token, body: { ...target, reason, details } });
      toast.success('An admin will take a look. Thanks for keeping JASBuilt credible.', { title: 'Report sent' });
      onClose();
    } catch (err) {
      toast.error(err.message);
      setSending(false);
    }
  };

  return (
    <Dialog command="jasbuilt report" title={`Report this ${what}`} onSubmit={submit} onClose={onClose}>
      <fieldset>
        <legend>What's wrong with it?</legend>
        {Object.entries(REPORT_REASONS).map(([value, label]) => (
          <label key={value} className={reason === value ? 'active' : ''}>
            <input
              type="radio"
              name="reason"
              value={value}
              required
              checked={reason === value}
              onChange={() => setReason(value)}
            />
            {label}
          </label>
        ))}
      </fieldset>

      <textarea
        aria-label="More details (optional)"
        placeholder="Anything that helps an admin decide (optional)"
        rows="3"
        maxLength={500}
        value={details}
        onChange={(e) => setDetails(e.target.value)}
      />

      {note && <p className="dialog-text">{note}</p>}

      <div className="report-actions">
        <button type="button" className="btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="btn-brand" disabled={!reason || sending}>
          {sending ? 'Sending…' : 'Send report'}
        </button>
      </div>
    </Dialog>
  );
};

/** `target` is one of { projectId }, { commentId }, { threadId }, { replyId }, { opportunityId },
 * { joinRequestId }, { teamPostId } or { teamRequestId }.
 * Hidden on your own content. `note` is shown in the dialog. */
export const ReportButton = ({ target, what, ownerUsername, note }) => {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const returnState = useReturnState();
  const [open, setOpen] = useState(false);

  if (user?.username && user.username === ownerUsername) return null;

  return (
    <>
      <button
        type="button"
        className="report-button"
        onClick={() => (isAuthenticated ? setOpen(true) : navigate('/auth', { state: returnState }))}
        aria-label={`Report this ${what}`}
        title={isAuthenticated ? `Report this ${what}` : 'Sign in to report'}
      >
        <Flag size={13} strokeWidth={2.25} />
        Report
      </button>
      {open && <ReportDialog target={target} what={what} note={note} onClose={() => setOpen(false)} />}
    </>
  );
};
