import React, { Suspense, lazy, memo } from 'react';

const Plain = ({ children }) => <div className="markdown-plain">{children}</div>;

// Loaded only when needed, and code colouring only for text with a code block.
// If one can't load, people still get the words.
const load = (importer) => lazy(() => importer().catch(() => ({ default: Plain })));
const MarkdownBody = load(() => import('./MarkdownBody'));
const MarkdownWithCode = load(() => import('./MarkdownWithCode'));
const CODE_BLOCK = /```|~~~/;

/** Formatted text written by people: Markdown with highlighted code, and no raw HTML. */
export const Markdown = memo(({ children, className = '' }) => {
  const Body = CODE_BLOCK.test(children) ? MarkdownWithCode : MarkdownBody;
  return (
    <div className={`markdown ${className}`}>
      <Suspense fallback={<Plain>{children}</Plain>}>
        <Body>{children}</Body>
      </Suspense>
    </div>
  );
});
