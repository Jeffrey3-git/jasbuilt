import React, { useEffect, useId, useRef, useState } from 'react';
import { Code, Eye, PenLine } from 'lucide-react';
import { insertCode } from '../../lib/markdown';
import { Markdown } from './Markdown';

/** A text box with a preview and a button for code. `onChange` receives the text; other props go to the textarea. */
export const MarkdownField = ({ value, onChange, maxLength, ...props }) => {
  const ref = useRef(null);
  const selection = useRef(null);
  const hintId = useId();
  const [preview, setPreview] = useState(false);
  const previewing = preview && value.trim() !== '';

  // Put the cursor back where they were typing after code is inserted
  useEffect(() => {
    if (!selection.current) return;
    ref.current?.focus();
    ref.current?.setSelectionRange(...selection.current);
    selection.current = null;
  }, [value]);

  const addCode = () => {
    const { selectionStart, selectionEnd } = ref.current;
    const next = insertCode(value, selectionStart, selectionEnd);
    if (next.text.length > maxLength) return;
    selection.current = next.selection;
    onChange(next.text);
  };

  return (
    <div className="markdown-field">
      {previewing ? (
        <Markdown className="markdown-preview">{value}</Markdown>
      ) : (
        <textarea
          {...props}
          ref={ref}
          aria-describedby={hintId}
          maxLength={maxLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      <div className="markdown-tools">
        <small id={hintId}>
          <code>**bold**</code> <code>`code`</code> <code>- list</code>
        </small>
        {!previewing && (
          <button type="button" onClick={addCode}>
            <Code size={14} strokeWidth={2.25} />
            Code block
          </button>
        )}
        <button type="button" aria-pressed={previewing} disabled={!value.trim()} onClick={() => setPreview(!previewing)}>
          {previewing ? <PenLine size={14} strokeWidth={2.25} /> : <Eye size={14} strokeWidth={2.25} />}
          {previewing ? 'Write' : 'Preview'}
        </button>
      </div>
    </div>
  );
};
