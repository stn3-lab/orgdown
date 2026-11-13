import {
  analyzeHeading,
  blockPanelOf,
  codeSpanContents,
  drawnEndOf,
  documentBlocks,
  drawerProperties,
  headingPrefixLength,
  listItemOf,
  loneVideoEmbedOf,
  mediaKindOf,
  namedBlockNames,
  normaliseTag,
  noteReference,
  parseBareLink,
  parseInlineLink,
  readValueSpans,
  tableContent,
  tokenizeOrgLine,
  type OrgCheckbox,
} from '@orgdown/orgdown-core';
import {
  useContext,
  useMemo,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import { classifyLink } from '@/shared/lib/org/classify-link';
import { WorkspaceContext } from '@/app/providers/workspace-context';
import { DEFAULT_PREVIEW_MODE } from '@/shared/lib/settings/preview-mode';
import { useNoteNames, type ResolveNoteName } from '@/shared/lib/org/note-names';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import { planningValueOf } from '@/shared/lib/org/planning-value';
import { spokenStamp } from '@/shared/lib/date/spoken-stamp';
import { BODY_LINE_PADDING_EM } from '@/shared/lib/style/body-line-height';
import PropertyList from './PropertyList';
import CodeBlock from './CodeBlock';
import CopyButton from './CopyButton';
import LinkCard from './LinkCard';
import OrgTable from './OrgTable';
import VideoEmbed from './VideoEmbed';
import { CHECKBOX_BOX_CLASS, CHECKBOX_TARGET_CLASS } from './checkbox-geometry';
import { DUE_TONE_CLASSES } from './due-tone-classes';
import { ORG_BLOCK_CLASSES } from './org-block-classes';
import {
  headingClassFor,
  ORG_HEADING_EM,
  ORG_HEADING_GAP_AFTER_EM,
  ORG_HEADING_GAP_BEFORE_EM,
} from './org-heading';
import { ORG_TOKEN_CLASSES, SPOKEN_TIMESTAMP_CLASSES } from './org-token-classes';
import { SOURCE_CHIP_CLASS } from './source-chip';

/**
 * The editor gives every ordinary line the same small vertical inset so a
 * click target does not sit directly against the line above it. The reading
 * renderer has to make exactly the same measurement; otherwise a journal row
 * grows by a few pixels when its reading becomes an editor and the stream has
 * to correct the scroll position after the swap.
 */
const BODY_LINE_PADDING_STYLE = {
  paddingBlock: `${BODY_LINE_PADDING_EM}em`,
} as const;

/** A drawer immediately below a heading belongs to that heading. */
const DRAWER_LINE = /^:([A-Za-z0-9_-]+):$/u;

/**
 * Reproduces the editor's fallback heading rhythm on the reading surface.
 *
 * The source's blank lines are authoritative (`ADR-0334`): the fallback is
 * only used when a heading has non-empty neighbours. The CSS length is anchored
 * to the content size because the heading wrapper itself is body-sized while
 * the heading's own type is scaled by its level.
 *
 * @param level - Heading depth from one.
 * @param previousLine - The line immediately above the heading.
 * @param nextLine - The line immediately below the heading.
 * @returns Padding that makes the reading line measure like the editor line.
 */
const headingRhythmStyle = (
  level: number,
  previousLine: string | undefined,
  nextLine: string | undefined,
): CSSProperties => {
  const index = Math.min(Math.max(Math.trunc(level), 1), ORG_HEADING_EM.length) - 1;
  const scale = Number.parseFloat(ORG_HEADING_EM[index] ?? '1');
  const gapBefore = previousLine !== undefined && previousLine.trim() !== '';
  const gapAfter =
    nextLine !== undefined &&
    nextLine.trim() !== '' &&
    !DRAWER_LINE.test(nextLine.trim());

  return {
    ...(gapBefore
      ? {
          paddingTop: `calc(var(--text-content) * ${scale} * ${ORG_HEADING_GAP_BEFORE_EM})`,
        }
      : {}),
    ...(gapAfter
      ? {
          paddingBottom: `calc(var(--text-content) * ${scale} * ${ORG_HEADING_GAP_AFTER_EM})`,
        }
      : {}),
  };
};

/**
 * Whether an address is a page this application could ask for a title.
 *
 * `classifyLink` answers "is this a link" (http, https and mailto); a card needs
 * the narrower question, because `mailto:` has nothing to read a title from
 * (`ADR-0217` §1: only `http`/`https` are eligible).
 *
 * @param href - The address a link was written with.
 * @returns `true` when the address is a page.
 */
const isPageAddress = (href: string): boolean => /^https?:/iu.test(href);

export interface OrgTextProps {
  /** Org Mode text to render. */
  readonly content: string;
  /**
   * Called with the raw token text when a tag is activated.
   *
   * The raw text (`#work` or `:work:`) is passed rather than the bare name, so a
   * caller can use it directly as a search term that is guaranteed to match.
   */
  readonly onTagClick?: ((tagToken: string) => void) | undefined;
  /** Called with the zero-based line index when a checkbox is toggled. */
  readonly onToggleCheckbox?: ((lineIndex: number) => void) | undefined;
  /**
   * Opens an `orgdown://` reference.
   *
   * Passed down rather than handled here because where a reference leads is a
   * routing question, and a renderer that knows about routes stops being a
   * renderer.
   */
  /**
   * Opens a reference the user activated.
   *
   * The second argument is the name the link was *written* as, when it was
   * written as one: the page it lands on is where a note that does not exist yet
   * can be created, and the title it starts with should be what the user typed
   * rather than the address that name became (`F-OE-009` AC-OE-009.1).
   */
  readonly onOpenReference?: ((reference: string, name?: string) => void) | undefined;
  /**
   * Opens a named block inside this same text (`F-OE-001`, `ADR-0018`).
   *
   * Passed down rather than handled here: a name resolves against the document
   * on screen, and going to a place on a page is the host's business. Without a
   * handler a reference is still drawn as one; it simply is not clickable,
   * which is honest about what this surface can do.
   */
  readonly onOpenBlock?: ((name: string) => void) | undefined;
  /**
   * Renders an attachment the application knows how to show (`F-CI-002`).
   *
   * Passed in rather than imported: this component draws text, and deciding
   * what an attachment looks like — an image, a recording, a player — belongs to
   * the layer that has a workspace to read it from.
   */
  readonly renderAttachment?:
    | ((path: string, label: string | null) => ReactNode)
    | undefined;
  /**
   * Zero-based line to mark as the one that was linked to (`F-OE-009`).
   *
   * A reference can name a section, and landing at the top of a long note is
   * not landing on it: the section is marked so the reader can see what they
   * were sent to.
   */
  readonly highlightLine?: number | undefined;
  /**
   * How large the text is drawn.
   *
   * `'content'` is a document at its own size (`ADR-0059`). `'small'` is a
   * *line* of one shown inside something else — a backlink's context in a list
   * row — where the sentence should be the size of the row rather than the size
   * of the page it came from.
   */
  readonly scale?: 'content' | 'small' | undefined;
  /**
   * Which face the text is drawn in (`ADR-0289`).
   *
   * `'ui'` is the interface's sans face: a row in a list, a context line under a
   * backlink, a preview. `'document'` is the writing face — the serif the editor
   * draws (`ADR-0055`), with the text in primary ink unless the caller says
   * otherwise.
   *
   * A surface that hands the same text to the editor when the line becomes
   * active passes `'document'`, so the line does not change face when it is
   * opened for writing. That change of face is what made the page jump.
   */
  readonly face?: 'ui' | 'document' | undefined;
  /**
   * Colour and surface classes applied to the rendered text block itself.
   *
   * Used by surfaces that need the same Org rendering with a different reading
   * tone — the journal stream is quieter than a document page. Layout classes
   * stay with the caller, so this only replaces the default text colour.
   */
  readonly textClassName?: string | undefined;
  /**
   * Whether a moment is said in words rather than spelled (`ADR-0257`).
   *
   * The one value the reading surface had no shape for: a `TODO`, a `[#A]`, a
   * `:tag:` list, a planning line and a property drawer have been drawn as what
   * they mean since `ADR-0057`/`ADR-0058`, and a stamp has always been its own
   * characters. With this on it is said the way the editor says it when the same
   * setting is on, from the same reader — so the two surfaces cannot disagree
   * about when something happened.
   */
  readonly renderValues?: boolean | undefined;
  /**
   * Activates a line without turning the reading surface into an editor.
   *
   * Annotation views use this to select the material written on a line. Links,
   * controls and form fields keep their own action; the callback only receives a
   * tap on the line itself.
   */
  readonly onActivateLine?: ((lineIndex: number) => void) | undefined;
  /** Lines with a meaningful line-level action, which become keyboard targets. */
  readonly activatableLines?: ReadonlySet<number> | undefined;
  /**
   * Draws source drawers as their compact folded form.
   *
   * Journal entries use the editor's folded source presentation when they are
   * far from the viewport. Without the same folded shape, a drawer that becomes
   * an editor on scroll changes the entry's height and moves every record below
   * it.
   */
  readonly compactSourceBlocks?: boolean | undefined;
}

/**
 * Renders one line with its Org tokens highlighted.
 * @param props - Component props.
 * @returns The rendered line.
 */
interface BlockReferenceProps {
  /** The name a reference points at, without the brackets. */
  readonly name: string;
  /** What the reader sees: the name, or the label of a written link. */
  readonly label: string;
  /** Whether this document has a block with that name. */
  readonly resolved: boolean;
  /** Where activating it leads, when the host can take the reader there. */
  readonly onOpenBlock?: ((name: string) => void) | undefined;
}

/**
 * One reference to a named block (`ADR-0018`).
 *
 * Shared by the two spellings — `((name))` and `[[name]]` — because they mean
 * the same thing and must not drift apart in how they behave. An unresolved
 * name keeps its place in the sentence and says so on hover: the user wrote it,
 * and a reference that silently disappears is worse than one that admits it
 * leads nowhere.
 *
 * @param props - Component props.
 * @returns The rendered reference.
 */
const BlockReference = ({ name, label, resolved, onOpenBlock }: BlockReferenceProps) => {
  if (resolved && onOpenBlock !== undefined) {
    return (
      <button
        type="button"
        title={`跳到 #+NAME: ${name}`}
        onClick={(event) => {
          // The block around this text is clickable; a reference must not also
          // drop the block into edit mode.
          event.stopPropagation();
          onOpenBlock(name);
        }}
        className={`${ORG_TOKEN_CLASSES['block-reference']} text-left`}
      >
        {label}
      </button>
    );
  }

  return (
    <span
      title={resolved ? `#+NAME: ${name}` : `没有叫「${name}」的块`}
      className={
        resolved
          ? ORG_TOKEN_CLASSES['block-reference']
          : 'text-text-disabled underline decoration-dotted'
      }
    >
      {label}
    </span>
  );
};

/**
 * A checkbox, as the reading surface draws it.
 *
 * One component for the two places a task appears: a line the tokenizer found a
 * checkbox in, and a list item whose marker was parsed away to draw a bullet.
 * They are the same thing to a reader, so they are the same control.
 *
 * @param props - The state, its line, and whether anyone can act on it.
 * @returns The control, or the characters when nobody can.
 */
const CheckboxControl = ({
  state,
  lineIndex,
  onToggle,
}: {
  readonly state: OrgCheckbox;
  readonly lineIndex: number;
  readonly onToggle?: ((lineIndex: number) => void) | undefined;
}) => {
  if (onToggle === undefined) {
    /*
     * With nobody listening, the characters are the honest thing to draw: a
     * control that cannot act would invite a click that does nothing.
     */
    const className =
      state === 'done'
        ? ORG_TOKEN_CLASSES['checkbox-done']
        : state === 'partial'
          ? ORG_TOKEN_CLASSES['checkbox-partial']
          : ORG_TOKEN_CLASSES.checkbox;
    return (
      <span className={className}>{state === 'done' ? '[X]' : state === 'partial' ? '[-]' : '[ ]'}</span>
    );
  }

  return (
    /*
     * One geometry with the editor's own widget (`checkbox-geometry.ts`,
     * `ADR-0289`): 14px of box inside a 24px target, the target pulled back by
     * the 5px it adds, so the line keeps its rhythm on both surfaces.
     */
    <label className={CHECKBOX_TARGET_CLASS}>
      <input
        type="checkbox"
        aria-label="切换任务状态"
        checked={state === 'done'}
        /*
         * Half-done is `[-]`, and the browser draws it as neither checked nor
         * unchecked. An `<input>` is replaced, so the state is set on the node
         * rather than drawn by a class (`ADR-0225`).
         */
        ref={(node) => {
          if (node !== null) {
            node.indeterminate = state === 'partial';
          }
        }}
        onClick={(event) => event.stopPropagation()}
        onChange={() => onToggle(lineIndex)}
        className={CHECKBOX_BOX_CLASS}
      />
    </label>
  );
};

/** Everything a line needs to be drawn, whatever draws it. */
interface InlineProps {
  readonly line: string;
  readonly lineIndex: number;
  readonly onTagClick?: ((tagToken: string) => void) | undefined;
  readonly onToggleCheckbox?: ((lineIndex: number) => void) | undefined;
  /**
   * Opens a reference the user activated.
   *
   * The second argument is the name the link was *written* as, when it was
   * written as one: the page it lands on is where a note that does not exist yet
   * can be created, and the title it starts with should be what the user typed
   * rather than the address that name became (`F-OE-009` AC-OE-009.1).
   */
  readonly onOpenReference?: ((reference: string, name?: string) => void) | undefined;
  readonly onOpenBlock?: ((name: string) => void) | undefined;
  /**
   * Whether this document has a block with a given name.
   *
   * Answered by the parent rather than resolved per line: reading the
   * document's names once is a pass over the text, and asking per line would be
   * that pass per line (`ADR-0018`).
   */
  readonly resolvesBlock: (name: string) => boolean;
  /**
   * Which note a name written in a link points at (`ADR-0153`).
   *
   * A workspace fact, so it comes from above rather than from this component:
   * the surfaces that draw links do not hold the notes, and asking the provider
   * is cheaper than threading a note list through every one of them.
   */
  readonly resolveName: ResolveNoteName;
  readonly renderAttachment?:
    | ((path: string, label: string | null) => ReactNode)
    | undefined;
  /**
   * Whether a moment is said rather than spelled (`ADR-0257`).
   *
   * The same setting the editor reads, so the two surfaces cannot disagree about
   * when something happened.
   */
  readonly renderValues?: boolean | undefined;
  readonly onActivateLine?: ((lineIndex: number) => void) | undefined;
  readonly activatableLines?: ReadonlySet<number> | undefined;
}

/**
 * Runs a line-level action unless the pointer hit an interactive descendant.
 *
 * @param event - Click on the rendered line.
 * @param lineIndex - Zero-based line index.
 * @param activate - The caller's line action, when it has one.
 */
const activateLine = (
  event: ReactMouseEvent<HTMLElement>,
  lineIndex: number,
  activate: ((lineIndex: number) => void) | undefined,
): void => {
  if (
    activate === undefined ||
    (event.target as Element).closest('a, button, input, select, textarea') !== null
  ) {
    return;
  }
  activate(lineIndex);
};

/**
 * A tag, drawn as quiet metadata.
 *
 * Both spellings end up here: `#读书` in prose and `:方法:` at the end of a
 * headline, which is why both are shown in the one spelling readers scan for:
 * `#name`. A tag the caller cannot act on still reads the same way — it is
 * metadata either way — but it is not a button, and saying it is one would be a
 * promise the surface cannot keep.
 *
 * @param props - The tag's name, the form it was written in, and what to do when
 *   it is activated.
 * @returns The chip.
 */
const TagChip = ({
  label,
  token,
  onTagClick,
}: {
  /** What every tag is called in the interface. */
  readonly label: string;
  readonly token: string;
  readonly onTagClick?: ((tagToken: string) => void) | undefined;
}) => {
  if (onTagClick === undefined) {
    return (
      <span data-org-tag className={ORG_TOKEN_CLASSES.tag}>
        {label}
      </span>
    );
  }
  return (
    <button
      type="button"
      data-org-tag
      onClick={(event) => {
        // The block around this text is clickable; activating a tag must not
        // also drop the block into edit mode.
        event.stopPropagation();
        onTagClick(token);
      }}
      className={`${ORG_TOKEN_CLASSES.tag} transition-colors hover:text-text-primary`}
    >
      {label}
    </button>
  );
};

/**
 * Draws one line's tokens.
 *
 * A plain array rather than an element, because two places need it: a line of
 * prose, and a cell of a table. The cell is why it is not a component with its
 * own wrapper — a `<div>` inside a `<td>` would be a table cell containing a
 * block.
 *
 * @param props - The line, and what its tokens may do.
 * @returns The nodes for that line.
 */
const inlineNodes = ({
  line,
  lineIndex,
  onTagClick,
  onToggleCheckbox,
  onOpenReference,
  onOpenBlock,
  resolvesBlock,
  resolveName,
  renderAttachment,
  renderValues = false,
  skipHeadingMarker = false,
}: InlineProps & {
  /**
   * Whether to leave out the stars a heading is written with.
   *
   * Set by the caller that draws the heading as a heading: the markup goes, and
   * the level is carried by type instead (`ADR-0057`). The line is still
   * tokenized in full — its keyword and its tags are tokens that only exist
   * because the line is a heading — so this is a drawing decision, not a parse.
   */
  readonly skipHeadingMarker?: boolean;
}): ReactNode[] => {
  const nodes: ReactNode[] = [];
  let cursor = 0;

  const tokens = tokenizeOrgLine(line);
  /*
   * What each value on this line says, and which of its characters are spelling
   * (`ADR-0257`): the brackets around `[#A]`, the colons around a headline's
   * `:方法:`. Core answers it once for both hosts, so this surface and the
   * editor's live preview cannot disagree about what a tag is called or how far
   * a tag run reaches.
   */
  const values = new Map(
    readValueSpans(line, undefined, { tokens }).map((value) => [value.start, value]),
  );
  tokens.forEach((token, index) => {
    if (token.start > cursor) {
      nodes.push(<span key={`text-${index}`}>{line.slice(cursor, token.start)}</span>);
    }

    const tokenText = line.slice(token.start, token.end);

    if (token.kind === 'heading' && skipHeadingMarker) {
      // The stars and the space Org requires after them: `headingPrefixLength`
      // is the one rule both surfaces hide them by.
      cursor = Math.min(headingPrefixLength(line), line.length);
      return;
    }

    if (token.kind === 'emphasis-marker') {
      /*
       * The markers are how emphasis is spelled, not what it says. The reading
       * surface shows the meaning — this is the same treatment `[[target][label]]`
       * gets — and the editor, where the text is being written, keeps them.
       */
      cursor = token.end;
      return;
    }

    /*
     * `[#A]` is Org's spelling of a priority; the chip says `#A`, which is what
     * the task board calls the same priority. The brackets are punctuation, and
     * an empty `[#]` — Org's "no priority" cookie — has nothing to say at all.
     */
    if (token.kind === 'priority') {
      const value = values.get(token.start);
      const letter = value?.text ?? tokenText.replace(/^\[|\]$/gu, '');
      if (letter !== '#') {
        nodes.push(
          <span key={`token-${index}`} className={ORG_TOKEN_CLASSES.priority}>
            {letter}
          </span>,
        );
      }
      cursor = value === undefined ? token.end : drawnEndOf(value);
      return;
    }

    /*
     * A tag is drawn by its name. `:方法:` is Org's spelling of one, and the
     * colons say "this is the headline's tag list" rather than belonging to the
     * tag — `normaliseTag` is the same function the search index uses, so a chip
     * and a search cannot disagree about what a tag is called.
     */
    if (token.kind === 'tag') {
      const name = normaliseTag(tokenText);
      const headlineForm = tokenText.startsWith(':');
      const value = values.get(token.start);
      nodes.push(
        <TagChip
          key={`token-${index}`}
          /*
           * Both spellings are the same tag. Showing the familiar `#name`
           * everywhere keeps the headline's delimiter syntax from becoming a
           * second visual language for the same fact.
           */
          label={`#${name}`}
          /*
           * The written spelling travels, not the bare name (`#work`, `:work:`):
           * a caller uses it as a search term, and the form the file contains is
           * guaranteed to match.
           */
          token={headlineForm ? `:${name}:` : `#${name}`}
          onTagClick={onTagClick}
        />,
      );
      /*
       * The last tag of a `:a:b:` run also swallows the colon that closed the
       * list, and core is the one that says so (`drawnEndOf`): advancing by the
       * token alone would draw that colon back as prose.
       */
      cursor = value === undefined ? token.end : drawnEndOf(value);
      return;
    }

    /*
     * A moment, when the workspace asks for values as shapes (`ADR-0257`): the
     * stamp says which day, which clock and which tone, and the brackets go.
     * A stamp that carries a repeater keeps its spelling — core declines to
     * offer a shape that would lose it.
     */
    if (token.kind === 'timestamp' && renderValues) {
      const value = values.get(token.start);
      if (value?.stamp != null) {
        nodes.push(
          <span
            key={`token-${index}`}
            className={
              SPOKEN_TIMESTAMP_CLASSES[tokenText.startsWith('<') ? 'active' : 'inactive']
            }
          >
            {spokenStamp(value.stamp)}
          </span>,
        );
        cursor = token.end;
        return;
      }
    }

    if (token.kind.startsWith('checkbox')) {
      const state: OrgCheckbox =
        token.kind === 'checkbox-done'
          ? 'done'
          : token.kind === 'checkbox-partial'
            ? 'partial'
            : 'empty';
      nodes.push(
        <CheckboxControl
          key={`token-${index}`}
          state={state}
          lineIndex={lineIndex}
          onToggle={onToggleCheckbox}
        />,
      );
      cursor = token.end;
      return;
    }

    if (token.kind === 'link') {
      const link = parseInlineLink(tokenText);
      const action = link === null ? null : classifyLink(link.target);
      // `parseInlineLink` falls back to the target when there is no
      // description, so the raw token is what says whether one was written.
      const label = link !== null && tokenText.includes('][') ? link.label : null;

      /*
       * A link the user wrote is a promise: it looks like a link, so activating
       * it has to go somewhere. An internal one stays in the app and an external
       * one opens a new tab; a target we will not act on — an unsafe scheme, a
       * relative path — is shown without any link affordance at all.
       */
      if (link !== null) {
        if (
          action?.kind === 'file' &&
          renderAttachment !== undefined &&
          // A PDF is an attachment too, but there is nothing to draw for it:
          // it keeps the plain link text rather than becoming blank space.
          mediaKindOf(action.path) !== null
        ) {
          nodes.push(<div key={`token-${index}`}>{renderAttachment(action.path, label)}</div>);
        } else if (action?.kind === 'internal' && onOpenReference !== undefined) {
          nodes.push(
            <button
              key={`token-${index}`}
              type="button"
              /*
               * The hover preview finds links by this attribute (`ADR-0056`)
               * rather than by prop-drilling a handler through every surface
               * that renders text.
               */
              data-org-link={action.reference}
              onClick={(event) => {
                // The block around this text is clickable; a link must not also
                // drop the block into edit mode.
                event.stopPropagation();
                onOpenReference(action.reference);
              }}
              className={`${ORG_TOKEN_CLASSES.link} text-left`}
            >
              {link.label}
            </button>,
          );
        } else if (action?.kind === 'external') {
          nodes.push(
            isPageAddress(action.href) ? (
              /*
               * A page can be asked what it is called, and only when the reader
               * asks (`ADR-0217`). A `mailto:` is a link but not a page — there
               * is nothing on the other end to read a title from — so it stays
               * the plain link it has always been.
               */
              <LinkCard key={`token-${index}`} href={action.href} label={link.label} />
            ) : (
              <a
                key={`token-${index}`}
                href={action.href}
                target="_blank"
                rel="noreferrer noopener"
                onClick={(event) => event.stopPropagation()}
                className={ORG_TOKEN_CLASSES.link}
              >
                {link.label}
              </a>
            ),
          );
        } else if (resolvesBlock(link.target)) {
          /*
           * `[[name]]` is Org's own way of pointing at a `#+NAME:` block, so it
           * is tried before the target is dismissed as something we do not act
           * on (`ADR-0018`) — and unlike `((name))`, it still means something
           * in Emacs.
           */
          nodes.push(
            <BlockReference
              key={`token-${index}`}
              name={link.target}
              label={link.label}
              resolved
              onOpenBlock={onOpenBlock}
            />,
          );
        } else if (action?.kind === 'name' && onOpenReference !== undefined) {
          /*
           * A name that is not a block of this document is **a note of that
           * name** (`ADR-0151`), and *which* note is the workspace's answer
           * (`ADR-0153`): `[[间隔重复]]` is how somebody with an Org vault points
           * at a document of their own, and the reference it becomes is the one
           * this application writes for that note — so opening it, the hover
           * preview and the graph all treat the two forms the same.
           *
           * A name nobody has written yet is a link like any other dangling
           * reference (`ADR-0061`). The word the user wrote travels with the
           * click because the page it lands on may offer to create that note, and
           * the title it starts with should be theirs rather than the address it
           * became.
           */
          const reference = noteReference(resolveName(action.name));
          nodes.push(
            <button
              key={`token-${index}`}
              type="button"
              data-org-link={reference}
              onClick={(event) => {
                event.stopPropagation();
                onOpenReference(reference, action.name);
              }}
              className={`${ORG_TOKEN_CLASSES.link} text-left`}
            >
              {link.label}
            </button>,
          );
        } else {
          nodes.push(<span key={`token-${index}`}>{link.label}</span>);
        }
        cursor = token.end;
        return;
      }
    }

    if (token.kind === 'bare-link') {
      /*
       * A URL typed as itself (`ADR-0211`): Org draws it as a link too, and the
       * address is both the target and what the reader sees.
       */
      const bare = parseBareLink(tokenText);
      const action = bare === null ? null : classifyLink(bare.target);
      nodes.push(
        bare !== null && action?.kind === 'external' ? (
          isPageAddress(action.href) ? (
            <LinkCard key={`token-${index}`} href={action.href} label={bare.label} />
          ) : (
            <a
              key={`token-${index}`}
              href={action.href}
              target="_blank"
              rel="noreferrer noopener"
              onClick={(event) => event.stopPropagation()}
              className={ORG_TOKEN_CLASSES.link}
            >
              {bare.label}
            </a>
          )
        ) : (
          <span key={`token-${index}`}>{tokenText}</span>
        ),
      );
      cursor = token.end;
      return;
    }

    if (token.kind === 'block-reference') {
      const name = tokenText.slice(2, -2).trim();
      nodes.push(
        <BlockReference
          key={`token-${index}`}
          name={name}
          label={name}
          /* A name means something in the document it was written in, and this
             component is holding that document (`ADR-0018`). */
          resolved={resolvesBlock(name)}
          onOpenBlock={onOpenBlock}
        />,
      );
      cursor = token.end;
      return;
    }

    /*
     * A code span is drawn as its contents: the chip's background is what says
     * "this is literal", and the delimiters are punctuation — the same rule the
     * exporter and live preview follow (`codeSpanContents`).
     */
    const drawn = token.kind === 'code' ? codeSpanContents(tokenText) : tokenText;
    nodes.push(
      <span key={`token-${index}`} className={ORG_TOKEN_CLASSES[token.kind]}>
        {drawn}
      </span>,
    );
    cursor = token.end;
  });

  if (cursor < line.length) {
    nodes.push(<span key="tail">{line.slice(cursor)}</span>);
  }

  return nodes;
};

/**
 * One line of prose, as the reading surface draws it.
 *
 * @param props - The line, its index, and what its tokens may do.
 * @returns The rendered line.
 */
const OrgLine = (
  props: InlineProps & {
    readonly isHighlighted?: boolean;
    readonly previousLine?: string | undefined;
    readonly nextLine?: string | undefined;
  },
) => {
  const {
    line,
    lineIndex,
    onActivateLine,
    activatableLines,
    isHighlighted = false,
    previousLine,
    nextLine,
  } = props;
  const mark = {
    'data-org-line': lineIndex,
    'data-org-source-line': lineIndex,
    ...(isHighlighted ? { 'data-highlighted': 'true' as const } : {}),
  };
  const activate = (event: ReactMouseEvent<HTMLElement>): void => {
    activateLine(event, lineIndex, onActivateLine);
  };
  const interactions =
    onActivateLine !== undefined && activatableLines?.has(lineIndex) === true
      ? {
          role: 'button' as const,
          tabIndex: 0,
          'aria-label': '定位这一行的资料',
          onClick: activate,
          onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onActivateLine(lineIndex);
            }
          },
        }
      : {};

  if (line === '') {
    return (
      <div {...mark} {...interactions} style={BODY_LINE_PADDING_STYLE}>
        {'\u00A0'}
      </div>
    );
  }

  /*
   * A heading is drawn as a heading: the stars go, and the level is carried by
   * the size of the type — the same trade the editor's live preview makes, from
   * the same scale (`ADR-0057`). The line is still one element, so a section
   * link still lands on it.
   */
  const facts = analyzeHeading(line);
  if (facts.isHeading) {
    return (
      <div
        {...mark}
        {...interactions}
        style={headingRhythmStyle(facts.level, previousLine, nextLine)}
        className={isHighlighted ? '-mx-2 rounded-[3px] bg-brand-primary/10 px-2' : undefined}
      >
        <span className={headingClassFor(facts.level)}>
          {/*
           * The whole line is tokenized — the keyword, the priority and the tags
           * are only tokens *because* it is a heading — and the stars are left
           * out while it is drawn. Slicing the line instead would have made the
           * title prose, and `TODO` a word (`ADR-0058`).
           */}
          {inlineNodes({ ...props, skipHeadingMarker: true })}
        </span>
      </div>
    );
  }

  /*
   * A planning line is the answer to "when", and the task list has been saying
   * it in words for a while (`describeDue`): 「截止 9月21日」, 「计划 明天」,
   * 「截止 昨天 · 逾期 1 天」. The reading surface says it the same way, from the
   * same function, so a task cannot be described two ways depending on where it
   * is looked at (`ADR-0058`).
   *
   * The countdown window is left out on purpose — zero days of warning — because
   * "还有 N 天" is a question about *today* that the agenda answers, and a note
   * read in a month should not be quoting a number it no longer means. What is
   * late is still said, because that is a fact about the date itself.
   */
  const planning = planningValueOf(line, toLocalDay(new Date()));
  if (planning !== null) {
    return (
      <div
        {...mark}
        {...interactions}
        style={BODY_LINE_PADDING_STYLE}
        className={`my-1 flex flex-wrap items-center gap-2 text-label ${
          isHighlighted ? '-mx-2 rounded-[3px] bg-brand-primary/10 px-2' : ''
        }`}
      >
        <span className={DUE_TONE_CLASSES[planning.tone]}>{planning.label}</span>
        {planning.note !== null && <span className="text-text-secondary">{planning.note}</span>}
        {planning.repeater !== null && (
          <span className="text-text-disabled">重复 {planning.repeater}</span>
        )}
      </div>
    );
  }

  return (
    <div
      {...mark}
      {...interactions}
      style={BODY_LINE_PADDING_STYLE}
      className={isHighlighted ? '-mx-2 rounded-[3px] bg-brand-primary/10 px-2' : undefined}
    >
      {inlineNodes(props)}
    </div>
  );
};

/**
 * A list item, drawn as an item: a bullet or a number, then its text.
 *
 * The marker is punctuation the reader does not need — this is the same trade
 * the exporter makes, and the same one `org-modern` makes inside Emacs. The
 * indentation is kept as it was written, so nesting still reads as nesting.
 */
const ListRow = (
  props: InlineProps & {
    readonly isHighlighted?: boolean;
    readonly previousLine?: string | undefined;
    readonly nextLine?: string | undefined;
  },
) => {
  const { line, lineIndex, onActivateLine, activatableLines, isHighlighted = false } = props;
  const item = listItemOf(line);

  if (item === null) {
    return <OrgLine {...props} />;
  }

  const interactions =
    onActivateLine !== undefined && activatableLines?.has(lineIndex) === true
      ? {
          role: 'button' as const,
          tabIndex: 0,
          'aria-label': '定位这一行的资料',
          onClick: (event: ReactMouseEvent<HTMLElement>) => {
            activateLine(event, lineIndex, onActivateLine);
          },
          onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onActivateLine(lineIndex);
            }
          },
        }
      : {};

  return (
    <div
      data-org-line={lineIndex}
      data-org-source-line={lineIndex}
      {...(isHighlighted ? ({ 'data-highlighted': 'true' } as const) : {})}
      {...interactions}
      style={BODY_LINE_PADDING_STYLE}
      className={`flex items-start gap-1.5 ${
        isHighlighted ? '-mx-2 rounded-[3px] bg-brand-primary/10 px-2' : ''
      }`}
    >
      {/* The written indentation, so a nested item sits under its parent. */}
      <span className="whitespace-pre">{item.indent}</span>
      <span aria-hidden="true" className="select-none text-text-disabled">
        {item.ordered ? item.marker : '•'}
      </span>
      {item.checkbox !== null && (
        <CheckboxControl
          state={item.checkbox}
          lineIndex={props.lineIndex}
          onToggle={props.onToggleCheckbox}
        />
      )}
      {/* The item's own text: the marker is what is being left out. */}
      <span className="min-w-0 flex-1">
        {inlineNodes({ ...props, line: line.slice(item.textStart) })}
      </span>
    </div>
  );
};

/**
 * Renders Org Mode text as a reader sees it (`ADR-0046`).
 *
 * The reading surface shows what a link means rather than how it is spelled:
 * `[[target][label]]` is drawn as its label, `*bold*` as bold text, a list as
 * bullets, a table as a table. Everything it hides is punctuation, and the file
 * itself is never touched — the editor still shows the raw markup, so WYTIWYG
 * holds where the user is typing.
 *
 * @param props - Component props.
 * @returns The rendered content.
 */
const OrgText = ({
  content,
  onTagClick,
  onToggleCheckbox,
  onOpenReference,
  onOpenBlock,
  renderAttachment,
  highlightLine,
  scale = 'content',
  face = 'ui',
  textClassName,
  renderValues = false,
  onActivateLine,
  activatableLines,
  compactSourceBlocks = false,
}: OrgTextProps) => {
  /*
   * How a video is drawn before anybody asks for it (`F-OE-006` AC9): the
   * workspace's choice, read here because a component that renders text should
   * not make each caller pass a display preference down through itself.
   */
  /*
   * Read through the context rather than the throwing `useWorkspace`: this
   * component draws text in tests and in surfaces with no workspace, and a
   * display preference has a default (`ADR-0216`).
   */
  const previewMode = useContext(WorkspaceContext)?.settings.previewMode ?? DEFAULT_PREVIEW_MODE;
  /*
   * Every name in the text, read once: a reference is resolved against the
   * document on screen, and doing that per line would be a pass over the text
   * per line.
   */
  const names = useMemo(() => namedBlockNames(content), [content]);
  /*
   * Which note a written name points at comes from the workspace above
   * (`ADR-0153`); without one in scope, a name is its own slug, which is what
   * this application writes when it links to a document it knows.
   */
  const notes = useNoteNames();

  /*
   * Grouping is the same pass the exporter's rules describe (`documentBlocks`),
   * so a "table" here and a "table" in an export cannot mean different things.
   */
  const blocks = useMemo(() => documentBlocks(content), [content]);
  const lines = useMemo(() => content.split('\n'), [content]);

  const shared = {
    onTagClick,
    onToggleCheckbox,
    onOpenReference,
    onOpenBlock,
    resolvesBlock: (name: string) => names.has(name.trim().toLowerCase()),
    resolveName: notes.slugOf,
    renderAttachment,
    onActivateLine,
    activatableLines,
  };

  const propsFor = (lineIndex: number, line: string): InlineProps => ({
    ...shared,
    line,
    lineIndex,
    renderValues,
  });

  return (
    <div
      className={`${
        face === 'document' ? 'font-content-serif' : 'font-content'
      } whitespace-pre-wrap break-words ${
        textClassName ?? 'text-text-primary dark:text-text-soft'
      } ${
        scale === 'small' ? 'text-small' : 'text-content'
      }`}
    >
      {blocks.map((block) => {
        if (block.kind === 'blank') {
          return <OrgLine key={`blank-${block.start}`} {...propsFor(block.start, '')} />;
        }

        if (block.kind === 'table') {
          // Rows, header and alignments come from core, which is also what the
          // editor's live preview reads: a table cannot change shape when it is
          // clicked (`ADR-0047`).
          const { rows, headCount, alignments } = tableContent(lines, block.start, block.end);
          return (
            <OrgTable
              key={`table-${block.start}`}
              rows={rows}
              headCount={headCount}
              alignments={alignments}
              sourceLineStart={block.start}
              renderCell={(cell, row) => inlineNodes(propsFor(block.start + row, cell))}
            />
          );
        }

        /*
         * A property drawer is metadata, and metadata is not three lines of
         * keywords: the `:PROPERTIES:`/`:END:` wrapping goes and the pairs stay,
         * drawn quietly, the way a reader expects to see what a document says
         * about itself (`ADR-0057`). A drawer that is not properties — a
         * `:LOGBOOK:` is a log of what happened — is left as it was written.
         *
         * The compact form is the editor's folded source range. It is used by
         * streamed entries, where the same text is swapped for an editor as it
         * approaches the viewport; keeping the two renderings at one height is
         * what prevents the stream from jumping during that swap.
         */
        if (compactSourceBlocks && block.kind === 'drawer') {
          const source = lines[block.start] ?? '';
          const sourceName = source.trim();
          return (
            <div
              key={`drawer-${block.start}`}
              data-org-line={block.start}
              data-org-source-line={block.start}
              /*
               * The editor's folded drawer line measures just under 1.48rem:
               * the inline disclosure adds a fraction beyond the chip's own
               * height. Keep that line box here so a renderer swap cannot shrink
               * the drawer.
               */
              className="min-h-[1.48rem] min-w-0"
              style={{
                paddingTop: '0.12rem',
                paddingBottom: '0.08em',
                fontSize: 'var(--text-caption)',
                lineHeight: 0,
              }}
            >
              <span
                data-org-compact-source
                className={SOURCE_CHIP_CLASS}
                title={sourceName}
              >
                <span className="min-w-0 overflow-hidden text-ellipsis whitespace-pre">
                  {sourceName}
                </span>
              </span>
            </div>
          );
        }

        if (block.kind === 'drawer' && block.name.toUpperCase() === 'PROPERTIES') {
          const properties = drawerProperties(lines, { startLine: block.start, endLine: block.end });
          if (properties.length > 0) {
            /*
             * One list, two hosts: the editor's property widget draws this same
             * component when the workspace asks for values as shapes
             * (`ADR-0257`), so the metadata cannot be one thing on screen and
             * another while writing.
             */
            return (
              <PropertyList
                key={`drawer-${block.start}`}
                rows={properties.map((property) => ({
                  key: property.key,
                  value: property.value,
                }))}
              />
            );
          }
        }

        if (block.kind === 'block') {
          const inner = Array.from({ length: Math.max(0, block.end - block.start - 1) }, (_, offset) => block.start + 1 + offset);
          /*
           * Which names are code is not this component's answer: the editor asks
           * the same function for its panel, so the two surfaces cannot disagree
           * about whether `#+BEGIN_EXAMPLE` is code (`blockPanelOf`).
           */
          const panel = blockPanelOf(block.name);

          if (panel === 'code') {
            return (
              <CodeBlock
                key={`block-${block.start}`}
                code={inner.map((index) => lines[index] ?? '').join('\n')}
                language={block.argument}
              />
            );
          }

          if (panel === 'quote') {
            /*
             * A quotation is copied as **its own lines** (`ADR-0214`): what is
             * being taken away is the words somebody quoted, not the block
             * markers around them and not the frame they are drawn in.
             */
            return (
              <div key={`block-${block.start}`} className="relative my-2">
                <CopyButton
                  text={inner.map((index) => lines[index] ?? '').join('\n')}
                  noun="这段引用"
                  className="absolute right-0 top-0 z-10"
                />
                <blockquote className={`my-2 ${ORG_BLOCK_CLASSES.quote}`}>
                  {inner.map((index) => (
                    <OrgLine key={index} {...propsFor(index, lines[index] ?? '')} />
                  ))}
                </blockquote>
              </div>
            );
          }
        }

        /*
         * A block that is nothing but a video address is the author saying
         * "play this", and it is drawn as a card that waits to be asked
         * (`F-OE-006` US2/US3, `ADR-0095`). A link inside a sentence stays a
         * link: it is part of what the sentence says.
         */
        const video = block.end === block.start ? loneVideoEmbedOf(lines[block.start] ?? '') : null;
        if (video !== null) {
          /*
           * 常驻 or card (`F-OE-006` AC9): the workspace setting decides whether
           * the player is already open. The component decides what that means —
           * one frame, one caption, nothing else fetched.
           */
          return (
            <VideoEmbed
              key={`embed-${block.start}`}
              embed={video}
              initiallyPlaying={previewMode === 'inline'}
            />
          );
        }

        // A drawer, an unknown block, or prose: the lines as they are written.
        return Array.from({ length: block.end - block.start + 1 }, (_, offset) => {
          const index = block.start + offset;
          const line = lines[index] ?? '';
          return (
            <ListRow
              key={`${index}:${line}`}
              {...propsFor(index, line)}
              isHighlighted={index === highlightLine}
              previousLine={lines[index - 1]}
              nextLine={lines[index + 1]}
            />
          );
        });
      })}
    </div>
  );
};

export default OrgText;
