import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../src/App';

const project = {
  id: 'p1', title: 'My app', description: 'It works.', githubUrl: 'https://github.com/a/b', liveUrl: null, feedbackRequest: null,
  imageUrl: 'https://example.com/a.png', tags: ['React', 'Flutter'], lookingFor: ['Tester'], lookingNote: 'Try the login page', author: { username: 'ama', school: 'UG' }, comments: [],
};

let calls;
const start = (path, username) => {
  const user = { id: 'u1', username, school: 'UG', role: 'STUDENT' };
  localStorage.setItem('jasbuilt_token', 't');
  localStorage.setItem('jasbuilt_user', JSON.stringify(user));
  window.history.pushState({}, '', path);
  vi.stubGlobal('fetch', vi.fn((url, { method = 'GET', body } = {}) => {
    const { pathname } = new URL(url);
    calls.push([`${method} ${pathname}`, body]);
    const data = pathname === '/api/auth/me' ? { user } : pathname.startsWith('/api/users') ? { username, projects: [] } : method === 'PATCH' ? { project } : project;
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(data) });
  }));
  return render(<App />);
};
const sent = (route) => calls.find(([name]) => name === route);

describe('changing your own project', () => {
  beforeEach(() => {
    calls = [];
    localStorage.clear();
    window.scrollTo = vi.fn();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('fills in the form and saves without a new screenshot', async () => {
    const { container } = start('/projects/p1/edit', 'ama');
    const title = await screen.findByDisplayValue('My app');
    expect(screen.getByRole('button', { name: 'Remove Flutter' })).toBeInTheDocument();
    fireEvent.change(title, { target: { value: 'Better name' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mentor' }));
    fireEvent.submit(container.querySelector('form'));

    await waitFor(() => expect(sent('PATCH /api/projects/p1')).toBeDefined());
    const form = sent('PATCH /api/projects/p1')[1];
    expect(form.get('title')).toBe('Better name');
    expect(form.get('techStack')).toBe('["React","Flutter"]');
    expect(form.get('lookingFor')).toBe('["Tester","Mentor"]');
    expect(form.get('lookingNote')).toBe('Try the login page');
    expect(form.has('image')).toBe(false);
    expect(await screen.findByRole('link', { name: 'Edit' })).toBeInTheDocument();
  });

  it('deletes only after a confirmation', async () => {
    start('/projects/p1', 'ama');
    fireEvent.click(await screen.findByRole('button', { name: 'Delete project' }));
    const confirm = screen.getByText('Delete project', { selector: '.btn-danger' });
    expect(sent('DELETE /api/projects/p1')).toBeUndefined();
    fireEvent.click(confirm);
    await waitFor(() => expect(sent('DELETE /api/projects/p1')).toBeDefined());
    await waitFor(() => expect(window.location.pathname).toBe('/profile/ama'));
  });

  it('offers neither to anyone else', async () => {
    start('/projects/p1/edit', 'kofi');
    expect(await screen.findByText("This isn't your project")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'View the project' }));
    expect(await screen.findByRole('heading', { name: 'My app' })).toBeInTheDocument();
    expect(screen.getByText('Try the login page')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete project' })).toBeNull();
  });
});
