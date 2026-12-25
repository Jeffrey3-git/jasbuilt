import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Plus, Rocket, X } from 'lucide-react';
import { errorText } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { usePageTitle } from '../hooks/usePageTitle';
import { addTags, MAX_TAGS } from '../lib/tags';
import { TECH_TAGS } from '@shared/index';

export const Submit = () => {
  const navigate = useNavigate();
  const { token, user } = useAuth();
  const toast = useToast();
  usePageTitle('Ship a build');
  
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    githubUrl: '',
    liveUrl: '',
    feedbackRequest: '',
  });
  const [selectedTags, setSelectedTags] = useState([]);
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
    if (!imageFile) return setError('Please upload a project screenshot.');
    if (imageFile.size > 5 * 1024 * 1024) return setError('Choose a screenshot smaller than 5 MB.');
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
    submissionPayload.append('image', imageFile);
    submissionPayload.append('techStack', JSON.stringify(tags));
    submissionPayload.append('feedbackRequest', formData.feedbackRequest);

    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/projects`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: submissionPayload,
      });

      const data = await response.json();

      if (!response.ok) throw new Error(errorText(data, 'Failed to submit project.'));

      setSuccess(true);
      toast.success(`"${formData.title}" is live on the feed.`, { title: 'Shipped 🚀' });
      setTimeout(() => navigate(data?.project?.id ? `/projects/${data.project.id}` : '/'), 900);
    } catch (err) {
      setError(err.message === 'Failed to fetch' ? 'Could not reach the server. Try again in a few seconds.' : err.message);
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
          <span className="page-command-prompt">$</span> jasbuilt ship ./my-project
        </p>
        <h2>Ship a build</h2>
        <p className="submit-sub">Screenshot, repo link, stack. Tell reviewers what to look at and the community does the rest.</p>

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
          <label>Description</label>
          <textarea name="description" required maxLength={3000} value={formData.description} onChange={handleInputChange} placeholder="What does your app do? Who is it for? What did you learn?" rows="4" />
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
          <label>Screenshot <span className="optional">JPG, PNG or WebP, up to 5 MB</span></label>
          <input type="file" accept="image/jpeg,image/png,image/webp" required onChange={handleFileChange} className="file-input" />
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

        <button type="submit" disabled={submitting} className="btn-submit">
          {submitting ? (
            <>
              <span className="btn-spinner" aria-hidden="true" />
              Uploading…
            </>
          ) : (
            <>
              <Rocket size={17} strokeWidth={2.25} />
              Ship it
            </>
          )}
        </button>
      </motion.form>
    </div>
  );
};
