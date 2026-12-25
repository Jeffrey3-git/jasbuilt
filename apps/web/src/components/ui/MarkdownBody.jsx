import React, { useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkBreaks from 'remark-breaks';
import remarkGfm from 'remark-gfm';
import { Check, Copy } from 'lucide-react';

const CodeBlock = ({ children }) => {
  const ref = useRef(null);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(ref.current.innerText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Copying is blocked in this browser; the code can still be selected by hand.
    }
  };

  return (
    <div className="code-block">
      <pre ref={ref} tabIndex={0}>{children}</pre>
      <button type="button" onClick={copy} aria-label={copied ? 'Copied' : 'Copy code'}>
        {copied ? <Check size={14} strokeWidth={2.5} /> : <Copy size={14} strokeWidth={2.25} />}
      </button>
    </div>
  );
};

const components = {
  // Page titles own the big headings
  h1: 'h3',
  h2: 'h3',
  h3: 'h4',
  h4: 'h5',
  h5: 'h6',
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow ugc">{children}</a>
  ),
  // Pictures from other sites could track readers, so only their description is shown
  img: ({ alt }) => <>{alt}</>,
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  table: ({ children }) => (
    <div className="table-scroll" tabIndex={0}>
      <table>{children}</table>
    </div>
  ),
};

/** Raw HTML in the text is shown as text or dropped, never run. */
const MarkdownBody = ({ children, rehypePlugins }) => (
  <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]} rehypePlugins={rehypePlugins} components={components}>
    {children}
  </ReactMarkdown>
);

export default MarkdownBody;
