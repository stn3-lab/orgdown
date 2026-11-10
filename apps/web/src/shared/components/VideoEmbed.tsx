import { useState } from 'react';
import { Play } from 'lucide-react';
import type { VideoEmbed as VideoEmbedInfo } from '@orgdown/orgdown-core';
import { ORG_TOKEN_CLASSES } from './org-token-classes';

interface VideoEmbedProps {
  /** The video the address names. */
  readonly embed: VideoEmbedInfo;
  /**
   * Whether the player is already open (`F-OE-006` AC9).
   *
   * `false` — the default, and what this build shipped (`ADR-0095`) — draws the
   * summary card and fetches nothing until it is pressed. `true` is the reader's
   * "常驻" choice: the frame is there on screen, and the provider is contacted
   * as soon as the document is read.
   */
  readonly initiallyPlaying?: boolean | undefined;
}

/** What each provider is called, in the reader's words. */
const PROVIDER_NAMES: Readonly<Record<VideoEmbedInfo['provider'], string>> = {
  youtube: 'YouTube',
  vimeo: 'Vimeo',
};

/**
 * A video address, drawn as something a reader can play (`F-OE-006` US2/US3).
 *
 * The card is the **summary** shape and the only one this build draws: a name for
 * the provider, the address itself, and a play control. Pressing it is what
 * loads the player — until then the page has not asked the provider for
 * anything, which is the whole reason the card exists rather than a frame that
 * loaded itself (`ADR-0095`). A thumbnail or a title would be a request too, so
 * the card says what it knows and no more: this is a YouTube video, here is its
 * address.
 *
 * What it plays into is the provider's own player, loaded from the address
 * `videoEmbedOf` chose — the no-cookie host — with the permissions a player
 * needs and no others.
 *
 * With the workspace set to draw previews in place, the player is what is drawn
 * from the first render — the same frame, the same permissions, and the same
 * caption saying where it came from.
 *
 * @param props - Component props.
 * @returns The card, or the player once it has been asked for.
 */
const VideoEmbed = ({ embed, initiallyPlaying = false }: VideoEmbedProps) => {
  /** What the reader asked for, which a display setting cannot take back. */
  const [asked, setAsked] = useState(false);
  /*
   * The setting and the press are two ways to open the player, and the setting
   * is **live**: the mode can change while the note is on screen (`ADR-0044`'s
   * rule for the editor's own mode), so it is read on every render rather than
   * captured when the component mounted.
   */
  const isPlaying = asked || initiallyPlaying;
  const provider = PROVIDER_NAMES[embed.provider];

  if (isPlaying) {
    return (
      <figure className="my-2">
        {/*
          `sandbox` keeps the player from being a page of its own inside the
          note: scripts and same-origin are what a player runs on, presentation
          lets it go fullscreen, and nothing else is granted (`allow` names the
          device features on top of that, no more than a player uses).
        */}
        <iframe
          src={embed.frameUrl}
          title={`${provider}：${embed.url}`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          referrerPolicy="no-referrer"
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
          className="aspect-video w-full rounded-card border border-border-default bg-bg-subtle"
        />
        <figcaption className="mt-1 truncate text-label text-text-disabled">
          <a
            href={embed.url}
            target="_blank"
            rel="noreferrer noopener"
            onClick={(event) => event.stopPropagation()}
            className={ORG_TOKEN_CLASSES.link}
          >
            {embed.url}
          </a>
        </figcaption>
      </figure>
    );
  }

  return (
    <figure className="my-2">
      <button
        type="button"
        /*
         * The press is the card's own business: an entry draws its whole face as
         * a button too, and without this the reader would open the entry instead
         * of the video (`OrgText`'s links stop it for the same reason).
         */
        onClick={(event) => {
          event.stopPropagation();
          setAsked(true);
        }}
        className="flex w-full items-center gap-3 rounded-card border border-border-subtle bg-bg-subtle px-3 py-3 text-left transition-colors hover:bg-bg-ui-hover"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-primary/15 text-brand-primary">
          <Play aria-hidden="true" size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-small font-medium text-text-primary">
            {provider} 视频
          </span>
          <span className="mt-0.5 block truncate text-label text-text-disabled">{embed.url}</span>
        </span>
        <span className="shrink-0 text-label font-medium text-brand-primary">播放</span>
      </button>
      {/*
        Said before it happens rather than discovered afterwards: the note is a
        file that opens without touching the network, and this is the one place
        it might.
      */}
      <figcaption className="mt-1 text-label text-text-disabled">播放前不会连网</figcaption>
    </figure>
  );
};

export default VideoEmbed;
