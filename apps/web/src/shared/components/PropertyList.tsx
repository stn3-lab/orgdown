/** One `:KEY: value` pair, as a drawer holds them. */
export interface PropertyRow {
  readonly key: string;
  readonly value: string;
}

/**
 * A property drawer, drawn as metadata (`ADR-0057`).
 *
 * A drawer is what a document says about itself, and three lines of `:KEY:` are
 * not what a reader wants to see: the wrapping goes and the pairs stay. Two
 * hosts draw one — the reading surface, and live preview's property widget
 * (`ADR-0257`) — and they draw *this*, so a note cannot look like one document
 * while being read and another while being written around.
 *
 * @param props - Component props.
 * @returns The rendered rows, or nothing when the drawer is empty.
 */
const PropertyList = ({ rows }: { readonly rows: readonly PropertyRow[] }) => {
  if (rows.length === 0) {
    return null;
  }

  return (
    <dl className="my-2 flex flex-col gap-0.5 text-label text-text-secondary">
      {rows.map((row, index) => (
        <div key={`${row.key}-${index}`} className="flex gap-2">
          <dt className="w-28 shrink-0 text-text-disabled">{row.key}</dt>
          <dd className="min-w-0 break-words">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
};

export default PropertyList;
