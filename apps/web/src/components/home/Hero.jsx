import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { SignInLink } from '../ui/SignInLink';
import { ArrowRight, ArrowDown, ArrowBigUp, MessageSquareText } from 'lucide-react';
import { useCountUp } from '../../hooks/useCountUp';
import { Screenshot } from '../ui/Screenshot';
import { TechBackdrop } from '../ui/TechBackdrop';

const Stat = ({ value, label, loaded }) => {
  const display = useCountUp(loaded ? value : 0);

  return (
    <div className="hero-stat">
      <span className="hero-stat-value">{loaded ? display.toLocaleString() : '—'}</span>
      <span className="hero-stat-label">{label}</span>
    </div>
  );
};

// Shown when there are no projects yet (or while the API is waking up).
const TerminalCard = () => (
  <div className="hero-terminal">
    <div className="hero-terminal-bar">
      <span /><span /><span />
      <p>~/my-project</p>
    </div>
    <pre>
      <code>
        <span className="t-dim">$</span> git push origin main{'\n'}
        <span className="t-dim">$</span> jasbuilt ship .{'\n'}
        <span className="t-ok">✓</span> Live on JASBuilt{'\n'}
        <span className="t-ok">✓</span> Feedback requested{'\n'}
        <span className="t-dim">$</span> <span className="t-caret" />
      </code>
    </pre>
  </div>
);

const ShowcaseCard = ({ project, index }) => (
  <Link
    to={`/projects/${project.id}`}
    className={`hero-showcase-card card-${index}`}
    tabIndex={-1}
    aria-hidden="true"
  >
    <div className="hero-showcase-img">
      <Screenshot url={project.imageUrl} widths={[320, 640]} sizes="320px" alt="" />
    </div>
    <div className="hero-showcase-body">
      <div>
        <h4>{project.title}</h4>
        <p>
          @{project.author?.username} · {project.author?.school}
        </p>
      </div>
      <span className="hero-showcase-votes">
        <ArrowBigUp size={14} strokeWidth={2.5} />
        {project._count?.upvotes ?? 0}
      </span>
    </div>
    {project.feedbackRequest && (
      <span className="hero-showcase-feedback">
        <MessageSquareText size={11} strokeWidth={2.5} />
        Seeking feedback
      </span>
    )}
  </Link>
);

/**
 * Landing hero for signed-out visitors.
 * `projects` is the unfiltered project list (or null while it loads).
 */
export const Hero = ({ projects }) => {
  const loaded = Array.isArray(projects);

  const stats = useMemo(() => {
    if (!loaded) return { projects: 0, schools: 0, upvotes: 0 };
    return {
      projects: projects.length,
      schools: new Set(projects.map((p) => p.author?.school).filter(Boolean)).size,
      upvotes: projects.reduce((sum, p) => sum + (p._count?.upvotes ?? 0), 0),
    };
  }, [projects, loaded]);

  const showcase = useMemo(
    () =>
      loaded
        ? [...projects]
            .sort((a, b) => (b._count?.upvotes ?? 0) - (a._count?.upvotes ?? 0))
            .slice(0, 3)
        : [],
    [projects, loaded]
  );

  const scrollToFeed = () => {
    document.getElementById('feed')?.scrollIntoView({ block: 'start' });
  };

  return (
    <section className="landing-hero">
      <TechBackdrop />

      <div className="hero-inner">
        <div className="hero-copy">
          <span className="hero-eyebrow reveal" style={{ '--d': '0ms' }}>
            <span className="pulse-dot" />
            Built by student devs across Ghana
          </span>

          <h1 className="reveal" style={{ '--d': '90ms' }}>
            Ship your project.
            <br />
            <span className="hero-gradient-text">Get it seen.</span>
          </h1>

          <p className="hero-sub reveal" style={{ '--d': '180ms' }}>
            JASBuilt is where students from Ghana&apos;s universities show off what
            they&apos;ve built, collect upvotes, and get honest feedback from other builders.
          </p>

          <div className="hero-ctas reveal" style={{ '--d': '270ms' }}>
            <SignInLink className="hero-btn-primary">
              Join JASBuilt
              <ArrowRight size={18} strokeWidth={2.5} />
            </SignInLink>
            <button type="button" className="hero-btn-ghost" onClick={scrollToFeed}>
              Explore projects
              <ArrowDown size={16} strokeWidth={2.25} />
            </button>
          </div>

          <div className="hero-stats reveal" style={{ '--d': '360ms' }}>
            <Stat value={stats.projects} label="projects shipped" loaded={loaded} />
            <Stat value={stats.schools} label="campuses" loaded={loaded} />
            <Stat value={stats.upvotes} label="upvotes given" loaded={loaded} />
          </div>
        </div>

        <div className="hero-visual reveal" style={{ '--d': '200ms' }} aria-hidden="true">
          {showcase.length > 0 ? (
            showcase.map((project, i) => (
              <ShowcaseCard key={project.id} project={project} index={i} />
            ))
          ) : (
            <TerminalCard />
          )}
        </div>
      </div>
    </section>
  );
};
