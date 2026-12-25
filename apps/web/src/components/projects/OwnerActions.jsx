import React, { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Pencil, Trash2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { apiSend } from '../../lib/api';

const DeleteDialog = ({ project, onClose }) => {
  const ref = useRef(null);
  const titleId = useId();
  const navigate = useNavigate();
  const { token, user } = useAuth();
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);

  // A native modal dialog brings focus trapping and Escape-to-close with it.
  useEffect(() => {
    ref.current?.showModal?.();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setDeleting(true);
    try {
      await apiSend('DELETE', `/api/projects/${project.id}`, { token });
      toast.success(`"${project.title}" was deleted.`);
      navigate(`/profile/${user.username}`, { replace: true });
    } catch (err) {
      toast.error(err.message);
      setDeleting(false);
    }
  };

  return (
    <dialog
      ref={ref}
      className="report-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form onSubmit={submit}>
        <p className="page-command">
          <span className="page-command-prompt">$</span> jasbuilt rm ./my-project
        </p>
        <h2 id={titleId}>Delete this project?</h2>
        <p className="dialog-text">
          <strong>{project.title}</strong> will be removed for good, along with its screenshot, upvotes and comments.
          This can't be undone.
        </p>
        <div className="report-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Keep it
          </button>
          <button type="submit" className="btn-danger" disabled={deleting}>
            {deleting ? 'Deleting…' : 'Delete project'}
          </button>
        </div>
      </form>
    </dialog>
  );
};

/** Edit and delete, shown only to the person who shipped the project. */
export const OwnerActions = ({ project }) => {
  const { user } = useAuth();
  const [confirming, setConfirming] = useState(false);

  if (!user?.username || user.username !== project.author?.username) return null;

  return (
    <>
      <Link to={`/projects/${project.id}/edit`} className="btn-ghost">
        <Pencil size={15} strokeWidth={2.25} />
        Edit
      </Link>
      <button
        type="button"
        className="btn-ghost btn-icon"
        onClick={() => setConfirming(true)}
        aria-label="Delete project"
        title="Delete project"
      >
        <Trash2 size={15} strokeWidth={2.25} />
      </button>
      {confirming && <DeleteDialog project={project} onClose={() => setConfirming(false)} />}
    </>
  );
};
