import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../src/App';

const json = (body, status = 200) =>
  Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(body) });

const project = {
  id: 'p1', title: 'CampusRide', description: 'Rides.', imageUrl: 'https://example.com/a.png',
  tags: [], author: { username: 'kofi', school: 'UG' }, _count: { upvotes: 0, comments: 0 }, comments: [],
};
const report = (id, username) => ({
  id, reason: 'SPAM', details: null, createdAt: '2026-12-01T00:00:00Z', reporter: { username },
  project: { ...project }, comment: null,
});

let calls;
const start = (path, { user, routes }) => {
  if (user) {
    localStorage.setItem('jasbuilt_token', 't');
    localStorage.setItem('jasbuilt_user', JSON.stringify(user));
  }
  window.history.pushState({}, '', path);
  vi.stubGlobal('fetch', vi.fn((url, options = {}) => {
    const route = `${options.method || 'GET'} ${new URL(url).pathname}`;
    calls.push([route, options.body && JSON.parse(options.body)]);
    return routes[route]?.() ?? json([]);
  }));
  render(<App />);
};

describe('moderation', () => {
  beforeEach(() => {
    calls = [];
    localStorage.clear();
    window.scrollTo = vi.fn();
    // jsdom doesn't implement modal dialogs.
    HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
  });
  afterEach(() => vi.unstubAllGlobals());

  const ama = { id: 'u1', username: 'ama', role: 'USER' };
  const boss = { id: 'u2', username: 'boss', role: 'ADMIN' };

  it('sends a report with the chosen reason', async () => {
    start('/projects/p1', {
      user: ama,
      routes: { 'GET /api/projects/p1': () => json(project), 'POST /api/reports': () => json({}, 201) },
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Report this project' }));
    fireEvent.click(screen.getByLabelText("Someone else's work"));
    fireEvent.click(screen.getByRole('button', { name: 'Send report' }));

    expect(await screen.findByText('Report sent')).toBeInTheDocument();
    expect(calls).toContainEqual(['POST /api/reports', { projectId: 'p1', reason: 'STOLEN', details: '' }]);
  });

  it('keeps normal users out of the admin page', async () => {
    start('/admin', { user: ama, routes: { 'GET /api/auth/me': () => json({ user: ama }) } });

    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull();
    expect(calls.some(([route]) => route.includes('/api/admin'))).toBe(false);
  });

  it('groups reports about the same project and hides it', async () => {
    let open = [report('r1', 'ama'), report('r2', 'esi')];
    start('/admin', {
      user: boss,
      routes: {
        'GET /api/auth/me': () => json({ user: boss }),
        'GET /api/admin/stats': () => json({ openReports: open.length, users: 3, projects: 1, hiddenProjects: 0, suspendedUsers: 0 }),
        'GET /api/admin/reports': () => json(open),
        'PATCH /api/admin/projects/p1': () => { open = []; return json({ id: 'p1' }); },
      },
    });

    expect(await screen.findByText('2 reports')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hide project' }));

    expect(await screen.findByText('All clear')).toBeInTheDocument();
    expect(calls).toContainEqual(['PATCH /api/admin/projects/p1', { hidden: true }]);
  });

  it('restores a hidden comment', async () => {
    let hidden = [{
      id: 'c1', content: 'Rude words', hiddenAt: '2026-12-02T00:00:00Z',
      user: { username: 'kofi' }, project: { id: 'p1', title: 'CampusRide' },
    }];
    start('/admin', {
      user: boss,
      routes: {
        'GET /api/auth/me': () => json({ user: boss }),
        'GET /api/admin/comments': () => json(hidden),
        'PATCH /api/admin/comments/c1': () => { hidden = []; return json({ id: 'c1' }); },
      },
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Comments' }));
    expect(await screen.findByText('Rude words')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Restore comment by @kofi' }));

    expect(await screen.findByText('No hidden comments')).toBeInTheDocument();
    expect(calls).toContainEqual(['PATCH /api/admin/comments/c1', { hidden: false }]);
  });

  it('hides a reported reply and restores it from the hidden list', async () => {
    const author = { username: 'kofi' };
    const reply = { ...report('r1', 'ama'), project: null, reply: { id: 'y1', content: 'Rude reply', threadId: 't1', user: author } };
    let open = [reply];
    let hidden = [];
    start('/admin', {
      user: boss,
      routes: {
        'GET /api/auth/me': () => json({ user: boss }),
        'GET /api/admin/reports': () => json(open),
        'GET /api/admin/comments': () => json(hidden),
        'PATCH /api/admin/replies/y1': () => {
          hidden = open.length
            ? [{ ...reply.reply, hiddenAt: '2026-12-02T00:00:00Z', thread: { id: 't1', title: 'Docs?' } }]
            : [];
          open = [];
          return json({ id: 'y1' });
        },
      },
    });

    expect(await screen.findByRole('link', { name: 'View' })).toHaveAttribute('href', '/discussions/t1');
    fireEvent.click(screen.getByRole('button', { name: 'Hide reply' }));
    expect(await screen.findByText('All clear')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Comments' }));
    expect(await screen.findByRole('link', { name: 'Docs?' })).toHaveAttribute('href', '/discussions/t1');
    fireEvent.click(screen.getByRole('button', { name: 'Restore reply by @kofi' }));
    expect(await screen.findByText('No hidden comments')).toBeInTheDocument();
  });

  it('shows the admin link once the server says you are an admin', async () => {
    start('/', { user: { ...boss, role: 'USER' }, routes: { 'GET /api/auth/me': () => json({ user: boss }) } });
    expect(await screen.findByRole('link', { name: 'Admin' })).toBeInTheDocument();
  });

  it('ends the session of a suspended account', async () => {
    start('/', { user: ama, routes: { 'GET /api/auth/me': () => json({ message: 'This account has been suspended.' }, 403) } });
    expect(await screen.findByText('This account has been suspended.')).toBeInTheDocument();
    expect(localStorage.getItem('jasbuilt_token')).toBeNull();
  });
});
