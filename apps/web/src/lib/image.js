/**
 * Cloudinary can resize and re-encode (WebP/AVIF) on the fly via the URL.
 * Other hosts are returned untouched.
 */
const transformed = (url, steps) =>
  /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/v\d+\//.test(url || '')
    ? url.replace('/image/upload/', `/image/upload/${steps}/`)
    : url;

export const imageAt = (url, width) => transformed(url, `f_auto,q_auto,c_limit,w_${width}`);

/** A tiny blurred copy, or null when the host can't make one. */
export const backdropImage = (url) => {
  const blurred = transformed(url, 'f_auto,q_auto,c_limit,w_64,e_blur:400');
  return blurred === url ? null : blurred;
};

/** src/srcSet/sizes props so each screen downloads only the pixels it needs. */
export const responsiveImage = (url, widths, sizes) => {
  const src = imageAt(url, widths[widths.length - 1]);
  if (src === url) return { src };
  return { src, srcSet: widths.map((w) => `${imageAt(url, w)} ${w}w`).join(', '), sizes };
};
