export const REVIEW_PROMPTS = [
  { key: 'works', title: 'What works well?', heading: 'What works well', hint: 'The part you liked, or would keep as it is' },
  { key: 'confusing', title: "What's confusing?", heading: "What's confusing", hint: 'Where you got stuck, or had to guess' },
  { key: 'bugs', title: 'Did you find a bug?', heading: 'Bugs', hint: 'What you did, what happened, and what you expected' },
];

// A code block someone forgot to close would swallow the headings after it
const closeCode = (text) => ((text.match(/^\s*```/gm) ?? []).length % 2 ? `${text}\n\`\`\`` : text);

/** Turns the answers into one Markdown comment, leaving out the empty ones. */
export const writeReview = (answers) =>
  REVIEW_PROMPTS.filter(({ key }) => answers[key]?.trim())
    .map(({ key, heading }) => `**${heading}**\n\n${closeCode(answers[key].trim())}`)
    .join('\n\n');
