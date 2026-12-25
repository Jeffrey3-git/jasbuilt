import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../src/App';
import { nestReplies } from '../src/lib/replies';

const json = (body, status = 200) =>
  Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(body) });

const ama = { id: 'u1', username: 'ama', name: 'Ama', role: 'USER' };
const kofi = { username: 'kofi', name: 'Kofi', school: 'UG', avatarUrl: null };
const thread = (id, title) => ({
  id, title, body: 'Docs or videos?', tags: ['Prisma'], author: kofi, _count: { upvotes: 2, replies: 0 },
  replies: [], createdAt: '2026-12-01T00:00:00Z', lastActivityAt: '2026-12-01T00:00:00Z',
});

let calls;
const start = (path, routes, user = ama) => {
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

describe('discussions', () => {
  beforeEach(() => {
    calls = [];
    localStorage.clear();
    window.scrollTo = vi.fn();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('filters by the topic in the URL and loads more pages', async () => {
    start('/discussions?topic=Prisma', {
      'GET /api/discussions': (q) =>
        json(q.get('page') === '2'
          ? { threads: [thread('t1', 'First'), thread('t2', 'Second')], hasMore: false }
          : { threads: [thread('t1', 'First')], hasMore: true }),
    }, null);

    expect(await screen.findByRole('link', { name: 'First' })).toHaveAttribute('href', '/discussions/t1');
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByRole('link', { name: 'Second' })).toBeInTheDocument();

    expect(screen.getAllByRole('link', { name: 'First' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    expect(calls).toContainEqual(['GET /api/discussions', { sort: 'newest', tag: 'Prisma', page: '2' }]);
  });

  it('needs a topic, then posts and opens the new discussion', async () => {
    start('/discussions/new', {
      'POST /api/discussions': () => json(thread('t9', 'My question'), 201),
      'GET /api/discussions/t9': () => json(thread('t9', 'My question')),
    });

    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'My question' } });
    fireEvent.change(screen.getByLabelText('Details'), { target: { value: 'Docs or videos?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post discussion' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Pick at least one topic.');

    fireEvent.click(screen.getByRole('button', { name: 'Prisma' }));
    fireEvent.click(screen.getByRole('button', { name: 'Post discussion' }));
    expect(await screen.findByRole('heading', { name: 'My question' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/discussions/t9');
    expect(calls).toContainEqual(['POST /api/discussions', { title: 'My question', body: 'Docs or videos?', tags: ['Prisma'] }]);
  });

  it('adds your reply to the end of the thread', async () => {
    const first = { id: 'r1', content: 'Read the docs', createdAt: '2026-12-02T00:00:00Z', user: kofi };
    start('/discussions/t1', {
      'GET /api/discussions/t1': () => json({ ...thread('t1', 'First'), replies: [first] }),
      'POST /api/discussions/t1/replies': () => json({ ...first, id: 'r2', content: 'Thanks!', user: ama }, 201),
    });

    const box = await screen.findByLabelText('Write a reply');
    fireEvent.change(box, { target: { value: 'Thanks!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reply' }));

    const added = await screen.findByText('Thanks!', { selector: '.comment-text p' });
    expect(screen.getByText('Read the docs').compareDocumentPosition(added)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await waitFor(() => expect(box).toHaveValue(''));
  });

  it('answers a reply underneath it, and shows removed ones as a placeholder', async () => {
    const at = '2026-12-02T00:00:00Z';
    start('/discussions/t1', {
      'GET /api/discussions/t1': () =>
        json({
          ...thread('t1', 'First'),
          replies: [
            { id: 'r1', parentId: null, removed: true },
            { id: 'r2', parentId: 'r1', content: 'Read the docs', createdAt: at, user: kofi },
          ],
        }),
      'POST /api/discussions/t1/replies': () =>
        json({ id: 'r3', parentId: 'r2', content: 'Which page?', createdAt: at, user: ama }, 201),
    });

    expect(await screen.findByText('This reply was removed.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reply to @kofi' }));
    const box = screen.getByLabelText('Your reply to @kofi');
    fireEvent.change(box, { target: { value: 'Which page?' } });
    fireEvent.submit(box.closest('form'));

    const added = await screen.findByText('Which page?', { selector: '.comment-text p' });
    const parent = screen.getByText('Read the docs').closest('.reply-node');
    expect(parent).toContainElement(added);
    expect(calls).toContainEqual(['POST /api/discussions/t1/replies', { content: 'Which page?', parentId: 'r2' }]);
    await waitFor(() => expect(screen.queryByLabelText('Your reply to @kofi')).toBeNull());
  });

  it('nests three levels, then names who is being answered', () => {
    const reply = (id, parentId) => ({ id, parentId, user: { username: `u${id}` } });
    const [one, two] = nestReplies([reply('1', null), reply('2', '1'), reply('3', '2'), reply('4', '3'), reply('5', '4'), reply('6', null)]);
    const deepest = one.children[0].children;
    expect(deepest.map((n) => [n.reply.id, n.level, n.answering])).toEqual([['3', 3, undefined], ['4', 3, 'u3'], ['5', 3, 'u4']]);
    expect(two.reply.id).toBe('6');
  });

  it('lets signed-out visitors read but not reply', async () => {
    start('/discussions/t1', { 'GET /api/discussions/t1': () => json(thread('t1', 'First')) }, null);

    expect(await screen.findByRole('heading', { name: 'First' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Write a reply')).toBeNull();
    expect(screen.getByTitle('Sign in to upvote')).toBeDisabled();
  });
});
