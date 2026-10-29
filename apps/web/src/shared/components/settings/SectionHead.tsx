/**
 * The name of a settings group (`ADR-0279`).
 *
 * A chapter is named in the reading face at `text-section`, not at the page
 * title's size: a chapter that shouts as loudly as the page stops being a
 * chapter. The note under it says what the group decides — and, where it
 * matters, what it does not touch.
 */
const SectionHead = ({ title, note }: { readonly title: string; readonly note: string }) => (
  <div className="mb-1">
    <h2 className="font-content-serif text-section font-medium tracking-[-0.01em] text-text-primary">
      {title}
    </h2>
    <p className="mt-1.5 text-label text-text-secondary">{note}</p>
  </div>
);

export default SectionHead;
