import React, { useState } from 'react';
import { imageAt } from '../../lib/image';

const initialsOf = (user, letters) => {
  if (letters === 1) return (user?.username || '?').slice(0, 1).toUpperCase();
  const initials = (user?.name || '').split(' ').filter(Boolean).slice(0, letters).map((part) => part[0]).join('');
  return (initials || (user?.username || '?').slice(0, letters)).toUpperCase();
};

/**
 * A user's photo, or their initials when they have none or it fails to load.
 * Decorative: the name is always written next to it. `width` is the download size in pixels.
 */
export const Avatar = ({ user, className = 'comment-avatar', letters = 1, width = 96 }) => {
  const url = user?.avatarUrl;
  const [failedUrl, setFailedUrl] = useState(null);

  return (
    <span className={className} aria-hidden="true">
      {url && url !== failedUrl ? (
        <img src={imageAt(url, width)} alt="" onError={() => setFailedUrl(url)} />
      ) : (
        <span>{initialsOf(user, letters)}</span>
      )}
    </span>
  );
};
