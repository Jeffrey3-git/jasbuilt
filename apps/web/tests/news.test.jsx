import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../src/App';

const json = (body, status = 200) =>
  Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(body) });
const story = (id, title, status) => ({
  id, title, status, url: `https://example.com/${id}`, source: 'TechCabal', publishedAt: '2026-12-01T00:00:00Z',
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
    calls.push([route, options.body && JSON.parse(options.body)]);
    return routes[route]?.(searchParams) ?? json(pathname === '/api/auth/me' ? { user } : []);
  }));
  render(<App />);
};

describe('tech news', () => {
  beforeEach(() => {
    calls = [];
    localStorage.clear();
    window.scrollTo = vi.fn();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('links each headline to its source in a new tab', async () => {
    start('/news', { 'GET /api/news': () => json({ stories: [story('n1', 'Big launch')], hasMore: false }) });

    const link = await screen.findByRole('link', { name: 'Big launch' });
    expect(link).toHaveAttribute('href', 'https://example.com/n1');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('lets an admin collect headlines and publish one', async () => {
    let pending = [];
    start('/admin', {
      'GET /api/admin/news': (q) => json(q.get('status') === 'PENDING' ? pending : []),
      'POST /api/admin/news/fetch': () => {
        pending = [story('n1', 'Big launch', 'PENDING')];
        return json({ added: 1, failed: ['TechCrunch'] });
      },
      'PATCH /api/admin/news/n1': () => { pending = []; return json({}); },
    }, { id: 'u2', username: 'boss', role: 'ADMIN' });

    const tabs = await screen.findByRole('group', { name: 'Admin sections' });
    fireEvent.click([...tabs.querySelectorAll('button')].find((b) => b.textContent === 'News'));
    expect(await screen.findByText('All caught up')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Check for news' }));
    expect(await screen.findByText("1 new headline to review. Couldn't reach TechCrunch.")).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Publish Big launch' }));

    expect(await screen.findByText('All caught up')).toBeInTheDocument();
    expect(calls).toContainEqual(['PATCH /api/admin/news/n1', { status: 'PUBLISHED' }]);

    fireEvent.click(screen.getByRole('button', { name: 'Skipped' }));
    expect(await screen.findByText(/deleted after 7 days/)).toBeInTheDocument();
  });
  it('lets an admin post their own story', async () => {
    let published = [];
    start('/admin', {
      'GET /api/admin/news': (q) => json(q.get('status') === 'PUBLISHED' ? published : []),
      'POST /api/admin/news': () => { published = [story('n2', 'My story', 'PUBLISHED')]; return json({}, 201); },
    }, { id: 'u2', username: 'boss', role: 'ADMIN' });

    const tabs = await screen.findByRole('group', { name: 'Admin sections' });
    fireEvent.click([...tabs.querySelectorAll('button')].find((b) => b.textContent === 'News'));
    fireEvent.click(await screen.findByRole('button', { name: 'Post a story' }));
    fireEvent.change(screen.getByLabelText('Headline'), { target: { value: 'My story' } });
    fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'https://example.com/n2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post story' }));

    expect(await screen.findByRole('button', { name: 'Take down My story' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Headline')).not.toBeInTheDocument();
    expect(calls).toContainEqual([
      'POST /api/admin/news', { title: 'My story', url: 'https://example.com/n2', source: '', isLocal: false },
    ]);
  });
  it('filters to local stories and lets a student suggest one', async () => {
    const all = [story('n1', 'World story'), { ...story('n2', 'Campus story'), isLocal: true }];
    start('/news', {
      'GET /api/news': (q) => json({ stories: q.get('local') ? all.slice(1) : all, hasMore: false }),
      'POST /api/news': () => json({ status: 'PENDING' }, 201),
    }, { id: 'u1', username: 'ama', role: 'USER' });

    expect(await screen.findByText('World story')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ghana & campus' }));
    expect(await screen.findByText('Campus story')).toBeInTheDocument();
    expect(screen.queryByText('World story')).not.toBeInTheDocument();
    expect(window.location.search).toBe('?local=1');

    fireEvent.click(screen.getByRole('link', { name: 'Suggest a story' }));
    fireEvent.change(await screen.findByLabelText('Headline'), { target: { value: 'New lab' } });
    fireEvent.change(screen.getByLabelText('Link to the story'), { target: { value: 'https://example.com/lab' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send for review' }));

    expect(await screen.findByText('Thanks! It goes live once an admin has checked it.')).toBeInTheDocument();
    expect(calls).toContainEqual([
      'POST /api/news', { title: 'New lab', url: 'https://example.com/lab', source: '', isLocal: true },
    ]);
  });
});
