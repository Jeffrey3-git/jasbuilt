import React, { useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';

/** Router state that tells the sign-in page where to send people afterwards. */
export const useReturnState = () => {
  const { pathname, search, state } = useLocation();
  // Already signing in: keep the page they originally came from
  const from = pathname === '/auth' ? state?.from : pathname + search;
  return useMemo(() => ({ from }), [from]); // Stable, or <Navigate> would redirect on every render
};

/** Link to sign in that brings people back to the page they were on. */
export const SignInLink = (props) => <Link to="/auth" state={useReturnState()} {...props} />;
