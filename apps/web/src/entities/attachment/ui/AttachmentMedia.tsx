import { useEffect, useState } from 'react';
import { mediaKindOf } from '@orgdown/orgdown-core';
import { useAttachmentRepository } from '@/app/providers/use-workspace-repositories';
import { buildCaptionsVtt } from '@/features/voice-capture/model/transcript-in';

interface AttachmentMediaProps {
  /** Workspace-relative or document-relative path from the `file:` link. */
  readonly path: string;
  /**
   * Workspace-relative path of the document that wrote the link.
   *
   * Org resolves `file:image.png` beside that document. Omit it for links that
   * are already rooted at the workspace.
   */
  readonly relativeTo?: string | undefined;
  /**
   * What the link called it — the name the user dropped or pasted, when the
   * link carries one. The stored name is a UUID, which is nobody's word for it.
   */
  readonly label?: string | null | undefined;
  /**
   * Offers to transcribe this recording (`F-CI-005`).
   *
   * Passed in rather than owned: writing the text back is an edit to the entry,
   * and the entry is the block's business, not the player's.
   */
  readonly onTranscribe?: ((path: string) => void) | undefined;
  /** Whether a transcription is in flight, so the action can say so. */
  readonly isTranscribing?: boolean | undefined;
  /**
   * What is being said, when the entry holds a transcript of this recording.
   *
   * Offered as a caption track rather than drawn beside the player: a caption is
   * what a deaf user turns on, and the entry's transcript is already the same
   * words.
   */
  readonly captions?: string | null | undefined;
  /**
   * How it fills its place.
   *
   * `inline` is the reading surface: the media sits in the text at its own
   * size. `cover` is a card's face — it fills the area it is given, and a file
   * that is missing or still loading draws nothing at all, because the card
   * already has something underneath it (`F-OE-005`).
   */
  readonly variant?: 'inline' | 'cover' | undefined;
}

/**
 * Shows an attachment (`F-CI-002`, `F-CI-005`).
 *
 * The file is loaded as a blob and handed to the element through an object URL,
 * because that is the only way a workspace file becomes something a browser will
 * display — there is no server in the middle to serve it.
 *
 * @param props - Component props.
 * @returns The media, a line saying it is gone, or nothing while it loads.
 */
const AttachmentMedia = ({
  path,
  relativeTo,
  label = null,
  captions = null,
  variant = 'inline',
  onTranscribe,
  isTranscribing = false,
}: AttachmentMediaProps) => {
  const repository = useAttachmentRepository();
  const [url, setUrl] = useState<string | null>(null);
  const [kind, setKind] = useState<'image' | 'audio' | 'video' | 'pdf' | null>(null);
  const [captionsUrl, setCaptionsUrl] = useState<string | null>(null);
  const [isMissing, setIsMissing] = useState(false);
  const name = label ?? path.slice(path.lastIndexOf('/') + 1);
  /** The file's own name, which a labelled link hides behind the user's words. */
  const file = path.slice(path.lastIndexOf('/') + 1);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    setUrl(null);
    setKind(null);
    setIsMissing(false);

    void (async () => {
      const blob = await repository.read(path, { relativeTo });
      if (cancelled) {
        return;
      }
      if (blob === null) {
        setIsMissing(true);
        return;
      }
      objectUrl = URL.createObjectURL(blob);
      // The stored media type beats the extension: a browser recording is
      // `audio/webm`, and WebM is a video container too.
      setKind(mediaKindOf(path, blob.type));
      setUrl(objectUrl);
    })();

    return () => {
      cancelled = true;
      // An object URL pins its blob in memory until it is released, and a
      // journal can hold a lot of screenshots.
      if (objectUrl !== null) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [path, relativeTo, repository]);

  /*
   * A caption track has to be a URL, so the entry's text becomes a tiny in-memory
   * VTT document. Nothing is written to the workspace: the transcript in the
   * entry is the one copy, and the track is a view of it.
   */
  useEffect(() => {
    if (captions === null || captions.trim() === '') {
      setCaptionsUrl(null);
      return undefined;
    }

    const objectUrl = URL.createObjectURL(
      new Blob([buildCaptionsVtt(captions)], { type: 'text/vtt' }),
    );
    setCaptionsUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [captions]);

  const captionsTrack =
    captionsUrl === null ? null : (
      <track kind="captions" src={captionsUrl} default label="转写" />
    );

  if (isMissing && variant === 'cover') {
    return null;
  }

  if (isMissing) {
    return (
      <p className="mt-2 text-label text-text-disabled">
        附件不在了：{name}
      </p>
    );
  }

  if (url === null || kind === null) {
    return null;
  }

  if (variant === 'cover') {
    return kind === 'image' ? (
      <img src={url} alt={name} className="h-full w-full object-cover" />
    ) : null;
  }

  if (kind === 'image') {
    return (
      <img
        src={url}
        alt={name}
        className="mt-2 max-h-80 w-auto max-w-full rounded-card border border-border-default object-contain"
      />
    );
  }

  if (kind === 'pdf') {
    /*
     * A paper is read where it is quoted (`F-OE-006` US1). The viewer is the
     * browser's own, over the blob URL: scrolling, zoom, text selection and
     * printing all come with it, and nothing is fetched from anywhere — the file
     * is in the workspace, which is what makes this the one embed with no
     * network question attached.
     *
     * The height is bounded so a forty-page paper cannot push the rest of the
     * note off the screen; the viewer scrolls inside it.
     */
    return (
      <figure className="mt-2">
        <iframe
          src={url}
          title={name}
          className="h-[70vh] max-h-[46rem] w-full rounded-card border border-border-default bg-bg-subtle"
        />
        {/*
          The file's own name stays visible: a viewer shows pages, and which
          paper they belong to is the one thing it cannot say.
        */}
        <figcaption className="mt-1 text-label text-text-disabled">
          {name === file ? file : `${name} · ${file}`}
        </figcaption>
      </figure>
    );
  }

  if (kind === 'audio') {
    /*
     * A voice note has no captions to point at: what it says is the transcript,
     * and that is the half of `F-CI-005` still ahead (ADR-0012 §6). The moment
     * a transcript exists it belongs here as a `<track>`, which is why this is
     * a named exception rather than a rule switched off.
     */
    return (
      <div className="mt-2">
        {/*
          The caption track below is conditional: a recording the user has not
          transcribed has nothing to caption yet, and an empty `<track>` would
          claim otherwise (`F-CI-005`).
        */}
        {/* eslint-disable-next-line jsx-a11y/media-has-caption -- captions appear once a transcript exists */}
        <audio src={url} controls aria-label={name} className="w-full">
          {captionsTrack}
        </audio>
        {onTranscribe !== undefined && (
          <button
            type="button"
            disabled={isTranscribing}
            onClick={(event) => {
              // The card around this is clickable, and a button must not drop it
              // into edit mode.
              event.stopPropagation();
              onTranscribe(path);
            }}
            className="mt-1 rounded-[3px] px-1.5 py-0.5 text-label text-brand-primary hover:bg-bg-ui-hover disabled:opacity-50"
          >
            {isTranscribing ? '正在转写…' : '转文字'}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="mt-2">
      {/* eslint-disable-next-line jsx-a11y/media-has-caption -- captions appear once a transcript exists */}
      <video
        src={url}
        controls
        aria-label={name}
        className="max-h-80 w-auto max-w-full rounded-card"
      >
        {captionsTrack}
      </video>
      {onTranscribe !== undefined && (
        <button
          type="button"
          disabled={isTranscribing}
          onClick={(event) => {
            event.stopPropagation();
            onTranscribe(path);
          }}
          className="mt-1 rounded-[3px] px-1.5 py-0.5 text-label text-brand-primary hover:bg-bg-ui-hover disabled:opacity-50"
        >
          {isTranscribing ? '正在转写…' : '转文字'}
        </button>
      )}
    </div>
  );
};

export default AttachmentMedia;
