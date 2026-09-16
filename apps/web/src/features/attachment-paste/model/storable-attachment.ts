/**
 * Decides whether a pasted file is worth storing.
 *
 * Pasting is the fastest way to get a screenshot into a note, and also the
 * easiest way to accidentally attach a gigabyte. The rule is therefore narrow,
 * and stated in one place: media and documents, up to a size a local-first
 * workspace can carry without turning a capture into a wait.
 *
 * A refusal is not an accident, it is an answer (`ADR-0145`), so the rule
 * reports **why** as well as whether. Every surface that takes files — the
 * capture box, a drop on the Inbox, a drop or a paste on a note — says the same
 * sentence about it, because a file that quietly did not arrive is the one
 * failure a user cannot tell from a gesture that did not register.
 */

/** Largest attachment we store, in bytes. */
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

/** Media types that are stored whatever their family prefix says. */
const EXTRA_TYPES = ['application/pdf'] as const;

/** What a pasted file looks like to this rule. */
export interface PastedFile {
  readonly name?: string;
  readonly type?: string;
  readonly size?: number;
}

/** Why a file was not stored. */
export type AttachmentRefusalKind = 'empty' | 'too-large' | 'unsupported';

/** One file this rule would not take, and the reason. */
export interface AttachmentRefusal {
  readonly name: string;
  readonly kind: AttachmentRefusalKind;
  /** What the file said its size was, in bytes. */
  readonly size: number;
}

/**
 * Why this file would not be stored, or `null` when it would be.
 *
 * `isStorableAttachment` is this function with the reason thrown away, so the
 * rule and its explanation cannot drift.
 *
 * @param file - File, as the clipboard or a drop reported it.
 * @returns The reason, or `null`.
 */
export const refusalFor = (file: PastedFile): AttachmentRefusal | null => {
  const name = file.name !== undefined && file.name.trim() !== '' ? file.name.trim() : '这个文件';
  const type = (file.type ?? '').toLowerCase();
  const size = file.size ?? 0;

  if (size <= 0) {
    return { name, kind: 'empty', size };
  }
  if (size > MAX_ATTACHMENT_BYTES) {
    return { name, kind: 'too-large', size };
  }
  const storable =
    type.startsWith('image/') ||
    type.startsWith('audio/') ||
    type.startsWith('video/') ||
    (EXTRA_TYPES as readonly string[]).includes(type);

  return storable ? null : { name, kind: 'unsupported', size };
};

/**
 * Reports whether a pasted file should become an attachment.
 * @param file - Pasted file, as the clipboard reports it.
 * @returns `true` when it is media or a document within the size limit.
 */
export const isStorableAttachment = (file: PastedFile): boolean => refusalFor(file) === null;

/** A size a person can judge: `1.2 MB`, `640 KB`, `900 B`. */
export const formatBytes = (bytes: number): string => {
  if (bytes < 1024) {
    return `${String(Math.round(bytes))} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
};

/** How many names a sentence lists before it stops naming them. */
const NAMES_SHOWN = 3;

/**
 * One sentence about what was not stored, for every surface that takes files.
 *
 * The sentence names the file when there is one — "这些文件暂时不能收" leaves the
 * user looking at three files and guessing — and counts the reasons when there
 * are several, because a list of thirty names is not an explanation.
 *
 * @param refused - What the rule turned away.
 * @returns The sentence, or `null` when nothing was refused.
 */
export const refusalSentence = (refused: readonly AttachmentRefusal[]): string | null => {
  if (refused.length === 0) {
    return null;
  }

  const why = (refusal: AttachmentRefusal): string => {
    if (refusal.kind === 'too-large') {
      return `太大了（${formatBytes(refusal.size)}，上限 ${formatBytes(MAX_ATTACHMENT_BYTES)}）`;
    }
    if (refusal.kind === 'empty') {
      return '它是空的';
    }
    return '这种类型不收（只收图片、音频、视频与 PDF）';
  };

  if (refused.length === 1) {
    const [only] = refused;
    return only === undefined ? null : `没有收下「${only.name}」：${why(only)}。`;
  }

  const counts = (['too-large', 'empty', 'unsupported'] as const)
    .map((kind) => {
      const total = refused.filter((refusal) => refusal.kind === kind).length;
      if (total === 0) {
        return '';
      }
      const label = kind === 'too-large' ? '太大' : kind === 'empty' ? '是空的' : '类型不收';
      return `${String(total)} 个${label}`;
    })
    .filter((part) => part !== '');

  const names = refused
    .slice(0, NAMES_SHOWN)
    .map((refusal) => refusal.name)
    .join('、');
  const more = refused.length > NAMES_SHOWN ? ' 等' : '';

  return `没有收下 ${String(refused.length)} 个文件：${counts.join('、')}（${names}${more}）。`;
};
