import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Rocket, LogOut } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { apiGet } from '../lib/api';
import { ProjectCard, gridVariants } from '../components/projects/ProjectCard';
import { LoadingState, StatusState, RequestError } from '../components/ui/StatusState';

const ease = [0.22, 1, 0.36, 1];

const initialsOf = (name = '', fallback = '?') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || fallback.slice(0, 2).toUpperCase();

export function Profile() {
  const { username } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user, token, logoutSession } = useAuth();
  const isOwnProfile = user?.username === username;
  usePageTitle(`@${username}`);

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    const controller = new AbortController();

    (async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await apiGet(`/api/users/profile/${encodeURIComponent(username)}`, {
          signal: controller.signal,
          token,
        });
        if (result.ok) setProfile(result.data);
        else setError(result);
        setLoading(false);
      } catch {
        // Aborted: the username changed or the page unmounted.
      }
    })();

    return () => controller.abort();
  }, [username, reloadKey, token]);

  const signOutStale = () => {
    logoutSession();
    toast.info('Signed out. Sign in again to continue.');
    navigate('/auth');
  };

  if (loading) {
    return (
      <div className="page-container">
        <LoadingState label={`fetching @${username}`} />
      </div>
    );
  }

  if (error) {
    // Logged in, but the server has no record of this account (e.g. the
    // database was reset or you're pointing at a different API).
    if (error.kind === 'not-found' && isOwnProfile) {
      return (
        <div className="page-container">
          <StatusState
            code="404"
            title="Your session is out of date"
            message={`You're signed in as @${username}, but this server has no account with that name. Sign out and sign in again (or create the account) to fix it.`}
          >
            <button type="button" className="btn-brand" onClick={signOutStale}>
              <LogOut size={15} strokeWidth={2.25} />
              Sign out and fix
            </button>
          </StatusState>
        </div>
      );
    }

    return (
      <div className="page-container">
        <RequestError
          error={error}
          onRetry={retry}
          notFoundTitle={`@${username} doesn't exist`}
          notFoundMessage="No developer with that username. They may have changed it, or the link has a typo."
        >
          <Link to="/" className="btn-ghost">
            Back to feed
          </Link>
        </RequestError>
      </div>
    );
  }

  const projects = profile.projects || [];
  const totalUpvotes = projects.reduce((sum, p) => sum + (p._count?.upvotes || 0), 0);
  const totalComments = projects.reduce((sum, p) => sum + (p._count?.comments || 0), 0);
  const author = { username: profile.username, school: profile.school };

  const stats = [
    { label: 'builds shipped', value: projects.length },
    { label: 'upvotes earned', value: totalUpvotes },
    { label: 'comments received', value: totalComments },
  ];

  return (
    <div className="page-container profile-page">
      <motion.header
        className="profile-hero"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease }}
      >
        <div className="profile-avatar">
          {profile.avatarUrl ? (
            <img src={profile.avatarUrl} alt="" />
          ) : (
            <span>{initialsOf(profile.name, profile.username)}</span>
          )}
        </div>

        <div className="profile-identity">
          <p className="page-command">
            <span className="page-command-prompt">$</span> whoami
          </p>
          <h1>{profile.name || profile.username}</h1>
          <p className="profile-handle">
            @{profile.username}
            {profile.school && <span className="profile-school">{profile.school}</span>}
          </p>
        </div>

        <dl className="profile-stats">
          {stats.map((stat) => (
            <div key={stat.label} className="profile-stat">
              <dt>{stat.label}</dt>
              <dd>{stat.value}</dd>
            </div>
          ))}
        </dl>
      </motion.header>

      <h2 className="section-label">
        <span>// shipped builds</span>
      </h2>

      {projects.length === 0 ? (
        <StatusState
          code="0"
          title={isOwnProfile ? "You haven't shipped yet" : 'No builds yet'}
          message={
            isOwnProfile
              ? 'Your first project is one form away. Screenshot, repo link, done.'
              : `@${profile.username} hasn't shipped anything yet. Check back soon.`
          }
        >
          {isOwnProfile && (
            <Link to="/submit" className="btn-brand">
              <Rocket size={16} strokeWidth={2.25} />
              Ship your first build
            </Link>
          )}
        </StatusState>
      ) : (
        <motion.div className="projects-grid" variants={gridVariants} initial="hidden" animate="show">
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} author={author} />
          ))}
        </motion.div>
      )}
    </div>
  );
}
