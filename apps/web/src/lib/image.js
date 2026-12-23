/**
 * Cloudinary can resize and re-encode (WebP/AVIF) on the fly via the URL.
 * Other hosts are returned untouched.
 */
export const imageAt = (url, width) =>
  /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/v\d+\//.test(url || '')
    ? url.replace('/image/upload/', `/image/upload/f_auto,q_auto,c_limit,w_${width}/`)
    : url;

/** src/srcSet/sizes props so each screen downloads only the pixels it needs. */
export const responsiveImage = (url, widths, sizes) => {
  const src = imageAt(url, widths[widths.length - 1]);
  if (src === url) return { src };
  return { src, srcSet: widths.map((w) => `${imageAt(url, w)} ${w}w`).join(', '), sizes };
};
