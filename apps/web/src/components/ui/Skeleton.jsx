import React from 'react';

export const SkeletonCard = () => (
  <div className="skeleton-card" aria-hidden="true">
    <div className="skeleton skeleton-media" />
    <div className="skeleton-card-body">
      <div className="skeleton skeleton-line w-60 h-lg" />
      <div className="skeleton skeleton-line w-30" />
      <div className="skeleton skeleton-line w-90" />
      <div className="skeleton skeleton-line w-75" />
      <div className="skeleton-row">
        <div className="skeleton skeleton-pill" />
        <div className="skeleton skeleton-pill" />
      </div>
    </div>
  </div>
);

export const SkeletonGrid = ({ count = 6, label = 'Loading projects' }) => (
  <div className="projects-grid" role="status" aria-label={label}>
    {Array.from({ length: count }, (_, i) => (
      <SkeletonCard key={i} />
    ))}
  </div>
);

export const SkeletonRows = ({ count = 5, label = 'Loading' }) => (
  <div className="skeleton-rows" role="status" aria-label={label}>
    {Array.from({ length: count }, (_, i) => (
      <div className="skeleton-list-row" key={i} aria-hidden="true">
        <div className="skeleton skeleton-rank" />
        <div className="skeleton skeleton-thumb" />
        <div className="skeleton-row-text">
          <div className="skeleton skeleton-line w-40 h-lg" />
          <div className="skeleton skeleton-line w-25" />
        </div>
        <div className="skeleton skeleton-pill" />
      </div>
    ))}
  </div>
);
