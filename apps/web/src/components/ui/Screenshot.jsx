import React from 'react';
import { backdropImage, responsiveImage } from '../../lib/image';

/**
 * A project screenshot that is never cropped. Shapes that don't match the
 * frame sit on a soft, blurred copy of themselves instead of empty bars.
 */
export const Screenshot = ({ url, widths, sizes, className = '', ...img }) => {
  const backdrop = backdropImage(url);
  return (
    <div
      className={`screenshot ${className}`}
      style={backdrop ? { backgroundImage: `url(${JSON.stringify(backdrop)})` } : undefined}
    >
      <img {...responsiveImage(url, widths, sizes)} {...img} />
    </div>
  );
};
