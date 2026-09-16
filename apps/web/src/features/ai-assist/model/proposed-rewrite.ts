/**
 * Reads a rewrite out of an agent's answer (`F-IA-007` AC-US1-07).
 *
 * The conversation prompt asks for the rewritten text inside a fenced block and
 * for everything else outside it. This is that contract, inverted: the block is
 * a candidate the user may apply, and the prose around it is left where it
 * belongs — in the conversation.
 *
 * An answer with no block simply has nothing to apply, which is the right
 * outcome for a question like "这个论证链条完整吗？".
 */

/** Opening fence: three or more backticks or tildes, optionally with a language. */
const FENCE_OPEN = /^\s*(`{3,}|~{3,})\s*[^\s`~]*\s*$/;

/** Closing fence: the same kind of marker, alone on its line. */
const FENCE_CLOSE = /^\s*(`{3,}|~{3,})\s*$/;

/**
 * Extracts the first fenced block of an answer.
 *
 * @param answer - The agent's answer.
 * @returns The block's text, or `null` when there is nothing to apply.
 */
export const extractProposedRewrite = (answer: string): string | null => {
  const lines = answer.split('\n');

  for (let index = 0; index < lines.length; index += 1) {
    const opening = FENCE_OPEN.exec(lines[index]);
    if (opening === null) {
      continue;
    }

    const marker = opening[1];
    const content: string[] = [];
    let isClosed = false;
    for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
      const closing = FENCE_CLOSE.exec(lines[cursor]);
      /*
       * Only the same marker ends the block: a ``` opening is not closed by a
       * ~~~ line, and an unterminated block is left alone rather than swallowing
       * the rest of the answer.
       */
      if (closing !== null && closing[1][0] === marker[0]) {
        isClosed = true;
        break;
      }
      content.push(lines[cursor]);
    }

    if (!isClosed) {
      return null;
    }

    const text = content.join('\n').trim();
    return text === '' ? null : text;
  }

  return null;
};

/**
 * The agent's own words, with the proposed document taken out.
 *
 * A review shows the document as a comparison, so leaving the block in the
 * surrounding text as well would print the whole thing twice.
 *
 * @param answer - The agent's answer.
 * @returns What is left once fenced blocks are removed.
 */
export const proseOfAnswer = (answer: string): string => {
  const kept: string[] = [];
  let inFence = false;

  for (const line of answer.split('\n')) {
    if (FENCE_OPEN.test(line) || FENCE_CLOSE.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (!inFence) {
      kept.push(line);
    }
  }

  return kept.join('\n').trim();
};
