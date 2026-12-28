import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../src/App';

const json = (body, status = 200) =>
  Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(body) });
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString();
const item = (extra) => ({
  id: 'o1', title: 'Hack Accra', organization: 'Acme', type: 'HACKATHON', field: 'Cybersecurity', location: 'Accra', description: 'Build.',
  url: 'https://example.com/hack', tags: ['React'], deadline: inDays(3.5), eventDate: inDays(20), expiresAt: inDays(3.5), ...extra,
});

let calls;
const start = (path, routes, user) => {
  if (user) {
    localStorage.setItem('jasbuilt_token', 't');
    localStorage.setItem('jasbuilt_user', JSON.stringify(user));
  }
  window.history.pushState({}, '', path);
  vi.stubGlobal('fetch', vi.fn((url, options = {}) => {
    const { pathname, searchParams } = new URL(url);
    const route = `${options.method || 'GET'} ${pathname}`;
    calls.push([route, options.body ? JSON.parse(options.body) : Object.fromEntries(searchParams)]);
    return routes[route]?.(searchParams) ?? json(pathname === '/api/auth/me' ? { user } : []);
  }));
  render(<App />);
};

describe('opportunities', () => {
  beforeEach(() => {
    calls = [];
    localStorage.clear();
    window.scrollTo = vi.fn();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('lists open opportunities and filters by field', async () => {
    start('/opportunities', { 'GET /api/opportunities': () => json({ opportunities: [item()], hasMore: false }) });

    const link = await screen.findByRole('link', { name: 'Register for Hack Accra' });
    expect(link).toHaveAttribute('href', 'https://example.com/hack');
    expect(screen.getByText('Closes in 3 days')).toBeInTheDocument();

    expect(screen.getByText('Hackathon / Cybersecurity')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter by field'), { target: { value: 'Data & AI' } });
    await waitFor(() => expect(calls).toContainEqual(['GET /api/opportunities', { field: 'Data & AI' }]));
  });

  it('sends a shared opportunity for review', async () => {
    start('/opportunities/new', {
      'POST /api/opportunities': () => json({}, 201),
      'GET /api/opportunities': () => json({ opportunities: [], hasMore: false }),
    }, { id: 'u1', username: 'ama', role: 'STUDENT' });

    const fill = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    await screen.findByLabelText('Role');
    expect(screen.queryByLabelText('Event date')).not.toBeInTheDocument();
    fill('Type', 'HACKATHON');
    fill('Theme', 'Cybersecurity');
    fill('Name', 'Hack Accra');
    fill('Organiser', 'Acme');
    fill('Link to register', 'https://example.com/hack');
    fill('Event date', '2099-01-10');
    fill('Details', 'Build.');
    fireEvent.click(screen.getByRole('button', { name: 'Send for review' }));

    expect(await screen.findByText('Thanks! It goes live once an admin has checked it.')).toBeInTheDocument();
    const [, body] = calls.find(([route]) => route === 'POST /api/opportunities');
    expect(body).toMatchObject({ type: 'HACKATHON', field: 'Cybersecurity', title: 'Hack Accra', eventDate: '2099-01-10', location: 'Accra' });
  });

  it('lets an admin approve one', async () => {
    let pending = [item({ status: 'PENDING', submittedBy: { username: 'ama' } })];
    start('/admin', {
      'GET /api/admin/opportunities': (q) => json(q.get('status') === 'PENDING' ? pending : []),
      'PATCH /api/admin/opportunities/o1': () => { pending = []; return json({}); },
    }, { id: 'u2', username: 'boss', role: 'ADMIN' });

    const tabs = await screen.findByRole('group', { name: 'Admin sections' });
    fireEvent.click([...tabs.querySelectorAll('button')].find((b) => b.textContent === 'Opportunities'));
    expect(await screen.findByText('https://example.com/hack')).toBeInTheDocument();
    expect(screen.getByText(/^Takes place .+ Closes .+\.$/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Publish Hack Accra' }));

    expect(await screen.findByText('All caught up')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Devpost', hidden: true })).toHaveAttribute('href', 'https://devpost.com/hackathons');
    expect(calls).toContainEqual(['PATCH /api/admin/opportunities/o1', { status: 'PUBLISHED' }]);
  });

  it('lets a student report one and an admin take it down', async () => {
    start('/opportunities', {
      'GET /api/opportunities': () => json({ opportunities: [item()], hasMore: false }),
      'POST /api/reports': () => json({}, 201),
    }, { id: 'u1', username: 'ama', role: 'STUDENT' });
    fireEvent.click(await screen.findByRole('button', { name: 'Report this opportunity' }));
    fireEvent.click(screen.getByLabelText('Scam or fake offer'));
    fireEvent.click(screen.getByRole('button', { name: 'Send report', hidden: true }));
    expect(await screen.findByText('Report sent')).toBeInTheDocument();
    expect(calls).toContainEqual(['POST /api/reports', { opportunityId: 'o1', reason: 'SCAM', details: '' }]);
    cleanup();

    // The account that shared it may be gone
    const report = { id: 'r1', reason: 'SCAM', createdAt: inDays(0), reporter: { username: 'ama' }, opportunity: item({ submittedBy: null }) };
    start('/admin', {
      'GET /api/admin/reports': () => json([report]),
      'PATCH /api/admin/opportunities/o1': () => json({}),
    }, { id: 'u2', username: 'boss', role: 'ADMIN' });
    fireEvent.click(await screen.findByRole('button', { name: 'Hide opportunity' }));
    await waitFor(() => expect(calls).toContainEqual(['PATCH /api/admin/opportunities/o1', { status: 'REJECTED' }]));
  });
});
