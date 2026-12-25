import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../src/App';

const item = (id, type, extra) => ({
  id, type, isNew: true, createdAt: '2026-12-25T10:00:00.000Z', actor: { username: 'kofi' }, ...extra,
});

describe('notifications', () => {
  beforeEach(() => {
    localStorage.clear();
    window.scrollTo = vi.fn();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('counts new ones on the bell and clears them once seen', async () => {
    const user = { id: 'u1', username: 'ama', school: 'UG', role: 'USER' };
    localStorage.setItem('jasbuilt_token', 't');
    localStorage.setItem('jasbuilt_user', JSON.stringify(user));
    window.history.pushState({}, '', '/leaderboard');
    const routes = {
      '/api/auth/me': { user },
      '/api/notifications/unread': { unread: 12 },
      '/api/notifications': [
        item('n1', 'REQUEST', { role: 'Tester', project: { id: 'p1', title: 'My app' } }),
        item('n2', 'REPLY', { isNew: false, thread: { id: 't1', title: 'Why?' } }),
      ],
    };
    const calls = [];
    vi.stubGlobal('fetch', vi.fn((url, { method = 'GET', body } = {}) => {
      const { pathname } = new URL(url);
      calls.push([`${method} ${pathname}`, body && JSON.parse(body)]);
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(routes[pathname] ?? []) });
    }));
    render(<App />);

    const bell = await screen.findByRole('link', { name: 'Notifications, 12 new' });
    expect(bell).toHaveTextContent('9+');
    fireEvent.click(bell);

    expect(await screen.findByRole('link', { name: 'My app' })).toHaveAttribute('href', '/requests');
    expect(screen.getByRole('link', { name: 'Why?' })).toHaveAttribute('href', '/discussions/t1');
    expect(await screen.findByRole('link', { name: 'Notifications' })).toBeInTheDocument();
    expect(calls).toContainEqual(['POST /api/notifications/read', { upTo: '2026-12-25T10:00:00.000Z' }]);
    expect(screen.getByText('New')).toBeInTheDocument();
  });
});
