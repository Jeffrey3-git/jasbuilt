import React from 'react';
import { Link } from 'react-router-dom';
import { SignInLink } from '../ui/SignInLink';
import { motion } from 'motion/react';
import { ArrowUp, ArrowUpRight, Rocket } from 'lucide-react';
import { AUTHOR } from '../../config/author';
import { useAuth } from '../../hooks/useAuth';

const ExternalLink = ({ href, children }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">
    {children}
    <ArrowUpRight size={13} strokeWidth={2.25} aria-hidden="true" />
  </a>
);

// Light the outlined wordmark under the cursor (CSS variables, no re-render).
const trackWordmark = (e) => {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
};

export const Footer = () => {
  const { isAuthenticated, user } = useAuth();
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <motion.div
          className="footer-top"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-40px' }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="footer-pitch">
            <p className="page-command">
              <span className="page-command-prompt">$</span> git push origin future
              <span className="footer-caret" aria-hidden="true" />
            </p>
            <h2>
              Built something? <span>Ship it.</span>
            </h2>
            <p>The Product Hunt for Ghanaian student devs.</p>
            <Link to="/submit" className="btn-brand">
              <Rocket size={16} strokeWidth={2.25} />
              {isAuthenticated ? 'Ship a build' : 'Join JASBuilt'}
            </Link>
          </div>

          <nav className="footer-column" aria-label="Explore">
            <h3>// explore</h3>
            <Link to="/">Feed</Link>
            {isAuthenticated && <Link to="/people">People</Link>}
            <Link to="/discussions">Discussions</Link>
            <Link to="/opportunities">Opportunities</Link>
            <Link to="/news">Tech news</Link>
            <Link to="/leaderboard">Leaderboard</Link>
          </nav>

          <nav className="footer-column" aria-label="Your account">
            <h3>// you</h3>
            {isAuthenticated ? (
              <>
                <Link to={`/profile/${user?.username}`}>Your profile</Link>
                <Link to="/submit">Ship a build</Link>
              </>
            ) : (
              <SignInLink>Sign in or join</SignInLink>
            )}
          </nav>

          <nav className="footer-column" aria-label="The maker">
            <h3>// maker</h3>
            <ExternalLink href={AUTHOR.github}>GitHub</ExternalLink>
            <ExternalLink href={AUTHOR.linkedin}>LinkedIn</ExternalLink>
          </nav>
        </motion.div>

        <div className="footer-wordmark" onPointerMove={trackWordmark} aria-hidden="true">
          <span>JASBUILT</span>
          <span className="footer-wordmark-lit">JASBUILT</span>
        </div>

        <div className="footer-bottom">
          <p>
            &copy; {year} JASBuilt. Built by {AUTHOR.name}.
          </p>
          <button type="button" onClick={() => window.scrollTo(0, 0)}>
            Back to top
            <ArrowUp size={14} strokeWidth={2.25} />
          </button>
        </div>
      </div>
    </footer>
  );
};
