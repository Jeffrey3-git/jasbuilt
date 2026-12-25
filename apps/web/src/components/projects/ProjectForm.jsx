import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Check, Plus, Rocket, X } from 'lucide-react';
import { apiSend } from '../../lib/api';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { MarkdownField } from '../ui/MarkdownField';
import { Screenshot } from '../ui/Screenshot';
import { addTags, MAX_TAGS } from '../../lib/tags';
import { PROJECT_ROLES, TECH_TAGS } from '@shared/index';

/** Ships a new project, or edits `project` when it is given. */
export const ProjectForm = ({ project }) => {
  const editing = Boolean(project);
  const navigate = useNavigate();
  const { token, user } = useAuth();
  const toast = useToast();
  
  const [formData, setFormData] = useState({
    title: project?.title ?? '',
    description: project?.description ?? '',
    githubUrl: project?.githubUrl ?? '',
    liveUrl: project?.liveUrl ?? '',
    feedbackRequest: project?.feedbackRequest ?? '',
    lookingNote: project?.lookingNote ?? '',
  });
  const [selectedTags, setSelectedTags] = useState(project?.tags ?? []);
  const [lookingFor, setLookingFor] = useState(project?.lookingFor ?? []);
  const [otherOpen, setOtherOpen] = useState(false);
  const [otherText, setOtherText] = useState('');
  const [tagError, setTagError] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleInputChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleFileChange = (e) => {
    setImageFile(e.target.files[0]);
  };

  const handleOtherAdd = () => {
    const { tags, error: problem } = addTags(selectedTags, otherText);
    setTagError(problem || '');
    if (problem) return;
    setSelectedTags(tags);
    setOtherText('');
  };

  const handleRoleToggle = (role) =>
    setLookingFor(lookingFor.includes(role) ? lookingFor.filter(r => r !== role) : [...lookingFor, role]);

  const handleTagToggle = (tag) => {
    setTagError('');
    if (selectedTags.includes(tag)) {
      setSelectedTags(selectedTags.filter(t => t !== tag));
    } else {
      setSelectedTags([...selectedTags, tag]);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!imageFile && !editing) return setError('Please upload a project screenshot.');
    if (imageFile?.size > 5 * 1024 * 1024) return setError('Choose a screenshot smaller than 5 MB.');
    // Include anything typed under Other but not added yet
    const { tags, error: problem } = addTags(selectedTags, otherOpen ? otherText : '');
    if (problem) return setError(problem);
    if (tags.length === 0) return setError('Please select at least one tech tag.');

    setSubmitting(true);
    setError('');

    const submissionPayload = new FormData();
    submissionPayload.append('title', formData.title);
    submissionPayload.append('description', formData.description);
    submissionPayload.append('githubUrl', formData.githubUrl);
    submissionPayload.append('liveUrl', formData.liveUrl);
    if (imageFile) submissionPayload.append('image', imageFile);
    submissionPayload.append('techStack', JSON.stringify(tags));
    submissionPayload.append('feedbackRequest', formData.feedbackRequest);
    submissionPayload.append('lookingFor', JSON.stringify(lookingFor));
    submissionPayload.append('lookingNote', formData.lookingNote);

    try {
      const { project: saved } = await apiSend(
        editing ? 'PATCH' : 'POST',
        editing ? `/api/projects/${project.id}` : '/api/projects',
        { token, body: submissionPayload }
      );

      if (editing) {
        toast.success('Your changes are live.', { title: 'Project updated' });
        return navigate(`/projects/${project.id}`);
      }
      setSuccess(true);
      toast.success(`"${formData.title}" is live on the feed.`, { title: 'Shipped 🚀' });
      setTimeout(() => navigate(saved?.id ? `/projects/${saved.id}` : '/'), 900);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  return (
    <div className="submit-container">
      <motion.form
        onSubmit={handleSubmit}
        className="submit-card"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      >
        <p className="page-command">
          <span className="page-command-prompt">$</span> jasbuilt {editing ? 'edit' : 'ship'} ./my-project
        </p>
        <h2>{editing ? 'Edit your project' : 'Ship a build'}</h2>
        <p className="submit-sub">{editing
            ? 'Fix a detail, swap the screenshot or ask reviewers something new. Upvotes and comments stay.'
            : 'Screenshot, repo link, stack. Tell reviewers what to look at and the community does the rest.'}</p>

        {user?.school && (
          <div className="school-indicator">
            Publishing as <strong>@{user.username}</strong> from <strong>{user.school}</strong>
          </div>
        )}

        {success && <div className="success-banner">Shipped! Opening your project page…</div>}
        {error && <div className="error-banner">{error}</div>}

        <div className="form-group">
          <label>Project name</label>
          <input type="text" name="title" required maxLength={100} value={formData.title} onChange={handleInputChange} placeholder="e.g., JASBOT" />
        </div>

        <div className="form-group">
          <label htmlFor="project-description">Description</label>
          <MarkdownField
            id="project-description"
            required
            rows="6"
            maxLength={3000}
            value={formData.description}
            onChange={(description) => setFormData((current) => ({ ...current, description }))}
            placeholder="What does your app do? Who is it for? What did you learn?"
          />
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>Repository URL</label>
            <input type="url" name="githubUrl" required value={formData.githubUrl} onChange={handleInputChange} placeholder="https://github.com/..." />
          </div>
          <div className="form-group">
            <label>Live demo <span className="optional">optional</span></label>
            <input type="url" name="liveUrl" value={formData.liveUrl} onChange={handleInputChange} placeholder="https://..." />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="project-image">Screenshot <span className="optional">{editing ? 'Only if you want a new one. ' : ''}JPG, PNG or WebP, up to 5 MB</span></label>
          {editing && !imageFile && (
            <Screenshot url={project.imageUrl} widths={[320]} sizes="200px" className="current-shot" alt="Current screenshot" />
          )}
          <input id="project-image" type="file" accept="image/jpeg,image/png,image/webp" required={!editing} onChange={handleFileChange} className="file-input" />
        </div>

        <div className="form-group">
          <label>Tech stack <span className="optional">pick 1 to {MAX_TAGS}</span></label>
          <div className="tags-grid">
            {TECH_TAGS.map(tag => (
              <button type="button" key={tag} className={`tag-chip ${selectedTags.includes(tag) ? 'active' : ''}`} onClick={() => handleTagToggle(tag)}>
                {tag}
              </button>
            ))}
            {selectedTags.filter(tag => !TECH_TAGS.includes(tag)).map(tag => (
              <button type="button" key={tag} className="tag-chip active custom" onClick={() => handleTagToggle(tag)} aria-label={`Remove ${tag}`}>
                {tag}
                <X size={12} strokeWidth={2.5} />
              </button>
            ))}
            <button type="button" className="tag-chip custom other" aria-expanded={otherOpen} onClick={() => setOtherOpen(!otherOpen)}>
              <Plus size={12} strokeWidth={2.5} />
              Other
            </button>
          </div>
          {otherOpen && (
            <div className="other-stack">
              <div className="other-stack-row">
                <input
                  type="text"
                  autoFocus
                  aria-label="Other technologies"
                  aria-describedby="other-stack-hint"
                  value={otherText}
                  onChange={(e) => setOtherText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    e.preventDefault(); // Add it instead of sending the form
                    handleOtherAdd();
                  }}
                  placeholder="e.g. Flutter; Firebase; Kotlin"
                />
                <button type="button" className="btn-add-stack" onClick={handleOtherAdd} disabled={!otherText.trim()}>Add</button>
              </div>
              <small id="other-stack-hint">Separate several with commas or semicolons, or add them one by one.</small>
              {tagError && <small className="other-stack-error" role="alert">{tagError}</small>}
            </div>
          )}
        </div>

        <div className="form-group">
          <label>What should reviewers look at? <span className="optional">optional</span></label>
          <textarea
            name="feedbackRequest"
            maxLength={1000}
            value={formData.feedbackRequest}
            onChange={handleInputChange}
            placeholder="e.g. Is my auth flow secure? Does the onboarding feel confusing? Tell reviewers exactly what to look at."
            rows="3"
          />
        </div>

        <div className="form-group" role="group" aria-labelledby="looking-for-label">
          <span className="form-label" id="looking-for-label">Looking for <span className="optional">optional</span></span>
          <div className="tags-grid">
            {PROJECT_ROLES.map(role => (
              <button type="button" key={role} className={`tag-chip ${lookingFor.includes(role) ? 'active' : ''}`} aria-pressed={lookingFor.includes(role)} onClick={() => handleRoleToggle(role)}>
                {role}
              </button>
            ))}
          </div>
          {lookingFor.length > 0 && (
            <textarea
              name="lookingNote"
              aria-label="What they would help with"
              maxLength={300}
              value={formData.lookingNote}
              onChange={handleInputChange}
              placeholder="What would they help with? Don't put your phone number here, because everyone can see it."
              rows="2"
            />
          )}
        </div>

        <button type="submit" disabled={submitting} className="btn-submit">
          {submitting ? (
            <>
              <span className="btn-spinner" aria-hidden="true" />
              {editing ? 'Saving…' : 'Uploading…'}
            </>
          ) : (
            <>
              {editing ? <Check size={17} strokeWidth={2.5} /> : <Rocket size={17} strokeWidth={2.25} />}
              {editing ? 'Save changes' : 'Ship it'}
            </>
          )}
        </button>
      </motion.form>
    </div>
  );
};
