import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import App from '../src/App';

const json = (body) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
const user = { id: 'u1', username: 'ama', role: 'STUDENT' };

const start = (path, signedIn) => {
  if (signedIn) {
    localStorage.setItem('jasbuilt_token', 't');
    localStorage.setItem('jasbuilt_user', JSON.stringify(user));
  }
  window.history.pushState(null, '', path);
  vi.stubGlobal('fetch', vi.fn((url) => {
    const { pathname } = new URL(url);
    if (pathname === '/api/auth/login') return json({ user, token: 't' });
    if (pathname === '/api/auth/me') return json({ user });
    if (pathname === '/api/discussions') return json({ threads: [], hasMore: false });
    if (pathname === '/api/opportunities') return json({ opportunities: [], hasMore: false });
    return json([]);
  }));
  render(<App />);
};

const signIn = async () => {
  fireEvent.change(await screen.findByLabelText(/username/i), { target: { value: 'ama' } });
  fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'TestPass123' } });
  fireEvent.submit(document.querySelector('.auth-form'));
  await screen.findByText('Welcome back, @ama');
};
const here = () => window.location.pathname + window.location.search;

describe('signing in', () => {
  beforeEach(() => {
    localStorage.clear();
    window.scrollTo = vi.fn();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('returns to the page you were on, filters included', async () => {
    start('/discussions?topic=React');
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    fireEvent.click(within(nav).getByRole('link', { name: 'Sign in' }));
    await signIn();
    expect(here()).toBe('/discussions?topic=React');
  });

  it('carries on to the form you asked for', async () => {
    start('/opportunities');
    const [share] = await screen.findAllByRole('link', { name: 'Sign in to share' });
    fireEvent.click(share);
    await waitFor(() => expect(here()).toBe('/auth'));
    // Pressing the navbar link meanwhile must not lose the destination
    fireEvent.click(screen.getByRole('link', { name: 'Sign in' }));
    await signIn();
    expect(here()).toBe('/opportunities/new');
  });

  it('goes to the feed when opened directly', async () => {
    start('/auth');
    await signIn();
    expect(here()).toBe('/');
  });

  it('goes home after signing out of a protected page', async () => {
    start('/submit', true);
    await screen.findByRole('button', { name: /ship/i });
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await screen.findByText('Signed out of @ama');
    await new Promise((resolve) => setTimeout(resolve, 1000)); // Let the old page finish leaving
    expect(here()).toBe('/');
  });
});
