import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import App from '../src/App';

const project = {
  id: 'p1', title: 'My app', description: 'It works.', githubUrl: 'https://github.com/a/b', imageUrl: 'https://example.com/a.png',
  tags: ['React'], lookingFor: ['Tester', 'Mentor'], author: { username: 'ama', school: 'UG' }, comments: [], joinRequests: [],
};
const request = {
  id: 'r1', role: 'Tester', message: 'I can help.', status: 'PENDING', createdAt: new Date().toISOString(),
  project: { id: 'p1', title: 'My app' }, user: { username: 'kofi', school: 'KNUST' },
};

let calls;
const start = (path, username, routes) => {
  const user = username && { id: 'u1', username, school: 'UG', role: 'USER' };
  if (user) {
    localStorage.setItem('jasbuilt_token', 't');
    localStorage.setItem('jasbuilt_user', JSON.stringify(user));
  }
  window.history.pushState({}, '', path);
  vi.stubGlobal('fetch', vi.fn((url, { method = 'GET', body } = {}) => {
    const route = `${method} ${new URL(url).pathname}`;
    calls.push([route, body && JSON.parse(body)]);
    const data = route === 'GET /api/auth/me' ? { user } : routes[route];
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(data) });
  }));
  render(<App />);
};

describe('offering to help', () => {
  beforeEach(() => {
    calls = [];
    localStorage.clear();
    window.scrollTo = vi.fn();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends a role and message from the project page', async () => {
    start('/projects/p1', 'kofi', {
      'GET /api/projects/p1': project,
      'POST /api/projects/p1/requests': { id: 'r1', role: 'Mentor', status: 'PENDING' },
    });
    fireEvent.click(await screen.findByRole('button', { name: "I'm interested" }));
    fireEvent.click(screen.getByLabelText('Mentor'));
    fireEvent.change(screen.getByLabelText('Message to the builder'), { target: { value: 'Happy to help' } });
    fireEvent.click(screen.getByText('Send request'));

    expect(await screen.findByText(/Your request is with the builder/)).toBeInTheDocument();
    expect(calls).toContainEqual(['POST /api/projects/p1/requests', { role: 'Mentor', message: 'Happy to help' }]);
  });

  it('points owners to their requests and visitors to sign in', async () => {
    start('/projects/p1', 'ama', { 'GET /api/projects/p1': { ...project, pendingRequests: 2 } });
    expect(await screen.findByRole('link', { name: 'See requests (2 new)' })).toHaveAttribute('href', '/requests');
    expect(screen.queryByRole('button', { name: "I'm interested" })).toBeNull();
  });

  it('lets the owner report a message, and says who will read it', async () => {
    HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
    start('/requests', 'ama', { 'GET /api/requests': { received: [request], sent: [] }, 'POST /api/reports': {} });
    fireEvent.click(await screen.findByRole('button', { name: 'Report this message' }));
    expect(screen.getByText('An admin will be able to read this message.')).toBeInTheDocument();
    fireEvent.click(document.querySelector('input[value="SPAM"]'));
    fireEvent.click(screen.getByText('Send report'));
    expect(await screen.findByText('Report sent')).toBeInTheDocument();
    expect(calls).toContainEqual(['POST /api/reports', { joinRequestId: 'r1', reason: 'SPAM', details: '' }]);
  });

  it('shows an email only after accepting', async () => {
    start('/requests', 'ama', {
      'GET /api/requests': { received: [request], sent: [] },
      'PATCH /api/requests/r1': { status: 'ACCEPTED', user: { ...request.user, email: 'kofi@example.com' } },
    });
    const section = await screen.findByRole('region', { name: 'For your projects' });
    expect(within(section).queryByText('kofi@example.com')).toBeNull();
    fireEvent.click(within(section).getByRole('button', { name: 'Accept and share emails' }));
    expect(await within(section).findByRole('link', { name: 'kofi@example.com' })).toBeInTheDocument();
    await waitFor(() => expect(within(section).queryByRole('button', { name: /Accept|Decline/ })).toBeNull());
    expect(calls).toContainEqual(['PATCH /api/requests/r1', { status: 'ACCEPTED' }]);
  });
});
