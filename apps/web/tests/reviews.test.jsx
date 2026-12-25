import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../src/App';
import { writeReview } from '../src/lib/review';

const json = (body) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
const project = {
  id: 'p1', title: 'My app', description: 'A build.', githubUrl: 'https://github.com/a/b', imageUrl: 'https://example.com/a.png',
  tags: ['React'], author: { username: 'ama', school: 'UG' }, _count: { upvotes: 0, comments: 0 }, comments: [],
  feedbackRequest: 'Is sign-up clear?',
};
const review = { id: 'c1', content: 'Clear and fast', createdAt: '2026-12-25T10:00:00Z', user: { username: 'kofi' } };

let calls;
const open = (username, data = project) => {
  const user = { id: 'u1', username, role: 'USER' };
  localStorage.setItem('jasbuilt_token', 't');
  localStorage.setItem('jasbuilt_user', JSON.stringify(user));
  window.history.pushState({}, '', '/projects/p1');
  vi.stubGlobal('fetch', vi.fn((url, { method = 'GET', body } = {}) => {
    const { pathname } = new URL(url);
    if (method !== 'GET') calls.push([`${method} ${pathname}`, JSON.parse(body)]);
    if (method === 'POST') return json({ ...review, id: 'c2', content: JSON.parse(body).content, user });
    if (method === 'PATCH') return json({});
    return json({ '/api/auth/me': { user }, '/api/projects/p1': data }[pathname] ?? []);
  }));
  render(<App />);
};

describe('reviews', () => {
  beforeEach(() => {
    calls = [];
    localStorage.clear();
    window.scrollTo = vi.fn();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('posts the answers as one comment, and keeps the draft when switching', async () => {
    open('kofi');
    const works = await screen.findByLabelText('What works well?');
    expect(screen.getByRole('button', { name: 'Post review' })).toBeDisabled();
    fireEvent.change(works, { target: { value: 'The colours' } });

    fireEvent.click(screen.getByRole('button', { name: 'Quick comment' }));
    expect(screen.queryByRole('button', { name: 'Post review' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Guided review' }));
    fireEvent.change(screen.getByLabelText('Did you find a bug?'), { target: { value: 'Sign-up froze' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post review' }));

    expect(await screen.findByText('Sign-up froze', { selector: '.comment-text p' })).toBeInTheDocument();
    expect(calls).toEqual([
      ['POST /api/projects/p1/comments', { content: '**What works well**\n\nThe colours\n\n**Bugs**\n\nSign-up froze' }],
    ]);
    await waitFor(() => expect(works).toHaveValue(''));
  });

  it('lets the owner mark feedback as helpful', async () => {
    open('ama', { ...project, comments: [review] });
    const mark = await screen.findByRole('button', { name: "Mark @kofi's comment as helpful" });
    expect(screen.queryByRole('button', { name: 'Guided review' })).toBeNull();
    fireEvent.click(mark);
    await waitFor(() => expect(mark).toHaveAttribute('aria-pressed', 'true'));
    expect(calls).toEqual([['PATCH /api/comments/c1/helpful', { helpful: true }]]);
  });

  it('shows everyone else what helped, without a button', async () => {
    open('kofi', { ...project, comments: [{ ...review, helpfulAt: '2026-12-25T11:00:00Z' }] });
    expect(await screen.findByText('The builder found this helpful')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /as helpful/ })).toBeNull();
  });

  it('closes a code block left open, so the next heading still shows', () => {
    expect(writeReview({ works: '```js\nrun()', bugs: 'None', confusing: ' ' })).toBe(
      '**What works well**\n\n```js\nrun()\n```\n\n**Bugs**\n\nNone'
    );
  });
});
