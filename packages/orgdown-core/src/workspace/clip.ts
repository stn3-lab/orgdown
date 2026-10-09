/**
 * The file a bookmarklet's token lives in (`ADR-0249`).
 *
 * Named once because **two halves read this one fact**: the application writes
 * the token through the storage port when somebody asks for a bookmarklet, and
 * the bridge reads the same file off disk to decide whether a request from a
 * page may come in. Each half used to spell the path out for itself
 * (`ADR-0256`) — two literals in two packages that had to agree about a file
 * either of them could rename without touching the other.
 */
export const CLIP_TOKEN_FILE = '.orgdown/clip-token';
