import React from 'react';
import rehypeHighlight from 'rehype-highlight';
import MarkdownBody from './MarkdownBody';

// Guesses the language when a block doesn't name one
const plugins = [[rehypeHighlight, { detect: true }]];

/** MarkdownBody with coloured code blocks. */
const MarkdownWithCode = ({ children }) => <MarkdownBody rehypePlugins={plugins}>{children}</MarkdownBody>;

export default MarkdownWithCode;
