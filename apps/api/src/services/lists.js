/** Trims a list of typed names and drops repeats: "Flutter" and "flutter" are one, spelled the first way. */
export const uniqueNames = (list) => {
  const byName = new Map();
  for (const item of Array.isArray(list) ? list : []) {
    const name = typeof item === 'string' ? item.replace(/\s+/g, ' ').trim() : '';
    if (name && !byName.has(name.toLowerCase())) byName.set(name.toLowerCase(), name);
  }
  return [...byName.values()];
};
