import { useEffect, useMemo, useState } from 'react';
import {
  resolveInclude,
  type IncludedPart,
  type IncludeDirective,
} from '@orgdown/orgdown-core';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useWorkspaceRevision } from '@/app/providers/use-workspace-repositories';
import { parseNotePath } from '@orgdown/orgdown-core';
import { Link } from 'react-router-dom';
import OrgText from './OrgText';

interface IncludedTextProps {
  /** What the `#+INCLUDE:` line asked for. */
  readonly directive: IncludeDirective;
  /** The line as the user wrote it, kept when nothing can be expanded. */
  readonly written: string;
  /**
   * The level the passage comes in at when the directive names none
   * (`ADR-0190`): the child level of the headline it was written under, from
   * {@link splitDocument}.
   */
  readonly inducedLevel: number;
}

/**
 * Another file's text, where a `#+INCLUDE:` line asked for it (`F-OE-006` US5).
 *
 * The directive stays on screen — it is the user's text, and where the passage
 * came from is the first thing a reader wants to know — and this draws what it
 * names, below it, in a frame of its own.
 *
 * Three rules, and the frame is how they are kept:
 *
 * * **it is not this document's text** — a checkbox inside it belongs to the
 *   other file, so nothing here is interactive; to change it, open the file;
 * * **it is always current** — the file is read again whenever the workspace
 *   changes (`useWorkspaceRevision`), which is what the user story asks for
 *   ("kept in step with its source") and the reason nothing is copied into this
 *   document (`ADR-0002`: the text is the truth, read twice);
 * * **a failure is said, in place** — the four refusals core knows (outside the
 *   workspace, a loop, too deep, not there) are sentences here, not a gap.
 *
 * @param props - The directive, and the line it came from.
 * @returns The framed passage.
 */
const IncludedText = ({ directive, written, inducedLevel }: IncludedTextProps) => {
  const { storage } = useWorkspace();
  const revision = useWorkspaceRevision();
  const [part, setPart] = useState<IncludedPart | null>(null);

  /*
   * The read is asynchronous, and it is re-run when the workspace changes: a
   * source file edited in another window (or another program) is what this
   * feature exists to follow.
   */
  const read = useMemo(
    () => async (path: string): Promise<string | null> => storage.readText(path).catch(() => null),
    [storage],
  );

  useEffect(() => {
    let cancelled = false;
    void resolveInclude(directive, written, read, { inducedLevel }).then((resolved) => {
      if (!cancelled) {
        setPart(resolved);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [directive, written, inducedLevel, read, revision]);

  if (part === null) {
    return null;
  }

  const note = parseNotePath(directive.file);

  return (
    <div className="my-1 rounded-card border border-border-subtle bg-bg-ui/60 px-3 py-2">
      <p className="flex items-center gap-1.5 text-label text-text-disabled">
        <span>来自</span>
        {note === null ? (
          <code className="text-text-secondary">{directive.file}</code>
        ) : (
          <Link
            to={`/notes/${encodeURIComponent(note)}`}
            className="text-text-secondary underline decoration-dotted hover:text-text-primary"
          >
            {directive.file}
          </Link>
        )}
        {directive.pointer === null ? null : <span>· {directive.pointer}</span>}
      </p>
      {part.failure === null ? (
        <div className="mt-1">
          {/* Read-only by construction: `OrgText` draws, and draws nothing to press. */}
          <OrgText content={part.text} />
        </div>
      ) : (
        <p className="mt-1 text-small text-functional-error">
          {part.failure}
          {/* The line itself stays as it was written, so the document can be fixed. */}
        </p>
      )}
    </div>
  );
};

export default IncludedText;
