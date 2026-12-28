import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../src/App';

const json = (body, status = 200) =>
  Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(body) });
const ama = { id: 'u1', username: 'ama', name: 'Ama Mensah', school: 'UG', role: 'USER' };
const card = { ...ama, bio: 'Mobile dev', skills: ['Flutter'], openToTeam: true, _count: { projects: 1, comments: 2 } };
const empty = { bio: null, skills: [], openToTeam: false, listed: false };

let calls;
const start = (path, routes, user) => {
  if (user) {
    localStorage.setItem('jasbuilt_token', 't');
    localStorage.setItem('jasbuilt_user', JSON.stringify(user));
  }
  window.history.pushState({}, '', path);
  vi.stubGlobal('fetch', vi.fn((url, options = {}) => {
    const { pathname, search } = new URL(url);
    const route = `${options.method || 'GET'} ${pathname}`;
    calls.push([route, options.body ? JSON.parse(options.body) : search]);
    return routes[route]?.() ?? json(pathname === '/api/auth/me' ? { user: ama } : []);
  }));
  render(<App />);
};

describe('people and skills', () => {
  beforeEach(() => {
    calls = [];
    localStorage.clear();
    window.scrollTo = vi.fn();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the People page for signed-in students', async () => {
    start('/people', {});
    expect(await screen.findByText('Welcome back, builder')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'People' })).not.toBeInTheDocument();
    expect(calls.map(([route]) => route)).not.toContain('GET /api/users');
  });

  it('shows people with their skills and record, and filters', async () => {
    start('/people', { 'GET /api/users': () => json({ people: [card], hasMore: false }) }, ama);
    expect(await screen.findByRole('link', { name: 'Ama Mensah' })).toHaveAttribute('href', '/profile/ama');
    expect(screen.getByText('Flutter')).toBeInTheDocument();
    expect(screen.getByText('2 helpful reviews')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open to teaming up' }));
    fireEvent.change(screen.getByLabelText('Search people'), { target: { value: 'flutter' } });
    await waitFor(() => expect(calls).toContainEqual(['GET /api/users', '?q=flutter&open=1']));
  });

  it('invites new accounts to add skills, then returns them to their page', async () => {
    start('/news', {
      'GET /api/news': () => json({ stories: [], hasMore: false }),
      'POST /api/auth/register': () => json({ user: ama, token: 't' }, 201),
      'GET /api/users/me/details': () => json(empty),
      'PUT /api/users/me/details': () => json(empty),
    });
    fireEvent.click((await screen.findAllByRole('link', { name: 'Sign in' }))[0]);
    fireEvent.click(await screen.findByRole('button', { name: /New here/ }));
    fireEvent.submit(document.querySelector('.auth-form'));

    expect(await screen.findByText('What are you good at?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Python' }));
    fireEvent.click(screen.getByRole('button', { name: 'Other' }));
    fireEvent.change(screen.getByLabelText('Other skills'), { target: { value: 'Kotlin' } });
    fireEvent.click(screen.getByLabelText('Show me on the People page'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(window.location.pathname).toBe('/news'));
    expect(calls).toContainEqual([
      'PUT /api/users/me/details', { bio: '', skills: ['Python', 'Kotlin'], openToTeam: false, listed: true },
    ]);
  });
});
