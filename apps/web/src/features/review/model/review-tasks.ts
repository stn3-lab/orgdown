/**
 * The lines of a review that could become work (`F-LR-003` US3.3).
 *
 * A review ends with three sections, and only two of them are about what is
 * still to do: 「做了什么」 is what happened, and turning it into tasks would be
 * inventing work. 「还没做完」 and 「值得接上的线头」 are the two that somebody
 * actually intends to act on, which is why the PRD asks for a way to move them
 * into the task list instead of leaving them in a paragraph.
 *
 * The file is the source of truth (`ADR-0002`), so "syncing to the task system"
 * is not a sync at all: a line written as `- [ ] …` in today's record *is* a
 * task, and the task list derives it from there like every other one.
 */

/** Headings whose lines are work rather than history. */
const ACTION_SECTIONS = ['还没做完', '值得接上的线头'];

/**
 * A heading line, with or without markdown decoration.
 *
 * The agent is asked for plain `「还没做完」` and usually answers that way, but a
 * heading is a heading: `**还没做完**`, `## 还没做完` and `还没做完：` all mean
 * the same thing to a reader, and a parser that only knew one spelling would
 * silently offer nothing.
 */
const isSectionHeading = (line: string, name: string): boolean => {
  const stripped = line
    .replace(/^\s*#{1,6}\s*/u, '')
    .replace(/^\s*\*\*/u, '')
    .replace(/\*\*\s*$/u, '')
    .replace(/[：:]\s*$/u, '')
    .trim();
  return stripped === name;
};

/** A bullet line, and the text after its marker. */
const bulletText = (line: string): string | null => {
  const match = /^\s*[-*+]\s+(.*)$/u.exec(line);
  return match === null ? null : (match[1] as string).trim();
};

/**
 * Takes the citation markers out of a line.
 *
 * `[1]（9月14日）` points at the review's own source list, and a task written into
 * today's record has no such list: a number that leads nowhere would be a
 * promise the new entry cannot keep. What the line says is kept exactly.
 *
 * @param text - One bullet's text.
 * @returns The text without its citations.
 */
const withoutCitations = (text: string): string =>
  text
    .replace(/\[\d+\]/gu, '')
    .replace(/（\d+月\d+日）/gu, '')
    .replace(/[ \t]{2,}/gu, ' ')
    .trim();

/**
 * The lines of a review that could become tasks.
 *
 * @param answer - What the agent wrote.
 * @returns Candidate lines, in the order they were written, without duplicates.
 */
export const taskCandidates = (answer: string): readonly string[] => {
  const lines = answer.split('\n');
  const found: string[] = [];
  let inActionSection = false;

  for (const line of lines) {
    const heading = ACTION_SECTIONS.some((name) => isSectionHeading(line, name));
    if (heading) {
      inActionSection = true;
      continue;
    }

    const text = bulletText(line);
    if (text === null) {
      /*
       * A line at the margin that is not a bullet ends the section: the three
       * headings are fixed, so whatever starts at the margin next is a different
       * one — or the end of the answer. An indented line continues the bullet
       * above it, which is how a wrapped sentence comes back from the agent.
       */
      if (line.trim() !== '' && !/^\s/u.test(line)) {
        inActionSection = false;
      }
      continue;
    }

    if (!inActionSection) {
      continue;
    }

    const cleaned = withoutCitations(text);
    // `（无）` is the prompt's way of saying a section is empty, not a task.
    if (cleaned === '' || cleaned === '（无）' || cleaned === '(无)') {
      continue;
    }
    if (!found.includes(cleaned)) {
      found.push(cleaned);
    }
  }

  return found;
};
