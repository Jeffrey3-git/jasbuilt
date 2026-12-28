import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Send } from 'lucide-react';
import { ANY_FIELD, LOCATIONS, OPPORTUNITY_FIELDS, OPPORTUNITY_TYPES, TECH_TAGS } from '@shared/index';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { apiSend } from '../lib/api';

const MAX_TAGS = 5;
const today = () => new Date().toISOString().slice(0, 10);

export const NewOpportunity = () => {
  usePageTitle('Share an opportunity');
  const navigate = useNavigate();
  const { token, user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'ADMIN';
  const [form, setForm] = useState({
    type: 'INTERNSHIP', field: '', title: '', organization: '', location: 'Accra',
    url: '', description: '', eventDate: '', deadline: '', tags: [],
  });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const isEvent = form.type === 'HACKATHON' || form.type === 'EVENT';

  const field = (name) => ({
    id: `opp-${name}`,
    value: form[name],
    onChange: (e) => setForm({ ...form, [name]: e.target.value }),
  });
  const toggle = (tag) =>
    setForm({ ...form, tags: form.tags.includes(tag) ? form.tags.filter((t) => t !== tag) : [...form.tags, tag] });

  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    setError('');
    try {
      await apiSend('POST', '/api/opportunities', { token, body: form });
      toast.success(isAdmin ? 'Your opportunity is live.' : 'Thanks! It goes live once an admin has checked it.');
      navigate('/opportunities', { replace: true });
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
          <span className="page-command-prompt">$</span> jasbuilt share --opportunity
        </p>
        <h2>Share an opportunity</h2>
        <p className="submit-sub">
          {isAdmin
            ? 'You are an admin, so this goes live straight away.'
            : 'An admin checks every one before it goes live, to keep scams out.'}
        </p>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="opp-type">Type</label>
            <select {...field('type')}>
              {OPPORTUNITY_TYPES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="opp-location">Location</label>
            <select {...field('location')}>
              {LOCATIONS.map((place) => <option key={place}>{place}</option>)}
            </select>
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="opp-field">{isEvent ? 'Theme' : 'Field'}</label>
          <select {...field('field')} required>
            <option value="" disabled>Choose the closest one</option>
            <option>{ANY_FIELD}</option>
            {OPPORTUNITY_FIELDS.map((name) => <option key={name}>{name}</option>)}
          </select>
        </div>

        <div className="form-group">
          <label htmlFor="opp-title">{isEvent ? 'Name' : 'Role'}</label>
          <input
            {...field('title')}
            type="text"
            required
            maxLength={120}
            placeholder={isEvent ? 'e.g., Campus AI Hackathon' : 'e.g., Frontend developer intern'}
          />
        </div>

        <div className="form-group">
          <label htmlFor="opp-organization">{isEvent ? 'Organiser' : 'Company'}</label>
          <input {...field('organization')} type="text" required maxLength={80} />
        </div>

        <h3 className="form-section">What people need to know</h3>

        <div className="form-group">
          <label htmlFor="opp-url">{isEvent ? 'Link to register' : 'Link to apply'}</label>
          <input {...field('url')} type="url" required placeholder="https://" />
        </div>

        <div className="form-row">
          {isEvent && (
            <div className="form-group">
              <label htmlFor="opp-eventDate">Event date</label>
              <input {...field('eventDate')} type="date" required min={today()} />
            </div>
          )}
          <div className="form-group">
            <label htmlFor="opp-deadline">
              {isEvent ? 'Register by' : 'Apply by'} <span className="optional">optional</span>
            </label>
            <input {...field('deadline')} type="date" min={today()} max={(isEvent && form.eventDate) || undefined} />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="opp-description">Details</label>
          <textarea
            {...field('description')}
            required
            rows="6"
            maxLength={1000}
            placeholder="Who is it for, what will they do, and is it paid?"
          />
        </div>

        <div className="form-group" role="group" aria-labelledby="opp-tags">
          <span id="opp-tags" className="form-label">
            Tech used <span className="optional">optional, up to {MAX_TAGS}</span>
          </span>
          <div className="tags-grid">
            {TECH_TAGS.map((tag) => {
              const active = form.tags.includes(tag);
              return (
                <button
                  type="button"
                  key={tag}
                  className={`tag-chip ${active ? 'active' : ''}`}
                  aria-pressed={active}
                  disabled={!active && form.tags.length >= MAX_TAGS}
                  onClick={() => toggle(tag)}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        {error && <div className="error-banner" role="alert">{error}</div>}

        <button type="submit" disabled={sending} className="btn-submit">
          {sending ? <span className="btn-spinner" aria-hidden="true" /> : <Send size={17} strokeWidth={2.25} />}
          {sending ? 'Sending…' : isAdmin ? 'Publish it' : 'Send for review'}
        </button>
      </motion.form>
    </div>
  );
};
