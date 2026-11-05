/**
 * The accessible name of a settings group (`ADR-0279`, `ADR-0298`).
 *
 * The settings margin already names the open section and marks it current.
 * Painting the same name directly below that control creates a second visual
 * origin without adding information. The heading remains in the accessibility
 * tree so the section still has a name.
 */
const SectionHead = ({ title }: { readonly title: string }) => (
  <h2 className="sr-only">{title}</h2>
);

export default SectionHead;
