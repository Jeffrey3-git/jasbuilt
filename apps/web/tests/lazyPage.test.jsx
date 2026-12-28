import React, { Suspense } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { lazyPage, loadOrRefresh } from '../src/lib/lazyPage';
import { ErrorBoundary } from '../src/components/ui/ErrorBoundary';

const gone = () => Promise.reject(new Error('Failed to fetch dynamically imported module'));
const online = (ok) => vi.stubGlobal('fetch', vi.fn(() => (ok ? Promise.resolve({ ok }) : Promise.reject(new Error('offline')))));

describe('loading a page file that is missing', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('reloads once to pick up the new release, and never loops', async () => {
    online(true);
    const reload = vi.fn();
    loadOrRefresh(gone, reload);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));

    await expect(loadOrRefresh(gone, reload)).rejects.toThrow('Failed to fetch');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('shows a message instead of a blank site when offline', async () => {
    online(false);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Page = lazyPage(gone, 'Page');
    render(
      <>
        <nav>Menu</nav>
        <ErrorBoundary>
          <Suspense fallback="loading"><Page /></Suspense>
        </ErrorBoundary>
      </>
    );
    expect(await screen.findByText("This page didn't load")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByText('Menu')).toBeInTheDocument();
  });
});
