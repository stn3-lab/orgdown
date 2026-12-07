# Bringing Notes In

> **Removed in Wave 1B.** OrgDown no longer imports other formats. The note
> importer, its dialogs and the `packages/orgdown-import` migrators were deleted,
> so this guide no longer describes a feature of the product.

A workspace is a folder of Org files. To bring existing notes in, convert them
to Org with a tool of your choice (for example `pandoc -f gfm -t org`) and place
the `.org` files under `notes/` — or open the folder itself as a workspace. The
free editor reads and writes Org only (`ADR-0349`).
