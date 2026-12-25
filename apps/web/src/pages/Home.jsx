import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Rocket, Search, MessageSquareText, ChevronDown } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePageTitle } from '../hooks/usePageTitle';
import { GH_SCHOOLS, PROJECT_ROLES, TECH_TAGS } from '@shared/index';
import { apiGet } from '../lib/api';
import { Hero } from '../components/home/Hero';
import { PageHeader } from '../components/layout/PageHeader';
import { ProjectCard, gridVariants } from '../components/projects/ProjectCard';
import { SkeletonGrid } from '../components/ui/Skeleton';
import { StatusState, RequestError } from '../components/ui/StatusState';

export const Home = () => {
  const { isAuthenticated, user, token } = useAuth();
  usePageTitle(isAuthenticated ? 'Feed' : 'Ship your project. Get it seen.');

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  // Unfiltered snapshot for the landing hero's stats and showcase (null until loaded).
  const [allProjects, setAllProjects] = useState(null);

  // Filtering states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSchool, setSelectedSchool] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [selectedRole, setSelectedRole] = useState('');
  const [seekingFeedbackOnly, setSeekingFeedbackOnly] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    const controller = new AbortController();

    const fetchProjects = async () => {
      setLoading(true);
      setError(null);

      const queryParams = new URLSearchParams();
      if (selectedSchool) queryParams.append('school', selectedSchool);
      if (selectedTag) queryParams.append('tag', selectedTag);
      if (selectedRole) queryParams.append('role', selectedRole);
      if (seekingFeedbackOnly) queryParams.append('seekingFeedback', 'true');

      try {
        const result = await apiGet(`/api/projects?${queryParams.toString()}`, {
          signal: controller.signal,
          token,
        });

        if (result.ok) {
          setProjects(result.data);
          if (!selectedSchool && !selectedTag && !selectedRole && !seekingFeedbackOnly) {
            setAllProjects(result.data);
          }
        } else {
          setError(result);
        }
        setLoading(false);
      } catch {
        // Aborted because the filters changed; the next request takes over.
      }
    };

    fetchProjects();
    return () => controller.abort();
  }, [selectedSchool, selectedTag, selectedRole, seekingFeedbackOnly, reloadKey, token]);

  // Client-side instant search
  const filteredProjects = projects.filter((project) => {
    if (!searchQuery.trim()) return true;

    const query = searchQuery.toLowerCase().replace(/^@/, '');

    return (
      project.title?.toLowerCase().includes(query) ||
      project.description?.toLowerCase().includes(query) ||
      project.author?.username?.toLowerCase().includes(query) ||
      project.tags?.some((tag) => tag.toLowerCase().includes(query))
    );
  });

  const hasFilters = Boolean(selectedSchool || selectedTag || selectedRole || seekingFeedbackOnly || searchQuery);
  const clearFilters = () => {
    setSearchQuery('');
    setSelectedSchool('');
    setSelectedTag('');
    setSelectedRole('');
    setSeekingFeedbackOnly(false);
  };

  const renderFeed = () => {
    if (loading) return <SkeletonGrid />;

    if (error) return <RequestError error={error} onRetry={retry} />;

    if (projects.length === 0) {
      return hasFilters ? (
        <StatusState
          code="0"
          title="Nothing matches those filters"
          message="No builds like that yet. Try widening the search."
        >
          <button type="button" className="btn-ghost" onClick={clearFilters}>
            Clear filters
          </button>
        </StatusState>
      ) : (
        <StatusState
          code="0"
          title="The feed is empty"
          message="No one has shipped yet. Push the first build and set the bar."
        >
          <Link to="/submit" className="btn-brand">
            <Rocket size={16} strokeWidth={2.25} />
            {isAuthenticated ? 'Ship the first build' : 'Create an account'}
          </Link>
        </StatusState>
      );
    }

    if (filteredProjects.length === 0) {
      return (
        <StatusState
          code="?"
          title={`No results for "${searchQuery}"`}
          message="Try a project name, a stack like React, or a @username."
        >
          <button type="button" className="btn-ghost" onClick={() => setSearchQuery('')}>
            Clear search
          </button>
        </StatusState>
      );
    }

    return (
      <motion.main
        className="projects-grid"
        variants={gridVariants}
        initial="hidden"
        animate="show"
        key={`${selectedSchool}|${selectedTag}|${selectedRole}|${seekingFeedbackOnly}`}
      >
        {filteredProjects.map((project) => (
          <ProjectCard key={project.id} project={project} />
        ))}
      </motion.main>
    );
  };

  return (
    <>
      {!isAuthenticated && <Hero projects={allProjects} />}

      <div className="home-feed-container">
        {isAuthenticated ? (
          <PageHeader
            command="~/feed"
            title={`What's shipping, ${user?.name?.split(' ')[0] || user?.username || 'builder'}?`}
            subtitle="Fresh builds from student devs across Ghana's campuses. Upvote what impresses you, review what asks for it."
            actions={
              <Link to="/submit" className="btn-brand btn-lg">
                <Rocket size={16} strokeWidth={2.25} />
                Ship a build
              </Link>
            }
          />
        ) : (
          <h2 className="section-label">
            <span>// latest builds</span>
          </h2>
        )}

        {/* Filter toolbar */}
        <section className="filter-bar" id="feed" aria-label="Filter projects">
          <label className="filter-search">
            <Search size={16} strokeWidth={2.25} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search projects"
              placeholder="Search builds, stacks, or @devs"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </label>

          <div className="filter-select">
            <select
              aria-label="Filter by institution"
              value={selectedSchool}
              onChange={(e) => setSelectedSchool(e.target.value)}
            >
              <option value="">All campuses</option>
              {GH_SCHOOLS.map((school) => (
                <option key={school.id} value={school.id}>
                  {school.id} — {school.name}
                </option>
              ))}
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </div>

          <div className="filter-select">
            <select
              aria-label="Filter by tech stack"
              value={selectedTag}
              onChange={(e) => setSelectedTag(e.target.value)}
            >
              <option value="">Any stack</option>
              {TECH_TAGS.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </div>

          <div className="filter-select">
            <select
              aria-label="Filter by who projects are looking for"
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
            >
              <option value="">Any role</option>
              <option value="any">Looking for anyone</option>
              {PROJECT_ROLES.map((role) => (
                <option key={role} value={role}>
                  {role} wanted
                </option>
              ))}
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </div>

          <label className={`filter-chip ${seekingFeedbackOnly ? 'active' : ''}`}>
            <input
              type="checkbox"
              checked={seekingFeedbackOnly}
              onChange={(e) => setSeekingFeedbackOnly(e.target.checked)}
            />
            <MessageSquareText size={14} strokeWidth={2.25} />
            Wants feedback
          </label>
        </section>

        {renderFeed()}
      </div>
    </>
  );
};
