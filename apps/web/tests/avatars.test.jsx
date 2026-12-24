import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../src/App';
import { Avatar } from '../src/components/ui/Avatar';

const PHOTO = 'https://example.com/ama.jpg';
const ama = { id: 'u1', username: 'ama', name: 'Ama Mensah', role: 'USER', avatarUrl: null };
const json = (body, status = 200) =>
  Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(body) });

const openSettings = (user, answer) => {
  localStorage.setItem('jasbuilt_token', 't');
  localStorage.setItem('jasbuilt_user', JSON.stringify(user));
  window.history.pushState({}, '', '/settings');
  vi.stubGlobal('fetch', vi.fn((url, options = {}) => {
    if (url.endsWith('/api/auth/me')) return json({ user });
    if (url.endsWith('/api/users/me/avatar')) return answer(options);
    return json([]);
  }));
  return render(<App />);
};
const uploads = () => fetch.mock.calls.filter(([url]) => url.endsWith('/me/avatar'));
const choose = async (file) =>
  fireEvent.change(await screen.findByLabelText('Profile photo', { selector: 'input' }), { target: { files: [file] } });

describe('profile photos', () => {
  beforeEach(() => {
    localStorage.clear();
    window.scrollTo = vi.fn();
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows initials without a photo, and when the photo fails to load', () => {
    const { container, rerender } = render(<Avatar user={ama} letters={2} />);
    expect(container).toHaveTextContent('AM');

    rerender(<Avatar user={{ ...ama, avatarUrl: PHOTO }} letters={2} />);
    fireEvent.error(container.querySelector('img'));
    expect(container).toHaveTextContent('AM');
  });

  it('uploads the chosen photo and updates the navbar', async () => {
    const { container } = openSettings(ama, () => json({ avatarUrl: PHOTO }));
    const file = new File(['x'], 'me.png', { type: 'image/png' });
    await choose(file);
    expect(container.querySelector('.profile-avatar img')).toHaveAttribute('src', 'blob:preview');
    fireEvent.click(screen.getByRole('button', { name: 'Save photo' }));

    await waitFor(() => expect(container.querySelector('.nav-avatar img')).toHaveAttribute('src', PHOTO));
    const [, options] = uploads()[0];
    expect(options.method).toBe('PUT');
    expect(options.body.get('avatar').name).toBe('me.png');
    expect(options.headers['Content-Type']).toBeUndefined();
    expect(JSON.parse(localStorage.getItem('jasbuilt_user')).avatarUrl).toBe(PHOTO);
  });

  it('explains a wrong file without uploading it', async () => {
    openSettings(ama, () => json({}));
    await choose(new File(['x'], 'cv.pdf', { type: 'application/pdf' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('JPG, PNG or WebP');
    expect(uploads()).toHaveLength(0);
  });

  it('removes the photo and goes back to initials', async () => {
    const { container } = openSettings({ ...ama, avatarUrl: PHOTO }, () => json({ avatarUrl: null }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(container.querySelector('.profile-avatar')).toHaveTextContent('AM'));
    expect(uploads()[0][1].method).toBe('DELETE');
  });
});
