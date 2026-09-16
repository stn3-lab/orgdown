import CopyButton from './CopyButton';

interface CodeBlockProps {
  /** The block's contents, exactly as written, without the markers. */
  readonly code: string;
  /** Everything after `#+BEGIN_SRC`, as written. */
  readonly language?: string | undefined;
}
import OrgCode from './OrgCode';
import { ORG_BLOCK_CLASSES } from './org-block-classes';

/**
 * A code block with the one thing a reader does with one (`F-OE-006` AC4).
 *
 * A snippet on a page is there to be run somewhere else, and the way to get it
 * there used to be selecting it by hand — which is exactly the moment a drag
 * misses the first character or takes the line numbers with it. The button
 * copies the block's own text, character for character: what is copied is the
 * file, not the drawing, so colouring cannot leak into it.
 *
 * The button is always in the corner rather than appearing on hover: a control
 * that exists only for a mouse is a control half the readers never find, and the
 * block's own height does not change because of it.
 *
 * @param props - The code and what the block named.
 * @returns The rendered block.
 */
const CodeBlock = ({ code, language = '' }: CodeBlockProps) => (
  <div className="relative my-2">
    <pre className={`overflow-x-auto p-3 ${ORG_BLOCK_CLASSES.code}`}>
      {/*
       * Drawn as the language its opening marker named, by the same module the
       * editor colours it with (`ADR-0052`): a snippet cannot be code in one
       * surface and a grey slab in the other.
       */}
      <OrgCode code={code} language={language} />
    </pre>
    <CopyButton text={code} noun="这段代码" className="absolute right-2 top-2" />
  </div>
);

export default CodeBlock;
