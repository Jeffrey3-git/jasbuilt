import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Send } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { apiSend } from '../lib/api';

export const SuggestStory = () => {
  usePageTitle('Suggest a story');
  const navigate = useNavigate();
  const { token, user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'ADMIN';
  const [form, setForm] = useState({ title: '', url: '', source: '', isLocal: true });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const field = (name) => ({
    id: `story-${name}`,
    value: form[name],
    onChange: (e) => setForm({ ...form, [name]: e.target.value }),
  });

  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    setError('');
    try {
      await apiSend('POST', '/api/news', { token, body: form });
      toast.success(isAdmin ? 'Your story is on the news page.' : 'Thanks! It goes live once an admin has checked it.');
      navigate('/news', { replace: true });
    } catch (err) {
      setError(err.message);
      setSending(false);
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
          <span className="page-command-prompt">$</span> jasbuilt suggest --story
        </p>
        <h2>Suggest a story</h2>
        <p className="submit-sub">
          Share tech news from your campus, from Ghana or from anywhere else.
          {isAdmin ? ' You are an admin, so it goes live straight away.' : ' An admin checks it before it goes live.'}
        </p>

        <div className="form-group">
          <label htmlFor="story-title">Headline</label>
          <input {...field('title')} type="text" required maxLength={200} placeholder="e.g., Students launch a campus shuttle app" />
        </div>
        <div className="form-group">
          <label htmlFor="story-url">Link to the story</label>
          <input {...field('url')} type="url" required placeholder="https://" />
        </div>
        <div className="form-group">
          <label htmlFor="story-source">
            Who reported it <span className="optional">optional</span>
          </label>
          <input {...field('source')} type="text" maxLength={60} placeholder="Uses the site's address if empty" />
        </div>
        <label className="check-line">
          <input
            type="checkbox"
            checked={form.isLocal}
            onChange={(e) => setForm({ ...form, isLocal: e.target.checked })}
          />
          It's about Ghana or a campus here
        </label>

        {error && <div className="error-banner" role="alert">{error}</div>}

        <button type="submit" disabled={sending} className="btn-submit">
          {sending ? <span className="btn-spinner" aria-hidden="true" /> : <Send size={17} strokeWidth={2.25} />}
          {sending ? 'Sending…' : isAdmin ? 'Publish it' : 'Send for review'}
        </button>
      </motion.form>
    </div>
  );
};
