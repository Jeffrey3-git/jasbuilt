/** Markdown without its symbols, for short previews in lists. */
export const plainText = (markdown = '') =>
  markdown
    .replace(/^\s*(```|~~~).*$/gm, '') // Code fences; the code itself stays
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '')
    .replace(/(\*\*|__|~~)(?=\S)(.+?)\1/g, '$2')
    .replace(/(^|[^*\w])\*(?=\S)([^*\n]+?)\*(?!\w)/g, '$1$2')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Wraps the selected text in a code block on its own lines.
 * Returns { text, selection } with the code selected.
 */
export const insertCode = (text, start, end) => {
  const before = text.slice(0, start);
  const after = text.slice(end);
  const opening = `${before && !before.endsWith('\n') ? '\n' : ''}\`\`\`\n`;
  const closing = `\n\`\`\`${after.startsWith('\n') ? '' : '\n'}`;
  const code = text.slice(start, end);
  const from = start + opening.length;
  return { text: before + opening + code + closing + after, selection: [from, from + code.length] };
};
