import React, { useState } from 'react';
import { SendHorizontal } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { Avatar } from './Avatar';
import { MarkdownField } from './MarkdownField';

/** Writes a comment or reply. `onSend` receives the text and throws an Error to show when it fails. */
export const ReplyForm = ({ onSend, label, placeholder, button, sent, autoFocus }) => {
  const { user } = useAuth();
  const toast = useToast();
  const [content, setContent] = useState('');
  const [posting, setPosting] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!content.trim() || posting) return;
    setPosting(true);
    try {
      await onSend(content);
      setContent('');
      toast.success(sent);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPosting(false);
    }
  };

  return (
    <form onSubmit={submit} className="reply-form">
      <Avatar user={user} />
      <div>
        <MarkdownField
          aria-label={label}
          autoFocus={autoFocus}
          placeholder={placeholder}
          rows="3"
          maxLength={2000}
          value={content}
          onChange={setContent}
        />
        <button type="submit" className="btn-brand" disabled={!content.trim() || posting}>
          <SendHorizontal size={15} strokeWidth={2.25} />
          {posting ? 'Posting…' : button}
        </button>
      </div>
    </form>
  );
};
