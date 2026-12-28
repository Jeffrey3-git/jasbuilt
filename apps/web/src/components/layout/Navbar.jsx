import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { SignInLink } from '../ui/SignInLink';
import { motion, useScroll, useSpring } from 'motion/react';
import { Bell, Trophy, Menu, X, LayoutGrid, LogOut, Briefcase, MessagesSquare, Newspaper, Plus, ShieldCheck, ArrowRight, Users } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useNotifications } from '../../hooks/useNotifications';
import { useToast } from '../../hooks/useToast';
import { Avatar } from '../ui/Avatar';

const NavItem = ({ to, icon: Icon, children, onClick, end }) => (
  <NavLink to={to} end={end} onClick={onClick} className="nav-link">
    {({ isActive }) => (
      <>
        {Icon && <Icon size={15} strokeWidth={2.25} />}
        <span className="nav-link-text">{children}</span>
        {isActive && (
          <motion.span
            layoutId="nav-active"
            className="nav-active-indicator"
            transition={{ type: 'spring', stiffness: 500, damping: 38 }}
          />
        )}
      </>
    )}
  </NavLink>
);

export const Navbar = () => {
  const { isAuthenticated, user, logoutSession } = useAuth();
  const { unread } = useNotifications();
  const toast = useToast();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  const { scrollY, scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 200, damping: 40 });

  useEffect(() => scrollY.on('change', (y) => setScrolled(y > 12)), [scrollY]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (e) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const handleSignOut = () => {
    const name = user?.username;
    logoutSession();
    closeMenu();
    navigate('/');
    toast.info('Your session has ended. See you next build.', {
      title: name ? `Signed out of @${name}` : 'Signed out',
    });
  };

  return (
    <header className={`site-nav ${scrolled || menuOpen ? 'is-solid' : ''}`}>
      <nav className="site-nav-bar" aria-label="Main">
        <Link to="/" className="nav-brand" onClick={closeMenu}>
          <img src="/favicon.svg" alt="" width="30" height="30" />
          <span>
            JAS<em>Built</em>
          </span>
        </Link>

        <div id="nav-links" className={`nav-links ${menuOpen ? 'open' : ''}`}>
          <NavItem to="/" end icon={LayoutGrid} onClick={closeMenu}>Feed</NavItem>
          {isAuthenticated && <NavItem to="/people" icon={Users} onClick={closeMenu}>People</NavItem>}
          <NavItem to="/discussions" icon={MessagesSquare} onClick={closeMenu}>Discussions</NavItem>
          <NavItem to="/opportunities" icon={Briefcase} onClick={closeMenu}>Opportunities</NavItem>
          <NavItem to="/news" icon={Newspaper} onClick={closeMenu}>News</NavItem>
          <NavItem to="/leaderboard" icon={Trophy} onClick={closeMenu}>Leaderboard</NavItem>

          {isAuthenticated && (
            <NavItem to={`/profile/${user?.username}`} onClick={closeMenu}>
              <Avatar user={user} className="nav-avatar" />
              @{user?.username}
            </NavItem>
          )}

          {user?.role === 'ADMIN' && (
            <NavItem to="/admin" icon={ShieldCheck} onClick={closeMenu}>Admin</NavItem>
          )}

          {/* Phones have no room for this in the bar itself */}
          {isAuthenticated && menuOpen && (
            <button type="button" className="nav-link nav-menu-signout" onClick={handleSignOut}>
              <LogOut size={16} strokeWidth={2.25} />
              Sign out
            </button>
          )}
        </div>

        <div className="nav-actions">
          {isAuthenticated ? (
            <>
              <Link to="/submit" className="btn-brand btn-sm" onClick={closeMenu}>
                <Plus size={15} strokeWidth={2.5} />
                Ship
              </Link>
              <NavLink
                to="/notifications"
                className="nav-bell"
                onClick={closeMenu}
                aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
                title="Notifications"
              >
                <Bell size={16} strokeWidth={2.25} />
                {unread > 0 && <span className="nav-bell-count" aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
              </NavLink>
              <button type="button" onClick={handleSignOut} className="btn-logout" aria-label="Sign out" title="Sign out">
                <LogOut size={16} strokeWidth={2.25} />
              </button>
            </>
          ) : (
            <SignInLink className="btn-brand btn-sm nav-signin" onClick={closeMenu}>
              Sign in
              <ArrowRight size={15} strokeWidth={2.5} />
            </SignInLink>
          )}

          <button
            type="button"
            className="nav-menu-toggle"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
            aria-controls="nav-links"
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        <motion.span className="nav-progress" style={{ scaleX: progress }} aria-hidden="true" />
      </nav>
    </header>
  );
};
