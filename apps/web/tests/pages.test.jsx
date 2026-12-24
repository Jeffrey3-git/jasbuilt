import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../src/App';

const jsonResponse = (body, status = 200) =>
  Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });

const sampleProject = {
  id: 'p1',
  title: 'CampusRide',
  description: 'Ride sharing for students.',
  imageUrl: 'https://example.com/a.png',
  githubUrl: 'https://github.com/example/campusride',
  tags: ['React'],
  feedbackRequest: null,
  author: { username: 'kofi', school: 'UG' },
  _count: { upvotes: 4, comments: 1 },
  upvotes: [],
};

const signIn = () => {
  localStorage.setItem('jasbuilt_token', 't');
  localStorage.setItem('jasbuilt_user', JSON.stringify({ username: 'jasdev', name: 'Jas Dev' }));
};

describe('pages', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.pushState({}, '', '/');
    window.scrollTo = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the landing hero and project cards to signed-out visitors', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse([sampleProject])));
    render(<App />);

    expect(screen.getByText('Get it seen.')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Open CampusRide' })).toBeInTheDocument();
  });

  it('shows a designed empty state when nothing has been shipped', async () => {
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse([])));
    render(<App />);

    expect(await screen.findByText('The feed is empty')).toBeInTheDocument();
  });

  it('offers a retry when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    render(<App />);

    expect(await screen.findByText("Can't reach the server")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });

  it('explains a stale session when your own profile is missing on the server', async () => {
    signIn();
    window.history.pushState({}, '', '/profile/jasdev');
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ message: 'Developer profile not found.' }, 404)));
    render(<App />);

    expect(await screen.findByText('Your session is out of date')).toBeInTheDocument();
  });

  it('shows a not-found state for someone else\'s missing profile', async () => {
    window.history.pushState({}, '', '/profile/ghost');
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse({ message: 'Developer profile not found.' }, 404)));
    render(<App />);

    expect(await screen.findByText("@ghost doesn't exist")).toBeInTheDocument();
  });

  it('shows your existing upvote on the project page', async () => {
    signIn();
    window.history.pushState({}, '', '/projects/p1');
    const fetchMock = vi.fn(() => jsonResponse({ ...sampleProject, upvotes: [{ id: 'v1' }], comments: [] }));
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    expect(await screen.findByTitle('Remove upvote')).toHaveAttribute('aria-pressed', 'true');
    const projectCall = fetchMock.mock.calls.find(([url]) => url.endsWith('/api/projects/p1'));
    expect(projectCall[1].headers.Authorization).toBe('Bearer t');
  });

  it('signs out with feedback and returns to the home page', async () => {
    signIn();
    window.history.pushState({}, '', '/leaderboard');
    vi.stubGlobal('fetch', vi.fn(() => jsonResponse([])));
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));

    expect(await screen.findByText('Signed out of @jasdev')).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(localStorage.getItem('jasbuilt_token')).toBeNull();
  });
});
