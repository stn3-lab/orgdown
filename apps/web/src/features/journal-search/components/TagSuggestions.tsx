import type { TagSummary } from '@orgdown/orgdown-index';

interface TagSuggestionsProps {
  /** Tags to offer, most used first. */
  readonly tags: readonly TagSummary[];
  /**
   * Searches for a tag.
   * @param token - The tag's exact spelling in the journal.
   */
  readonly onSelect: (token: string) => void;
}

/**
 * The tag vocabulary, offered where the user is already looking for something.
 *
 * Shown while the search field is empty, because "what did I tag things with?"
 * is a question asked at exactly that moment. Each chip is labelled with the
 * spelling the journal actually uses, and searches for that same text, so what
 * the user clicks is what is matched.
 *
 * @param props - Component props.
 * @returns The rendered suggestions.
 */
const TagSuggestions = ({ tags, onSelect }: TagSuggestionsProps) => (
  <div className="mb-8">
    <p className="mb-2 text-label text-text-disabled">按标签筛选</p>
    <div className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <button
          key={tag.name}
          type="button"
          onClick={() => onSelect(tag.token)}
          className="rounded-full bg-bg-subtle px-2.5 py-1 text-small text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
        >
          {tag.token} <span className="text-label text-text-disabled">{tag.count}</span>
        </button>
      ))}
    </div>
  </div>
);

export default TagSuggestions;
