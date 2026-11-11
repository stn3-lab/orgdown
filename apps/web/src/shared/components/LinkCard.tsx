import { useContext, useMemo, useState } from 'react';
import { WorkspaceContext } from '@/app/providers/workspace-context';
import { clientEnv } from '@/shared/config/env';
import { createLinkCardBridge, type LinkTitleAnswer } from '@/shared/api/link-card-bridge';
import { readLinkCard, rememberLinkCard } from '@/shared/lib/link-cards/link-card-memory';
import { ORG_TOKEN_CLASSES } from './org-token-classes';

interface LinkCardProps {
  /** The address as the document wrote it. */
  readonly href: string;
  /** What the document shows for it — the description, or the address itself. */
  readonly label: string;
}

/** The host an address names, for the line under a title. */
const hostOf = (href: string): string => {
  try {
    return new URL(href).host;
  } catch {
    return '';
  }
};

/**
 * A link, plus the one thing the reader can ask about it (`F-OE-006` AC3,
 * `ADR-0217`).
 *
 * `https://…/some/long/path` tells a reader nothing, and what they want is what
 * the page calls itself. That title lives on somebody else's machine, which makes
 * this the one part of `F-OE-006` that has to go out — so it goes out **when the
 * reader asks**, and at no other time: opening a note must not tell every site in
 * it that it was opened (`ADR-0036`, and the measurement `ADR-0095`'s card was
 * built on). Until the affordance is pressed, this component fetches nothing.
 *
 * Three rules are its whole shape:
 *
 * * **the reader asks** — the link is drawn as it always was, and the button
 *   beside it is the request;
 * * **the file is not touched** — the title is drawn next to the link, never
 *   written into the document (`ADR-0002`: the author wrote an address);
 * * **what was read is remembered** beside the workspace, so the second look
 *   costs nothing, and the cache is read *before* the bridge is asked.
 *
 * A page with no title, a refusal, a timeout — each draws one sentence saying
 * what happened and leaves the link exactly as it was; the button stays, because
 * asking again is the reader's to do.
 *
 * @param props - The address and what the document shows for it.
 * @returns The link, and the card on request.
 */
const LinkCard = ({ href, label }: LinkCardProps) => {
  const workspace = useContext(WorkspaceContext);
  const bridge = useMemo(() => createLinkCardBridge(clientEnv.apiBaseUrl), []);
  /*
   * The address travels with the card it answered: a document being edited can
   * leave a different link in the same place, and an answer about the previous
   * address is not an answer about this one.
   */
  const [read, setRead] = useState<{ readonly href: string; readonly answer: LinkTitleAnswer } | null>(null);
  const [asking, setAsking] = useState(false);
  const answer = read !== null && read.href === href ? read.answer : null;

  const ask = async (): Promise<void> => {
    setAsking(true);
    try {
      const storage = workspace?.storage ?? null;

      // Remembered first, so a title already read costs no request at all.
      const remembered = storage === null ? null : await readLinkCard(storage, href);
      if (remembered !== null) {
        setRead({ href, answer: { title: remembered.title, host: hostOf(href), error: null } });
        return;
      }

      const fetched = await bridge.title(href);
      if (fetched.title !== null && storage !== null) {
        /*
         * Remembering is a convenience, not the answer: a carrier that cannot be
         * written must not turn a card the reader did get into a failure.
         */
        await rememberLinkCard(storage, href, fetched.title, new Date()).catch(() => undefined);
      }
      setRead({ href, answer: fetched });
    } finally {
      setAsking(false);
    }
  };

  return (
    <span className="inline-flex max-w-full flex-wrap items-baseline gap-x-1.5">
      <a
        href={href}
        target="_blank"
        rel="noreferrer noopener"
        onClick={(event) => event.stopPropagation()}
        className={`${ORG_TOKEN_CLASSES.link} min-w-0 [overflow-wrap:anywhere]`}
      >
        {label}
      </a>
      {answer !== null && answer.title !== null ? (
        <span className="text-label text-text-secondary">
          {answer.title}
          {answer.host === '' ? null : <span className="text-text-disabled"> · {answer.host}</span>}
        </span>
      ) : (
        <>
          {answer?.error == null ? null : (
            <span className="text-label text-text-disabled">{answer.error}</span>
          )}
          <button
            type="button"
            onClick={(event) => {
              // The block around this text opens the editor; asking is not opening.
              event.stopPropagation();
              void ask();
            }}
            disabled={asking}
            /*
             * The visible words stay short and the accessible name says which
             * link it is about: a note with five addresses would otherwise have
             * five buttons called the same thing.
             */
            aria-label={`取标题：${label}`}
            className="text-label text-text-disabled underline decoration-dotted underline-offset-2 transition-colors hover:text-text-secondary disabled:opacity-60"
          >
            {asking ? '取标题…' : '取标题'}
          </button>
        </>
      )}
    </span>
  );
};

export default LinkCard;
