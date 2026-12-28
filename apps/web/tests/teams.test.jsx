import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import App from '../src/App';

const me = { id: 'u1', username: 'ama', name: 'Ama Mensah', role: 'USER' };
const kofi = { username: 'kofi', name: 'Kofi Boateng', school: 'KNUST', skills: ['Figma'], _count: { projects: 2, comments: 0 } };
const team = {
  hackathon: { id: 'h1', title: 'Hack Accra', location: 'Accra', eventDate: '2027-02-01T23:59:59Z' },
  mine: null, hasSkills: false,
  posts: [{ id: 't1', brings: ['UI/UX designer'], needs: ['Backend developer'], note: 'Free on weekends', myRequest: null, user: kofi }],
};

let calls;
const start = (path, routes, user = me) => {
  if (user) {
    localStorage.setItem('jasbuilt_token', 't');
    localStorage.setItem('jasbuilt_user', JSON.stringify(user));
  }
  window.history.pushState({}, '', path);
  vi.stubGlobal('fetch', vi.fn((url, { method = 'GET', body } = {}) => {
    const route = `${method} ${new URL(url).pathname}`;
    calls.push([route, body && JSON.parse(body)]);
    const answer = routes[route];
    const data = route === 'GET /api/auth/me' ? { user } : typeof answer === 'function' ? answer() : answer ?? [];
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(data) });
  }));
  render(<App />);
};

describe('hackathon teams', () => {
  beforeEach(() => {
    calls = [];
    localStorage.clear();
    window.scrollTo = vi.fn();
    HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
  });
  afterEach(() => vi.unstubAllGlobals());

  it('asks visitors to sign in first', async () => {
    start('/opportunities/h1/team', {}, null);
    expect(await screen.findByText('Welcome back, builder')).toBeInTheDocument();
  });

  it('shares my profile, then asks someone to team up', async () => {
    let state = team;
    start('/opportunities/h1/team', {
      'GET /api/opportunities/h1/team': () => state,
      'PUT /api/opportunities/h1/team': () => {
        state = { ...team, mine: { id: 't2', brings: ['Backend developer'], needs: ['UI/UX designer'], note: null, open: true, pending: 1 } };
        return {};
      },
      'POST /api/team-posts/t1/requests': () => {
        state = { ...state, posts: [{ ...team.posts[0], myRequest: 'PENDING' }] };
        return {};
      },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Look for teammates' }));
    const pick = (group, role) =>
      fireEvent.click(within(screen.getByRole('group', { name: group })).getByRole('button', { name: role }));
    pick('What you bring', 'Backend developer');
    pick('Who you need', 'UI/UX designer');
    fireEvent.click(screen.getByRole('button', { name: 'Share my profile' }));
    expect(await screen.findByRole('link', { name: 'See requests (1 new)' })).toBeInTheDocument();
    expect(calls).toContainEqual([
      'PUT /api/opportunities/h1/team', { brings: ['Backend developer'], needs: ['UI/UX designer'], note: '' },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Ask Kofi Boateng to team up' }));
    fireEvent.change(screen.getByLabelText('Message to Kofi Boateng'), { target: { value: 'I do APIs' } });
    fireEvent.click(screen.getByText('Send request'));
    expect(await screen.findByText('You asked to team up')).toBeInTheDocument();
    expect(calls).toContainEqual(['POST /api/team-posts/t1/requests', { message: 'I do APIs' }]);
  });

  it('answers team requests on the Requests page', async () => {
    const request = {
      id: 'r9', message: 'I do APIs', status: 'PENDING', createdAt: new Date().toISOString(), teamOpen: true,
      hackathon: { id: 'h1', title: 'Hack Accra' }, user: { username: 'kofi' },
    };
    start('/requests', {
      'GET /api/requests': { received: [], sent: [], teamReceived: [request], teamSent: [] },
      'PATCH /api/team-requests/r9': { status: 'ACCEPTED', user: { username: 'kofi', email: 'kofi@example.com' } },
    });
    const section = await screen.findByRole('region', { name: 'For your hackathon teams' });
    fireEvent.click(within(section).getByRole('button', { name: 'Accept and share emails' }));
    expect(await within(section).findByRole('link', { name: 'kofi@example.com' })).toBeInTheDocument();
    expect(calls).toContainEqual(['PATCH /api/team-requests/r9', { status: 'ACCEPTED' }]);
  });
});
