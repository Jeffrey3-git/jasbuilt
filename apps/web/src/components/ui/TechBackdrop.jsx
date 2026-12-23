import React, { useEffect, useRef } from 'react';

/**
 * Animated grid + glow orbs + cursor spotlight. Place inside a positioned
 * parent with `isolation: isolate`; it tracks the pointer over that parent.
 */
export const TechBackdrop = ({ orbs = true }) => {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    const host = el?.parentElement;
    if (!host) return undefined;

    const handleMove = (e) => {
      const rect = host.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      el.style.setProperty('--my', `${e.clientY - rect.top}px`);
    };

    host.addEventListener('pointermove', handleMove);
    return () => host.removeEventListener('pointermove', handleMove);
  }, []);

  return (
    <div className="hero-bg" ref={ref} aria-hidden="true">
      <div className="hero-grid" />
      {orbs && (
        <>
          <div className="hero-orb orb-blue" />
          <div className="hero-orb orb-cyan" />
          <div className="hero-orb orb-warm" />
        </>
      )}
      <div className="hero-spotlight" />
    </div>
  );
};
