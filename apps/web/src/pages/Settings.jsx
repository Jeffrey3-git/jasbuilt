import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, ImageUp, Sparkles, Trash2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { apiSend } from '../lib/api';
import { PageHeader } from '../components/layout/PageHeader';
import { Avatar } from '../components/ui/Avatar';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_MB = 5;

export const Settings = () => {
  usePageTitle('Settings');
  const { user, token, updateUser } = useAuth();
  const toast = useToast();
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null); // 'save' | 'remove'

  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => {
      URL.revokeObjectURL(url);
      setPreview(null);
    };
  }, [file]);

  const choose = (event) => {
    const chosen = event.target.files?.[0];
    event.target.value = ''; // Lets the same file be picked again
    if (!chosen) return;
    if (!TYPES.includes(chosen.type)) return setError('Choose a JPG, PNG or WebP photo.');
    if (chosen.size > MAX_MB * 1024 * 1024) return setError(`Choose a photo smaller than ${MAX_MB} MB.`);
    setError('');
    setFile(chosen);
  };

  const send = async (action, method, body, message) => {
    setBusy(action);
    setError('');
    try {
      const { avatarUrl } = await apiSend(method, '/api/users/me/avatar', { token, body });
      updateUser({ ...user, avatarUrl });
      setFile(null);
      toast.success(message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  };

  const save = () => {
    const body = new FormData();
    body.append('avatar', file);
    send('save', 'PUT', body, 'Your new photo is live.');
  };

  return (
    <div className="page-container settings-page">
      <PageHeader command="~/settings" title="Settings" subtitle="Choose how you show up on JASBuilt." />

      <section className="settings-card" aria-labelledby="photo-heading">
        <Avatar
          user={{ ...user, avatarUrl: preview || user.avatarUrl }}
          className="profile-avatar"
          letters={2}
          width={208}
        />

        <div className="settings-body">
          <h2 id="photo-heading">Profile photo</h2>
          <p id="photo-hint">
            JPG, PNG or WebP, up to {MAX_MB} MB. It's cropped to a square. Without a photo, people see your initials.
          </p>

          <input
            ref={input}
            type="file"
            accept={TYPES.join(',')}
            onChange={choose}
            aria-label="Profile photo"
            aria-describedby="photo-hint"
            hidden
          />
          <div className="settings-actions">
            {file ? (
              <>
                <button type="button" className="btn-brand" onClick={save} disabled={!!busy}>
                  {busy ? <span className="btn-spinner" /> : <Check size={16} strokeWidth={2.25} />}
                  {busy ? 'Saving…' : 'Save photo'}
                </button>
                <button type="button" className="btn-ghost" onClick={() => setFile(null)} disabled={!!busy}>
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn-brand" onClick={() => input.current.click()} disabled={!!busy}>
                  <ImageUp size={16} strokeWidth={2.25} />
                  {user.avatarUrl ? 'Change photo' : 'Upload photo'}
                </button>
                {user.avatarUrl && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => send('remove', 'DELETE', undefined, 'Photo removed. Your initials are back.')}
                    disabled={!!busy}
                  >
                    <Trash2 size={15} strokeWidth={2.25} />
                    {busy ? 'Removing…' : 'Remove'}
                  </button>
                )}
              </>
            )}
          </div>
          {error && <p className="settings-error" role="alert">{error}</p>}
        </div>
      </section>

      <section className="settings-card" aria-labelledby="skills-heading">
        <div className="settings-body">
          <h2 id="skills-heading">Skills and teaming up</h2>
          <p>Say what you're good at, and choose whether you appear on the People page.</p>
          <div className="settings-actions">
            <Link to="/settings/skills" className="btn-ghost">
              <Sparkles size={15} strokeWidth={2.25} />
              Edit your skills
            </Link>
          </div>
        </div>
      </section>

      <Link to={`/profile/${user.username}`} className="btn-ghost">
        <ArrowLeft size={15} strokeWidth={2.25} />
        Back to your profile
      </Link>
    </div>
  );
};
