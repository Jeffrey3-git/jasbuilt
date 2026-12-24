import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { RotateCw } from 'lucide-react';

/**
 * Centered loading message with a terminal-style label. After a few seconds
 * it explains the free-tier cold start, which otherwise looks like a hang.
 */
export const LoadingState = ({ label = 'loading' }) => {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="status-state" role="status" aria-live="polite">
      <div className="status-loader" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <p className="status-command">
        <span className="status-prompt">&gt;</span> {label}
        <span className="status-caret" />
      </p>
      {slow && (
        <motion.p
          className="status-hint"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
        >
          The server is waking up. On the free tier this can take up to 30 seconds.
        </motion.p>
      )}
    </div>
  );
};

/**
 * Centered empty / error / not-found message.
 * `code` is a short mono label (e.g. "404"), shown large above the title.
 */
export const StatusState = ({ code, icon: Icon, title, message, onRetry, children, tone = 'neutral' }) => (
  <motion.div
    className={`status-state tone-${tone}`}
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
  >
    {code && (
      <div className="status-code" data-text={code} aria-hidden="true">
        <span>{code}</span>
      </div>
    )}
    {Icon && !code && <Icon size={30} strokeWidth={1.75} className="status-icon" />}
    <h2 className="status-title">{title}</h2>
    {message && <p className="status-message">{message}</p>}
    {(onRetry || children) && (
      <div className="status-actions">
        {onRetry && (
          <button type="button" className="btn-ghost" onClick={onRetry}>
            <RotateCw size={15} strokeWidth={2.25} />
            Try again
          </button>
        )}
        {children}
      </div>
    )}
  </motion.div>
);

/** Turns an apiGet() failure into the right StatusState. */
export const RequestError = ({ error, notFoundTitle, notFoundMessage, onRetry, children }) => {
  if (error.kind === 'not-found') {
    return (
      <StatusState code="404" title={notFoundTitle} message={notFoundMessage}>
        {children}
      </StatusState>
    );
  }

  if (error.kind === 'network') {
    return (
      <StatusState
        code="ERR"
        tone="danger"
        title="Can't reach the server"
        message="Check your connection. If the API was asleep it may still be starting up, so give it a moment and retry."
        onRetry={onRetry}
      >
        {children}
      </StatusState>
    );
  }

  return (
    <StatusState
      code={String(error.status || 500)}
      tone="danger"
      title={error.status === 429 ? 'Slow down a moment' : 'Something broke on our side'}
      message={error.message}
      onRetry={onRetry}
    >
      {children}
    </StatusState>
  );
};
