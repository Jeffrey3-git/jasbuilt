import React from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PROJECT_ROLES } from '@shared/index';
import App from '../src/App';

describe('looking for', () => {
  beforeEach(() => {
    localStorage.clear();
    window.scrollTo = vi.fn();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows it on the card and filters the feed', async () => {
    const urls = [];
    const project = {
      id: 'p1', title: 'My app', description: 'It works.', imageUrl: 'https://example.com/a.png', tags: ['React'],
      lookingFor: ['Tester', 'Mentor', 'Technical writer'], author: { username: 'ama', school: 'UG' },
    };
    vi.stubGlobal('fetch', vi.fn((url) => {
      urls.push(url);
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([project]) });
    }));
    window.history.pushState({}, '', '/');
    render(<App />);

    expect((await screen.findByText('Tester, Mentor')).parentElement).toHaveTextContent('Looking for Tester, Mentor +1');
    fireEvent.change(screen.getByLabelText('Filter by who projects are looking for'), { target: { value: 'Mentor' } });
    await waitFor(() => expect(urls.at(-1)).toMatch(/\?role=Mentor$/));
  });

  it('uses the same roles as the API', () => {
    const source = readFileSync(resolve(__dirname, '../../api/src/controllers/projects.js'), 'utf8');
    const list = source.match(/const ROLES = \[([^\]]+)\]/)[1];
    expect([...list.matchAll(/'([^']+)'/g)].map((match) => match[1])).toEqual(PROJECT_ROLES);
  });
});
