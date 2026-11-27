import React, { useState } from 'react';
import { Plus, Tag, X } from 'lucide-react';
import {
  formatTagLabel,
  MAX_TAGS_PER_READING,
  normalizeReadingTags,
  normalizeTagValue,
  SUGGESTED_READING_TAGS,
} from '../utils/readingTags';

interface ReadingTagsEditorProps {
  tags: string[];
  onChangeTags: (nextTags: string[]) => void;
  title?: string;
  compact?: boolean;
}

export const ReadingTagsEditor: React.FC<ReadingTagsEditorProps> = ({
  tags,
  onChangeTags,
  title = 'Categorize Reading',
  compact = false,
}) => {
  const [draftTag, setDraftTag] = useState('');
  const [tagFeedback, setTagFeedback] = useState<string | null>(null);

  const normalizedTags = normalizeReadingTags(tags);
  const isAtLimit = normalizedTags.length >= MAX_TAGS_PER_READING;

  const handleToggleTag = (tag: string) => {
    setTagFeedback(null);
    const clean = normalizeTagValue(tag);
    if (!clean) return;

    if (normalizedTags.includes(clean)) {
      onChangeTags(normalizedTags.filter((t) => t !== clean));
      return;
    }

    if (isAtLimit) {
      setTagFeedback(`Maximum of ${MAX_TAGS_PER_READING} tags per reading reached.`);
      return;
    }

    onChangeTags([...normalizedTags, clean]);
  };

  const handleAddCustomTag = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setTagFeedback(null);

    const clean = normalizeTagValue(draftTag);
    if (!clean) {
      setTagFeedback('Enter letters or numbers (e.g. #career or #clarity).');
      return;
    }

    if (normalizedTags.includes(clean)) {
      setDraftTag('');
      return;
    }

    if (isAtLimit) {
      setTagFeedback(`Maximum of ${MAX_TAGS_PER_READING} tags per reading reached.`);
      return;
    }

    onChangeTags([...normalizedTags, clean]);
    setDraftTag('');
  };

  return (
    <div
      className={`rounded-2xl bg-[#f4efe4]/85 dark:bg-stone-950/75 border border-amber-800/15 dark:border-amber-500/20 ${
        compact ? 'p-4 space-y-3' : 'p-5 space-y-4'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300">
          <Tag className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
          <span>{title}</span>
        </div>
        <span className="text-[11px] font-mono text-stone-600 dark:text-stone-400 tabular-nums">
          {normalizedTags.length}/{MAX_TAGS_PER_READING} tags
        </span>
      </div>

      {/* Active Assigned Tags */}
      {normalizedTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {normalizedTags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-600/15 dark:bg-amber-500/15 border border-amber-700/30 dark:border-amber-400/40 text-xs font-mono text-amber-900 dark:text-amber-200"
            >
              <span>{formatTagLabel(tag)}</span>
              <button
                type="button"
                onClick={() => handleToggleTag(tag)}
                aria-label={`Remove tag ${formatTagLabel(tag)}`}
                className="text-amber-800/80 dark:text-amber-300/80 hover:text-rose-700 dark:hover:text-rose-300 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-500 rounded"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Suggested Quick-Tag Buttons */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-mono text-stone-600 dark:text-stone-400">
          Quick categories:
        </span>
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTED_READING_TAGS.map((preset) => {
            const isActive = normalizedTags.includes(preset);
            return (
              <button
                key={preset}
                type="button"
                onClick={() => handleToggleTag(preset)}
                aria-pressed={isActive}
                disabled={!isActive && isAtLimit}
                className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-40 disabled:cursor-not-allowed ${
                  isActive
                    ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                    : 'bg-white dark:bg-stone-900 border-amber-800/20 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:border-amber-600 dark:hover:border-amber-400 hover:text-amber-900 dark:hover:text-amber-100'
                }`}
              >
                {formatTagLabel(preset)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Tag Input */}
      <form onSubmit={handleAddCustomTag} className="flex items-center gap-2">
        <input
          type="text"
          value={draftTag}
          onChange={(e) => {
            setDraftTag(e.target.value);
            if (tagFeedback) setTagFeedback(null);
          }}
          placeholder="Add custom tag (e.g. #decision, #family)..."
          aria-label="Custom reading tag"
          maxLength={36}
          className="flex-1 min-w-0 px-3.5 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-600 dark:focus:border-amber-400"
        />
        <button
          type="submit"
          disabled={!draftTag.trim() || isAtLimit}
          className="px-3.5 py-1.5 rounded-xl bg-[#f4efe4] dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/30 text-xs font-mono text-amber-900 dark:text-amber-200 hover:bg-amber-100/80 dark:hover:bg-stone-800 flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Tag</span>
        </button>
      </form>

      {tagFeedback && (
        <p className="text-[11px] font-mono text-rose-700 dark:text-rose-300">
          {tagFeedback}
        </p>
      )}
    </div>
  );
};
