import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { PenLine } from 'lucide-react';
import { DISCUSSION_TOPICS } from '@shared/index';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { MarkdownField } from '../components/ui/MarkdownField';
import { apiSend } from '../lib/api';

const MAX_TOPICS = 3;

export const NewDiscussion = () => {
  usePageTitle('Start a discussion');
  const navigate = useNavigate();
  const { token } = useAuth();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tags, setTags] = useState([]);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState('');

  const toggle = (topic) =>
    setTags((current) => (current.includes(topic) ? current.filter((t) => t !== topic) : [...current, topic]));

  const submit = async (e) => {
    e.preventDefault();
    if (tags.length === 0) return setError('Pick at least one topic.');

    setPosting(true);
    setError('');
    try {
      const thread = await apiSend('POST', '/api/discussions', { token, body: { title, body, tags } });
      toast.success('Your discussion is live.');
      navigate(`/discussions/${thread.id}`, { replace: true });
    } catch (err) {
      setError(err.message);
      setPosting(false);
    }
  };

  return (
    <div className="submit-container">
      <motion.form
        onSubmit={submit}
        className="submit-card"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      >
        <p className="page-command">
          <span className="page-command-prompt">$</span> jasbuilt discuss --new
        </p>
        <h2>Start a discussion</h2>
        <p className="submit-sub">A clear question and what you've already tried gets the best replies.</p>

        <div className="form-group">
          <label htmlFor="thread-title">Title</label>
          <input
            id="thread-title"
            type="text"
            required
            maxLength={150}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Is PostgreSQL overkill for a final-year project?"
          />
        </div>

        <div className="form-group">
          <label htmlFor="thread-body">Details</label>
          <MarkdownField
            id="thread-body"
            required
            rows="8"
            maxLength={5000}
            value={body}
            onChange={setBody}
            placeholder="Give some context. What are you building, and where are you stuck?"
          />
        </div>

        <div className="form-group" role="group" aria-labelledby="thread-topics">
          <span id="thread-topics" className="form-label">
            Topics <span className="optional">pick up to {MAX_TOPICS}</span>
          </span>
          <div className="tags-grid">
            {DISCUSSION_TOPICS.map((topic) => {
              const active = tags.includes(topic);
              return (
                <button
                  type="button"
                  key={topic}
                  className={`tag-chip ${active ? 'active' : ''}`}
                  aria-pressed={active}
                  disabled={!active && tags.length >= MAX_TOPICS}
                  onClick={() => toggle(topic)}
                >
                  {topic}
                </button>
              );
            })}
          </div>
        </div>

        {error && <div className="error-banner" role="alert">{error}</div>}

        <button type="submit" disabled={posting} className="btn-submit">
          {posting ? <span className="btn-spinner" aria-hidden="true" /> : <PenLine size={17} strokeWidth={2.25} />}
          {posting ? 'Posting…' : 'Post discussion'}
        </button>
      </motion.form>
    </div>
  );
};
