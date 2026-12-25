import React, { useId, useState } from 'react';
import { ClipboardCheck, MessageCircle, SendHorizontal } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import { REVIEW_PROMPTS, writeReview } from '../../lib/review';
import { ReplyForm } from '../ui/ReplyForm';

/** Three short questions, sent as one comment. */
const GuidedReview = ({ onSend }) => {
  const toast = useToast();
  const id = useId();
  const [answers, setAnswers] = useState({});
  const [posting, setPosting] = useState(false);
  const review = writeReview(answers);

  const submit = async (e) => {
    e.preventDefault();
    if (!review || posting) return;
    setPosting(true);
    try {
      await onSend(review);
      setAnswers({});
      toast.success('Thanks for helping a fellow builder.', { title: 'Review posted' });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPosting(false);
    }
  };

  return (
    <form onSubmit={submit} className="reply-form review-form">
      <div>
        {REVIEW_PROMPTS.map(({ key, title, hint }) => (
          <div key={key} className="review-prompt">
            <label htmlFor={`${id}-${key}`}>{title}</label>
            <textarea
              id={`${id}-${key}`}
              rows="2"
              maxLength={1200}
              placeholder={hint}
              value={answers[key] ?? ''}
              onChange={(e) => setAnswers((current) => ({ ...current, [key]: e.target.value }))}
            />
          </div>
        ))}
        <div className="review-send">
          <small>Answer any that apply.</small>
          <button type="submit" className="btn-brand" disabled={!review || posting}>
            <SendHorizontal size={15} strokeWidth={2.25} />
            {posting ? 'Posting…' : 'Post review'}
          </button>
        </div>
      </div>
    </form>
  );
};

/** Lets someone choose between a guided review and a quick comment. Both keep their draft when switching. */
export const ReviewForm = ({ onSend, startGuided }) => {
  const [guided, setGuided] = useState(startGuided);

  return (
    <>
      <div className="review-modes" role="group" aria-label="Kind of feedback">
        <button type="button" aria-pressed={guided} onClick={() => setGuided(true)}>
          <ClipboardCheck size={14} strokeWidth={2.25} />
          Guided review
        </button>
        <button type="button" aria-pressed={!guided} onClick={() => setGuided(false)}>
          <MessageCircle size={14} strokeWidth={2.25} />
          Quick comment
        </button>
      </div>
      <div hidden={!guided}>
        <GuidedReview onSend={onSend} />
      </div>
      <div hidden={guided}>
        <CommentForm onSend={onSend} />
      </div>
    </>
  );
};

export const CommentForm = ({ onSend }) => (
  <ReplyForm
    onSend={onSend}
    label="Write a comment"
    placeholder="Ask a question, or say what you think…"
    button="Comment"
    sent="Comment posted."
  />
);
