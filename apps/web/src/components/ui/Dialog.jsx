import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

/**
 * A modal form. `onClose` runs for Escape and for clicks outside it. It is placed
 * at the end of the page, so it never picks up styles from where it was opened.
 */
export const Dialog = ({ command, title, onSubmit, onClose, children }) => {
  const ref = useRef(null);
  const titleId = useId();

  // A native modal dialog brings focus trapping and Escape-to-close with it.
  useEffect(() => {
    ref.current?.showModal?.();
  }, []);

  return createPortal(
    <dialog
      ref={ref}
      className="report-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form onSubmit={onSubmit}>
        <p className="page-command">
          <span className="page-command-prompt">$</span> {command}
        </p>
        <h2 id={titleId}>{title}</h2>
        {children}
      </form>
    </dialog>,
    document.body
  );
};
