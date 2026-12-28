import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { addTags } from '../../lib/tags';

/**
 * Chips to choose from, plus an Other box for anything not listed. The form owns
 * `text`, so it can include what was typed but not added yet (see addTags).
 */
export const TagPicker = ({ options, tags, onChange, text, onTextChange, max, noun, inputLabel, placeholder }) => {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');

  const toggle = (tag) => {
    setError('');
    onChange(tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag]);
  };
  const add = () => {
    const { tags: next, error: problem } = addTags(tags, text, { known: options, max, noun });
    setError(problem || '');
    if (problem) return;
    onChange(next);
    onTextChange('');
  };
  const toggleOther = () => {
    if (open) onTextChange('');
    setError('');
    setOpen(!open);
  };

  return (
    <>
      <div className="tags-grid">
        {options.map((tag) => {
          const active = tags.includes(tag);
          return (
            <button
              type="button"
              key={tag}
              className={`tag-chip ${active ? 'active' : ''}`}
              aria-pressed={active}
              disabled={!active && tags.length >= max}
              onClick={() => toggle(tag)}
            >
              {tag}
            </button>
          );
        })}
        {tags.filter((tag) => !options.includes(tag)).map((tag) => (
          <button type="button" key={tag} className="tag-chip active custom" onClick={() => toggle(tag)} aria-label={`Remove ${tag}`}>
            {tag}
            <X size={12} strokeWidth={2.5} />
          </button>
        ))}
        <button type="button" className="tag-chip custom other" aria-expanded={open} onClick={toggleOther}>
          <Plus size={12} strokeWidth={2.5} />
          Other
        </button>
      </div>
      {open && (
        <div className="other-stack">
          <div className="other-stack-row">
            <input
              type="text"
              autoFocus
              aria-label={inputLabel}
              aria-describedby="other-stack-hint"
              value={text}
              onChange={(e) => onTextChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault(); // Add it instead of sending the form
                add();
              }}
              placeholder={placeholder}
            />
            <button type="button" className="btn-add-stack" onClick={add} disabled={!text.trim()}>Add</button>
          </div>
          <small id="other-stack-hint">Separate several with commas or semicolons, or add them one by one.</small>
          {error && <small className="other-stack-error" role="alert">{error}</small>}
        </div>
      )}
    </>
  );
};
