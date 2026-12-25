import { TECH_TAGS } from '@shared/index';

// The server checks the same limits
export const MAX_TAGS = 16;
export const MAX_TAG_LENGTH = 30;

const same = (a, b) => a.toLowerCase() === b.toLowerCase();

/**
 * Adds typed technologies, separated by commas, semicolons or new lines.
 * Known names keep their usual spelling and repeats are skipped.
 * Returns { tags } or { error }.
 */
export const addTags = (selected, typed) => {
  const tags = [...selected];
  for (const part of typed.split(/[,;\n]/)) {
    const name = part.trim().replace(/\s+/g, ' ');
    if (!name || tags.some((tag) => same(tag, name))) continue;
    if (name.length > MAX_TAG_LENGTH) {
      return { error: `Keep each technology under ${MAX_TAG_LENGTH + 1} characters, and separate them with commas.` };
    }
    tags.push(TECH_TAGS.find((tag) => same(tag, name)) ?? name);
  }
  if (tags.length > MAX_TAGS) return { error: `You can list up to ${MAX_TAGS} technologies.` };
  return { tags };
};
