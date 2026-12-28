import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { errorText, NO_ANSWER } from '../lib/api';
import { TechBackdrop } from '../components/ui/TechBackdrop';
import { GH_SCHOOLS } from '@shared/index';
import { AUTHOR } from '../config/author';

export const Auth = ({ isRegisterMode = false }) => {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { loginSession } = useAuth();
  const toast = useToast();

  const [isRegister, setIsRegister] = useState(isRegisterMode);
  usePageTitle(isRegister ? 'Create account' : 'Sign in');

  const [formData, setFormData] = useState({
    email: '',
    username: '',
    password: '',
    name: '',
    school: GH_SCHOOLS && GH_SCHOOLS.length > 0 ? GH_SCHOOLS[0].id : ''
  });
  
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleInputChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    if (error) setError(''); // Clear errors when user types
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';

    const payload = isRegister
      ? formData 
      : { emailOrUsername: formData.email || formData.username, password: formData.password };

    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(errorText(data, 'Sign-in failed. Please try again.'));
      }

      loginSession(data.user, data.token);
      toast.success(
        isRegister ? 'Your account is live. Time to ship something.' : 'Good to see you again.',
        { title: isRegister ? `Welcome, @${data.user?.username}` : `Welcome back, @${data.user?.username}` }
      );
      const from = state?.from ?? '/'; // Back to where they were
      if (isRegister) navigate('/settings/skills', { replace: true, state: { welcome: true, from } });
      else navigate(from, { replace: true });
    } catch (err) {
      setError(err.message === 'Failed to fetch' ? NO_ANSWER : err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-container">
      <TechBackdrop />
      <motion.div
        className="auth-card"
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="auth-header">
          <p className="page-command">
            <span className="page-command-prompt">$</span> jasbuilt {isRegister ? 'register' : 'login'}
          </p>
          <h2>{isRegister ? 'Create your dev account' : 'Welcome back, builder'}</h2>
          <p>{isRegister ? 'Put your projects in front of student devs across Ghana.' : "Pick up where you left off. See what's shipping today."}</p>
        </div>

        <AnimatePresence>
          {error && (
            <motion.div
              className="auth-error-banner"
              role="alert"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
            >
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        <form onSubmit={handleSubmit} className="auth-form">
          {isRegister && (
            <>
              <div className="form-group">
                <label htmlFor="name">Full Name</label>
                <input type="text" id="name" name="name" required value={formData.name} onChange={handleInputChange} placeholder="Kofi Mensah" />
              </div>

              <div className="form-group">
                <label htmlFor="school">University / Institution</label>
                <select 
                  id="school" 
                  name="school" 
                  required
                  value={formData.school} 
                  onChange={handleInputChange}
                  className="school-select-dropdown"
                >
                  <option value="">Select your school</option>
                  {Array.isArray(GH_SCHOOLS) ? (
                    GH_SCHOOLS.map((school) => (
                      <option key={school.id} value={school.id}>{school.name}</option>
                    ))
                  ) : (
                    Object.entries(GH_SCHOOLS).map(([key, value]) => (
                      <option key={key} value={key}>{value}</option>
                    ))
                  )}
                </select>
              </div>
            </>
          )}

          <div className="form-group">
            <label htmlFor="username">{isRegister ? 'Choose Username' : 'Username or Email'}</label>
            <input 
              type="text" 
              id="username" 
              name={isRegister ? 'username' : 'email'} 
              required 
              value={isRegister ? formData.username : formData.email} 
              onChange={handleInputChange} 
              placeholder={isRegister ? 'jas' : 'kofi@ug.edu.gh or kofi_dev'}
              autoComplete="username"
              {...(isRegister && {
                minLength: 3,
                maxLength: 20,
                pattern: '[A-Za-z0-9][A-Za-z0-9._\\-]{1,18}[A-Za-z0-9]',
                title: 'One word of letters and numbers. You can use . _ and - inside it.',
                'aria-describedby': 'username-rules',
              })}
            />
            {isRegister && (
              <small id="username-rules">One word, 3 to 20 letters and numbers. You can use . _ and - inside it.</small>
            )}
          </div>

          {isRegister && (
            <div className="form-group">
              <label htmlFor="email">Institutional/Personal Email</label>
              <input type="email" id="email" name="email" required value={formData.email} onChange={handleInputChange} placeholder="kofi@ug.edu.gh" />
            </div>
          )}

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              type="password"
              id="password"
              name="password"
              required
              value={formData.password}
              onChange={handleInputChange}
              placeholder="••••••••"
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              {...(isRegister && { minLength: 8, 'aria-describedby': 'password-rules' })}
            />
            {isRegister && <small id="password-rules">At least 8 characters. A few random words work well.</small>}
          </div>

          <button type="submit" disabled={submitting} className="btn-primary">
            {submitting ? (
              <>
                <span className="btn-spinner" aria-hidden="true" />
                {isRegister ? 'Creating account…' : 'Signing in…'}
              </>
            ) : (
              <>
                {isRegister ? 'Create account' : 'Sign in'}
                <ArrowRight size={17} strokeWidth={2.5} />
              </>
            )}
          </button>
        </form>

        <div className="auth-footer">
          <button type="button" onClick={() => { setIsRegister(!isRegister); setError(''); }}>
            {isRegister ? (
              <>Already have an account? <strong>Sign in</strong></>
            ) : (
              <>New here? <strong>Create an account</strong></>
            )}
          </button>
        </div>
      </motion.div>

      <div className="auth-credit">
        Built by {AUTHOR.name}
        <span className="auth-credit-links">
          <a href={AUTHOR.github} target="_blank" rel="noopener noreferrer">GitHub</a>
          <a href={AUTHOR.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>
        </span>
      </div>
    </div>
  );
};
