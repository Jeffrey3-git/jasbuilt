import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ProjectForm } from '../components/projects/ProjectForm';
import { LoadingState, RequestError, StatusState } from '../components/ui/StatusState';
import { useAuth } from '../hooks/useAuth';
import { usePageTitle } from '../hooks/usePageTitle';
import { apiGet } from '../lib/api';

export const EditProject = () => {
  const { id } = useParams();
  const { token, user } = useAuth();
  const [result, setResult] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const retry = useCallback(() => setReloadKey((k) => k + 1), []);
  usePageTitle('Edit project');

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    apiGet(`/api/projects/${encodeURIComponent(id)}`, { token, signal: controller.signal })
      .then(setResult)
      .catch(() => {}); // Aborted
    return () => controller.abort();
  }, [id, token, reloadKey]);

  if (result?.ok && result.data.author?.username === user?.username) return <ProjectForm project={result.data} />;

  return (
    <div className="page-container">
      {!result ? (
        <LoadingState label="loading build" />
      ) : result.ok ? (
        <StatusState code="403" title="This isn't your project" message="Only the person who shipped it can change it.">
          <Link to={`/projects/${id}`} className="btn-ghost">
            View the project
          </Link>
        </StatusState>
      ) : (
        <RequestError
          error={result}
          onRetry={retry}
          notFoundTitle="This build doesn't exist"
          notFoundMessage="It may have been removed, or the link is broken."
        >
          <Link to="/" className="btn-ghost">
            Back to feed
          </Link>
        </RequestError>
      )}
    </div>
  );
};
