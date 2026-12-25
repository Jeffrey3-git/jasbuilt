import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../src/App';
import { backdropImage } from '../src/lib/image';
import { addTags, MAX_TAGS } from '../src/lib/tags';

describe('addTags', () => {
  it('splits typed names, fixes known spellings and skips repeats', () => {
    expect(addTags(['React'], 'flutter; postgresql, REACT\nC++ ;; Flutter')).toEqual({
      tags: ['React', 'flutter', 'PostgreSQL', 'C++'],
    });
  });

  it('explains names that are too long or too many', () => {
    expect(addTags([], 'a'.repeat(31)).error).toMatch('separate them');
    const many = Array.from({ length: MAX_TAGS + 1 }, (_, i) => `t${i}`).join(',');
    expect(addTags([], many).error).toMatch(`up to ${MAX_TAGS}`);
  });
});

describe('backdropImage', () => {
  it('only blurs images Cloudinary can transform', () => {
    expect(backdropImage('https://res.cloudinary.com/x/image/upload/v1/a.png')).toContain('e_blur');
    expect(backdropImage('https://example.com/a.png')).toBeNull();
    expect(backdropImage(null)).toBeNull();
  });
});

describe('shipping a project', () => {
  beforeEach(() => {
    localStorage.clear();
    window.scrollTo = vi.fn();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends technologies typed under Other, added or not', async () => {
    const user = { id: 'u1', username: 'ama', school: 'UG', role: 'STUDENT' };
    localStorage.setItem('jasbuilt_token', 't');
    localStorage.setItem('jasbuilt_user', JSON.stringify(user));
    window.history.pushState({}, '', '/submit');
    let sent;
    vi.stubGlobal('fetch', vi.fn((url, options = {}) => {
      if (options.method === 'POST') sent = options.body;
      const body = url.endsWith('/me') ? { user } : { project: { id: 'p1' } };
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
    }));
    const { container } = render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'React' }));
    fireEvent.click(screen.getByRole('button', { name: 'Other' }));
    const box = screen.getByLabelText('Other technologies');
    fireEvent.change(box, { target: { value: 'Flutter; Firebase' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Firebase' }));
    fireEvent.change(box, { target: { value: 'Kotlin' } });

    fireEvent.change(container.querySelector('input[type=file]'), {
      target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
    });
    fireEvent.submit(container.querySelector('form'));
    await waitFor(() => expect(sent).toBeDefined());
    expect(JSON.parse(sent.get('techStack'))).toEqual(['React', 'Flutter', 'Kotlin']);
  });
});
