import { useEffect } from 'react';

/** Sets the browser tab title as "<title> · JASBuilt". */
export const usePageTitle = (title) => {
  useEffect(() => {
    document.title = title ? `${title} · JASBuilt` : 'JASBuilt';
  }, [title]);
};
