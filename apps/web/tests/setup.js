import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';

// Pages are lazy-loaded; the first import in a run can take over the default 1s.
configure({ asyncUtilTimeout: 10000 });

// jsdom has no IntersectionObserver, which motion's whileInView relies on.
globalThis.IntersectionObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
