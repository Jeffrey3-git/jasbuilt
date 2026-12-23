import React, { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { API_URL } from '../../lib/api';
import { formatUpvoteCount } from '@shared/index';

const PARTICLES = Array.from({ length: 8 }, (_, i) => ({ '--angle': `${i * 45}deg` }));

export const UpvoteButton = ({ projectId, initialCount, initialHasUpvoted = false }) => {
  const { token, isAuthenticated } = useAuth();
  const toast = useToast();
  const [count, setCount] = useState(initialCount);
  const [hasUpvoted, setHasUpvoted] = useState(initialHasUpvoted);
  const [isSyncing, setIsSyncing] = useState(false);
  // Direction the number rolls; null until the first click so nothing plays on load.
  const [direction, setDirection] = useState(null);

  const handleUpvoteClick = async (e) => {
    e.preventDefault();

    if (!isAuthenticated || isSyncing) return;

    const previousCount = count;
    const previousHasUpvoted = hasUpvoted;
    const nextHasUpvoted = !hasUpvoted;

    setCount(count + (nextHasUpvoted ? 1 : -1));
    setHasUpvoted(nextHasUpvoted);
    setDirection(nextHasUpvoted ? 'up' : 'down');
    setIsSyncing(true);

    try {
      const response = await fetch(`${API_URL}/api/projects/${projectId}/upvote`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error('Upvote failed');
      }

      const data = await response.json();
      if (data.upvoted !== nextHasUpvoted) {
        // Our starting state was stale (e.g. voted in another tab); trust the server.
        setCount(previousCount + (data.upvoted ? 1 : -1));
        setHasUpvoted(data.upvoted);
      }
    } catch (error) {
      console.error('Rolling back optimistic vote update:', error);
      setCount(previousCount);
      setHasUpvoted(previousHasUpvoted);
      setDirection(previousHasUpvoted ? 'up' : 'down');
      toast.error("Your vote didn't go through. Try again.");
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <button
      type="button"
      className={`upvote-action-pill ${hasUpvoted ? 'active' : ''}`}
      onClick={handleUpvoteClick}
      disabled={!isAuthenticated || isSyncing}
      aria-pressed={hasUpvoted}
      title={!isAuthenticated ? 'Log in to upvote builds' : hasUpvoted ? 'Remove upvote' : 'Upvote this project'}
      style={{ cursor: isAuthenticated ? 'pointer' : 'not-allowed' }}
    >
      <span className="arrow">
        ▲
        {hasUpvoted && direction === 'up' && (
          <span className="upvote-burst" aria-hidden="true">
            {PARTICLES.map((style) => (
              <i key={style['--angle']} style={style} />
            ))}
          </span>
        )}
      </span>
      {/* Keyed so the roll animation replays on every change */}
      <span key={count} className={`count ${direction ? `roll-${direction}` : ''}`}>
        {formatUpvoteCount(count)}
      </span>
    </button>
  );
};
