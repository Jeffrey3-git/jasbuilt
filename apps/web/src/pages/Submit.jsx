import React from 'react';
import { ProjectForm } from '../components/projects/ProjectForm';
import { usePageTitle } from '../hooks/usePageTitle';

export const Submit = () => {
  usePageTitle('Ship a build');
  return <ProjectForm />;
};
