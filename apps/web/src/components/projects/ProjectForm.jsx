import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Check, ImageUp, Rocket } from 'lucide-react';
import { apiSend } from '../../lib/api';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { MarkdownField } from '../ui/MarkdownField';
import { Screenshot } from '../ui/Screenshot';
import { TagPicker } from '../ui/TagPicker';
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
  const [otherText, setOtherText] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  // A small picture of the chosen file, so people can see they picked the right one
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!imageFile) return setPreview('');
    const url = URL.createObjectURL(imageFile);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const handleInputChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleFileChange = (e) => {
    setImageFile(e.target.files[0]);
  };

  const handleRoleToggle = (role) =>
    setLookingFor(lookingFor.includes(role) ? lookingFor.filter(r => r !== role) : [...lookingFor, role]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!imageFile && !editing) return setError('Please upload a project screenshot.');
    if (imageFile?.size > 5 * 1024 * 1024) return setError('Choose a screenshot smaller than 5 MB.');
    // Include anything typed under Other but not added yet
    const { tags, error: problem } = addTags(selectedTags, otherText);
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
          <p className="publishing-as">
            Publishing as <strong>@{user.username}</strong> from <strong>{user.school}</strong>
          </p>
        )}

        <div className="form-group">
          <label htmlFor="project-title">Project name</label>
          <input id="project-title" type="text" name="title" required maxLength={100} value={formData.title} onChange={handleInputChange} placeholder="e.g., JASBOT" />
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

        <h3 className="form-section">Show how it works</h3>

        <div className="form-row">
          <div className="form-group">
            <label htmlFor="project-repo">Code link</label>
            <input id="project-repo" type="url" name="githubUrl" required value={formData.githubUrl} onChange={handleInputChange} placeholder="https://github.com/..." />
          </div>
          <div className="form-group">
            <label htmlFor="project-demo">Live demo <span className="optional">optional</span></label>
            <input id="project-demo" type="url" name="liveUrl" value={formData.liveUrl} onChange={handleInputChange} placeholder="https://..." />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="project-image">Screenshot {editing && <span className="optional">only if you want a new one</span>}</label>
          <div className="file-drop">
            {preview ? (
              <img src={preview} alt="" />
            ) : editing ? (
              <Screenshot url={project.imageUrl} widths={[320]} sizes="112px" alt="Current screenshot" />
            ) : (
              <ImageUp size={26} strokeWidth={1.75} aria-hidden="true" />
            )}
            <div>
              <strong>{imageFile ? imageFile.name : 'Choose a picture or drop it here'}</strong>
              <span id="project-image-rules">{imageFile ? 'Click to choose another' : 'JPG, PNG or WebP, up to 5 MB'}</span>
            </div>
            <input
              id="project-image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-describedby="project-image-rules"
              required={!editing}
              onChange={handleFileChange}
            />
          </div>
        </div>

        <div className="form-group" role="group" aria-labelledby="project-stack">
          <span className="form-label" id="project-stack">Tech stack <span className="optional">pick 1 to {MAX_TAGS}</span></span>
          <TagPicker
            options={TECH_TAGS}
            tags={selectedTags}
            onChange={setSelectedTags}
            text={otherText}
            onTextChange={setOtherText}
            max={MAX_TAGS}
            noun="technologies"
            inputLabel="Other technologies"
            placeholder="e.g. Flutter; Firebase; Kotlin"
          />
        </div>

        <h3 className="form-section">Get help with it</h3>

        <div className="form-group">
          <label htmlFor="project-feedback">What should reviewers look at? <span className="optional">optional</span></label>
          <textarea
            id="project-feedback"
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
              rows="3"
            />
          )}
        </div>

        {success && <div className="success-banner">Shipped! Opening your project page…</div>}
        {error && <div className="error-banner" role="alert">{error}</div>}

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
