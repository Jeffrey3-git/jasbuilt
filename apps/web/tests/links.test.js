import { describe, it, expect } from 'vitest';
import { webUrl } from '../src/lib/links';

describe('webUrl', () => {
  it('allows only normal web links', () => {
    expect(webUrl('https://example.com')).toBe('https://example.com');
    for (const bad of ['javascript:alert(1)', ' javascript:alert(1)', 'data:text/html,x', '//example.com', '', null, undefined]) {
      expect(webUrl(bad)).toBeNull();
    }
  });
});
