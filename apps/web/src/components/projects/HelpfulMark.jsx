import React, { useState } from 'react';
import { ThumbsUp } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { apiSend } from '../../lib/api';

/** The project's owner can mark other people's comments as helpful; everyone else sees the result. */
export const HelpfulMark = ({ comment, ownerUsername }) => {
  const { token, user } = useAuth();
  const toast = useToast();
  const [helpful, setHelpful] = useState(Boolean(comment.helpfulAt));
  const [saving, setSaving] = useState(false);
  const canMark = token && user?.username === ownerUsername && comment.user?.username !== ownerUsername;

  if (!canMark) {
    return helpful ? (
      <p className="helpful-mark is-helpful">
        <ThumbsUp size={13} strokeWidth={2.25} />
        The builder found this helpful
      </p>
    ) : null;
  }

  const toggle = async () => {
    setSaving(true);
    try {
      await apiSend('PATCH', `/api/comments/${comment.id}/helpful`, { token, body: { helpful: !helpful } });
      setHelpful(!helpful);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <button
      type="button"
      className={`helpful-mark ${helpful ? 'is-helpful' : ''}`}
      aria-pressed={helpful}
      aria-label={`Mark @${comment.user?.username}'s comment as helpful`}
      disabled={saving}
      onClick={toggle}
    >
      <ThumbsUp size={13} strokeWidth={2.25} />
      {helpful ? 'Marked as helpful' : 'Mark as helpful'}
    </button>
  );
};
