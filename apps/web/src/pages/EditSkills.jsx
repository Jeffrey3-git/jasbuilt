import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { SKILLS } from '@shared/index';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { apiGet, apiSend } from '../lib/api';
import { addTags } from '../lib/tags';
import { TagPicker } from '../components/ui/TagPicker';
import { LoadingState, RequestError } from '../components/ui/StatusState';

const MAX_SKILLS = 10;
const MAX_BIO = 160;

/** Also the optional step after signing up, when `state.welcome` is set. */
export const EditSkills = () => {
  const { user, token } = useAuth();
  const { state } = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const welcome = Boolean(state?.welcome);
  usePageTitle(welcome ? 'Welcome' : 'Your skills');

  const [form, setForm] = useState(null);
  const [typed, setTyped] = useState('');
  const [loadError, setLoadError] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setLoadError(null);
    apiGet('/api/users/me/details', { token, signal: controller.signal })
      .then((result) => (result.ok ? setForm({ ...result.data, bio: result.data.bio ?? '' }) : setLoadError(result)))
      .catch(() => {}); // Aborted
    return () => controller.abort();
  }, [token, reloadKey]);

  const leave = () => navigate(welcome ? state.from ?? '/' : `/profile/${user.username}`, { replace: welcome });

  const submit = async (e) => {
    e.preventDefault();
    const { tags: skills, error: problem } = addTags(form.skills, typed, { known: SKILLS, max: MAX_SKILLS, noun: 'skills' });
    if (problem) return setError(problem);
    setSaving(true);
    setError('');
    try {
      await apiSend('PUT', '/api/users/me/details', { token, body: { ...form, skills } });
      toast.success(form.listed ? 'You are on the People page.' : 'Your profile is up to date.', { title: 'Saved' });
      leave();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  if (loadError) return <div className="page-container"><RequestError error={loadError} onRetry={retry} /></div>;
  if (!form) return <div className="page-container"><LoadingState label="loading your skills" /></div>;

  const check = (name) => ({
    type: 'checkbox',
    checked: form[name],
    onChange: (e) => setForm({ ...form, [name]: e.target.checked }),
  });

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
          <span className="page-command-prompt">$</span> jasbuilt skills --add
        </p>
        <h2>{welcome ? 'What are you good at?' : 'Your skills'}</h2>
        <p className="submit-sub">
          {welcome
            ? 'Help other students find you for projects and hackathons. You can skip this and add it later from your profile.'
            : 'Help other students find you for projects and hackathons.'}
        </p>

        <div className="form-group" role="group" aria-labelledby="skills-label">
          <span id="skills-label" className="form-label">Skills <span className="optional">up to {MAX_SKILLS}</span></span>
          <TagPicker
            options={SKILLS}
            tags={form.skills}
            onChange={(skills) => setForm({ ...form, skills })}
            text={typed}
            onTextChange={setTyped}
            max={MAX_SKILLS}
            noun="skills"
            inputLabel="Other skills"
            placeholder="e.g. Kotlin; Blender; Statistics"
          />
        </div>

        <div className="form-group">
          <label htmlFor="skills-bio">About you <span className="optional">optional, one line</span></label>
          <input
            id="skills-bio"
            type="text"
            maxLength={MAX_BIO}
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            placeholder="e.g. Level 300 CS student who likes building mobile apps"
          />
        </div>

        <div className="skills-choices">
          <label className="check-line"><input {...check('openToTeam')} /> I'm open to teaming up</label>
          <label className="check-line"><input {...check('listed')} /> Show me on the People page</label>
          <p>
            Skills and this line appear on your public profile. You're only on the People page if you tick the box, and
            only signed-in students can see it. Your email is never shown.
          </p>
        </div>

        {error && <div className="error-banner" role="alert">{error}</div>}

        <button type="submit" disabled={saving} className="btn-submit">
          {saving ? <span className="btn-spinner" aria-hidden="true" /> : <Check size={17} strokeWidth={2.5} />}
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" className="btn-ghost skills-skip" onClick={leave} disabled={saving}>
          {welcome ? 'Skip for now' : 'Cancel'}
        </button>
      </motion.form>
    </div>
  );
};
