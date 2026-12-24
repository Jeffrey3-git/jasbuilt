/** One address per page: drops tracking parameters. Null unless it's a normal web link. */
export const cleanUrl = (link) => {
  try {
    const url = new URL(link);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) if (key.startsWith('utm_')) url.searchParams.delete(key);
    return url.href;
  } catch {
    return null;
  }
};
