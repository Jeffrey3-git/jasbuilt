import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { NotificationsProvider } from './hooks/useNotifications';
import { ToastProvider } from './hooks/useToast';
import { useSessionRefresh } from './hooks/useSessionRefresh';

import { Home } from './pages/Home';
import { Navbar } from './components/layout/Navbar';
import { LoadingState } from './components/ui/StatusState';
import { Footer } from './components/layout/Footer';
import { useReturnState } from './components/ui/SignInLink';

// Loaded on demand so the first visit only downloads the feed.
const loadPages = {
  auth: () => import('./pages/Auth'),
  submit: () => import('./pages/Submit'),
  profile: () => import('./pages/Profile'),
  leaderboard: () => import('./pages/Leaderboard'),
  project: () => import('./pages/ProjectDetail'),
  editProject: () => import('./pages/EditProject'),
  notifications: () => import('./pages/Notifications'),
  requests: () => import('./pages/Requests'),
  settings: () => import('./pages/Settings'),
  discussions: () => import('./pages/Discussions'),
  discussion: () => import('./pages/Discussion'),
  opportunities: () => import('./pages/Opportunities'),
  newOpportunity: () => import('./pages/NewOpportunity'),
  people: () => import('./pages/People'),
  editSkills: () => import('./pages/EditSkills'),
  hackathonTeam: () => import('./pages/HackathonTeam'),
  news: () => import('./pages/News'),
  suggestStory: () => import('./pages/SuggestStory'),
  newDiscussion: () => import('./pages/NewDiscussion'),
};
const Auth = lazy(() => loadPages.auth().then((m) => ({ default: m.Auth })));
const Submit = lazy(() => loadPages.submit().then((m) => ({ default: m.Submit })));
const Profile = lazy(() => loadPages.profile().then((m) => ({ default: m.Profile })));
const Leaderboard = lazy(() => loadPages.leaderboard().then((m) => ({ default: m.Leaderboard })));
const ProjectDetail = lazy(() => loadPages.project().then((m) => ({ default: m.ProjectDetail })));
const EditProject = lazy(() => loadPages.editProject().then((m) => ({ default: m.EditProject })));
const Notifications = lazy(() => loadPages.notifications().then((m) => ({ default: m.Notifications })));
const Requests = lazy(() => loadPages.requests().then((m) => ({ default: m.Requests })));
const Settings = lazy(() => loadPages.settings().then((m) => ({ default: m.Settings })));
const Discussions = lazy(() => loadPages.discussions().then((m) => ({ default: m.Discussions })));
const Discussion = lazy(() => loadPages.discussion().then((m) => ({ default: m.Discussion })));
const Opportunities = lazy(() => loadPages.opportunities().then((m) => ({ default: m.Opportunities })));
const NewOpportunity = lazy(() => loadPages.newOpportunity().then((m) => ({ default: m.NewOpportunity })));
const People = lazy(() => loadPages.people().then((m) => ({ default: m.People })));
const EditSkills = lazy(() => loadPages.editSkills().then((m) => ({ default: m.EditSkills })));
const HackathonTeam = lazy(() => loadPages.hackathonTeam().then((m) => ({ default: m.HackathonTeam })));
const News = lazy(() => loadPages.news().then((m) => ({ default: m.News })));
const SuggestStory = lazy(() => loadPages.suggestStory().then((m) => ({ default: m.SuggestStory })));
const NewDiscussion = lazy(() => loadPages.newDiscussion().then((m) => ({ default: m.NewDiscussion })));

// Left out of loadPages: only admins ever need it.
const Admin = lazy(() => import('./pages/Admin').then((m) => ({ default: m.Admin })));

// Fetch the other pages once the first has settled, so navigation stays instant.
const usePreloadPages = () => {
  useEffect(() => {
    const timer = setTimeout(() => {
      Object.values(loadPages).forEach((load) => load().catch(() => {}));
    }, 4000);
    return () => clearTimeout(timer);
  }, []);
};

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const { pathname } = useLocation();
  const returnState = useReturnState();

  if (isAuthenticated) return children;
  // Still fading out after you left (e.g. by signing out): don't redirect again
  if (window.location.pathname !== pathname) return null;
  return <Navigate to="/auth" replace state={returnState} />;
};

// Only decides what to show; the API enforces admin access itself.
const AdminRoute = ({ children }) => {
  const { user } = useAuth();

  return user?.role === 'ADMIN' ? children : <Navigate to="/" replace />;
};

const SessionRefresh = () => {
  useSessionRefresh();
  return null;
};

const pageTransition = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } },
  exit: { opacity: 0, y: -8, transition: { duration: 0.18, ease: 'easeIn' } },
};

// Old page fades out, then the new one fades in, then we reset scroll.
const AnimatedRoutes = () => {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait" onExitComplete={() => window.scrollTo(0, 0)}>
      <motion.div
        key={location.pathname}
        className="page-transition"
        variants={pageTransition}
        initial="initial"
        animate="animate"
        exit="exit"
      >
        <Suspense fallback={<LoadingState label="loading page" />}>
          <Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/auth" element={<Auth />} />
            <Route
              path="/submit"
              element={
                <ProtectedRoute>
                  <Submit />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <Settings />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <Notifications />
                </ProtectedRoute>
              }
            />
            <Route
              path="/requests"
              element={
                <ProtectedRoute>
                  <Requests />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings/skills"
              element={
                <ProtectedRoute>
                  <EditSkills />
                </ProtectedRoute>
              }
            />
            <Route
              path="/people"
              element={
                <ProtectedRoute>
                  <People />
                </ProtectedRoute>
              }
            />
            <Route path="/profile/:username" element={<Profile />} />
            <Route path="/discussions" element={<Discussions />} />
            <Route
              path="/discussions/new"
              element={
                <ProtectedRoute>
                  <NewDiscussion />
                </ProtectedRoute>
              }
            />
            <Route path="/discussions/:id" element={<Discussion />} />
            <Route path="/opportunities" element={<Opportunities />} />
            <Route
              path="/opportunities/new"
              element={
                <ProtectedRoute>
                  <NewOpportunity />
                </ProtectedRoute>
              }
            />
            <Route
              path="/opportunities/:id/team"
              element={
                <ProtectedRoute>
                  <HackathonTeam />
                </ProtectedRoute>
              }
            />
            <Route path="/news" element={<News />} />
            <Route
              path="/news/suggest"
              element={
                <ProtectedRoute>
                  <SuggestStory />
                </ProtectedRoute>
              }
            />
            <Route path="/leaderboard" element={<Leaderboard />} />
            <Route path="/projects/:id" element={<ProjectDetail />} />
            <Route
              path="/projects/:id/edit"
              element={
                <ProtectedRoute>
                  <EditProject />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <AdminRoute>
                  <Admin />
                </AdminRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </motion.div>
    </AnimatePresence>
  );
};

function App() {
  usePreloadPages();

  return (
    // The CSS reduced-motion rule can't reach JS-driven animations; this does.
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <NotificationsProvider>
          <ToastProvider>
            <BrowserRouter>
              <div className="app-shell">
                <SessionRefresh />
                <Navbar />
  
                <div className="app-content">
                  <AnimatedRoutes />
                </div>
  
                <Footer />
              </div>
            </BrowserRouter>
          </ToastProvider>
        </NotificationsProvider>
      </AuthProvider>
    </MotionConfig>
  );
}

export default App;
