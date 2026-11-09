import { analyzeHeading, headingAnchorsFromIdentities, parseNoteFile, parseDrawerProperty } from '@orgdown/orgdown-core';
import type { EditorState } from '@codemirror/state';
import type { Note } from '@orgdown/orgdown-core';
import { structureOf, type OrgMetadataFacts } from './org-structure';

/** One heading, as a navigation surface needs it. */
export interface OrgSnapshotHeading {
  /** Anchor a reference would use for this section. */
  readonly anchor: string;
  /** Heading title without Org's task, priority or tag syntax. */
  readonly title: string;
  /** Heading depth. */
  readonly level: number;
  /** Zero-based source line. */
  readonly line: number;
}

/**
 * One settled reading of the editor.
 *
 * The editor owns text, structure, the outline and, when the caller identified
 * a note path, the note projection. React receives this value instead of
 * parsing the same source again for each consumer.
 */
export interface OrgEditorSnapshot {
  /** Complete current source. */
  readonly source: string;
  /** Structural revision; changes on every document transaction. */
  readonly revision: number;
  /** Number of source lines. */
  readonly lineCount: number;
  /** Metadata facts from the editor's one structural reading. */
  readonly metadata: OrgMetadataFacts;
  /** Addressable headings in document order. */
  readonly outline: readonly OrgSnapshotHeading[];
  /**
   * Note projection for the configured path.
   *
   * Generic editors leave this out. A note editor pays for the projection once
   * per settled snapshot so the page does not parse the same file again.
   */
  readonly note: Note | null;
}

/**
 * Reads a heading's authored `CUSTOM_ID`, if it has one.
 *
 * The structural field deliberately does not retain every property value: a
 * prose edit must not rebuild it. Snapshot construction reads the few lines of
 * a heading's own property drawer from the current state instead.
 *
 * @param state - Current editor state.
 * @param headingLine - Zero-based heading line.
 * @param bodyEnd - Exclusive end of the heading's own body.
 * @returns The custom id, or `null`.
 */
const customIdOf = (state: EditorState, headingLine: number, bodyEnd: number): string | null => {
  for (let line = headingLine + 1; line < bodyEnd && line < state.doc.lines; line += 1) {
    const text = state.doc.line(line + 1).text;
    if (!/^\s*:PROPERTIES:\s*$/iu.test(text)) {
      continue;
    }
    for (let propertyLine = line + 1; propertyLine < bodyEnd; propertyLine += 1) {
      const property = parseDrawerProperty(state.doc.line(propertyLine + 1).text);
      if (property === null) {
        continue;
      }
      if (property.key.toUpperCase() === 'CUSTOM_ID') {
        return property.value.trim() || null;
      }
    }
    return null;
  }
  return null;
};

/**
 * Builds the snapshot the editor hands to React.
 *
 * @param state - Current editor state.
 * @param notePath - Workspace path when this editor is a note.
 * @returns One complete settled snapshot.
 */
export const snapshotOf = (state: EditorState, notePath?: string): OrgEditorSnapshot => {
  const structure = structureOf(state);
  const identities = structure.headings.map((heading) => {
    const text = state.doc.line(heading.line + 1).text;
    return {
      title: analyzeHeading(text).title,
      level: heading.level,
      line: heading.line,
      customId: customIdOf(state, heading.line, heading.bodyEnd),
    };
  });
  const source = state.doc.toString();

  return {
    source,
    revision: structure.revision,
    lineCount: state.doc.lines,
    metadata: structure.metadata,
    outline: headingAnchorsFromIdentities(identities)
      .filter((heading) => heading.title !== '')
      .map(({ anchor, title, level, line }) => ({ anchor, title, level, line })),
    note: notePath === undefined ? null : parseNoteFile(notePath, source),
  };
};
