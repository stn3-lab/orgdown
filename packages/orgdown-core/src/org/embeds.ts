/**
 * Video links the application knows how to play (`F-OE-006` US2/US3).
 *
 * A note is a text file, so a video lives in it as an address. What the
 * application can add is the *reading* of that address: recognising the few
 * hosts whose player may be embedded, naming the video the address points at,
 * and knowing which URL a frame may be loaded from — which is **not** always the
 * URL the user wrote.
 *
 * Two rules are the whole point of this module, and both are about what the
 * network may see (`ADR-0095`):
 *
 * * **A player is never loaded on its own.** What is recognised here is what a
 *   surface *could* play; loading it is a press the reader makes. A note that
 *   opens without touching the network is the promise `ADR-0002` makes about the
 *   file, and it should be the promise about the window too.
 * * **The frame is loaded from the provider's no-cookie host.** YouTube serves a
 *   player from `youtube-nocookie.com` that does not set its tracking cookies
 *   until playback; writing the ordinary `youtube.com/embed/…` would mean the
 *   first thing a note does is hand this machine's identity to an advertising
 *   network, whether or not anybody pressed play.
 *
 * Nothing here fetches anything: this is URL arithmetic, and the answer is what a
 * host draws.
 */

/** A video this application knows how to play in a frame. */
export interface VideoEmbed {
  /** Which service the address points at. */
  readonly provider: 'youtube' | 'vimeo';
  /** The service's own identifier for the video. */
  readonly id: string;
  /** The address as the note writes it, which is also where a reader can watch it. */
  readonly url: string;
  /**
   * Where a player may be loaded from, when the reader asks for it.
   *
   * Not the same as {@link url}: the provider's no-cookie host is used, so that
   * nothing but the request for the video reaches the service.
   */
  readonly frameUrl: string;
}

/** YouTube ids: eleven characters of the alphabet YouTube uses. */
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/u;

/** Vimeo ids are decimal. */
const VIMEO_ID = /^\d+$/u;

/** Hosts that mean YouTube, without the port or the leading `www.`. */
const YOUTUBE_HOSTS: readonly string[] = ['youtube.com', 'm.youtube.com', 'youtu.be'];

/** Hosts that mean Vimeo. */
const VIMEO_HOSTS: readonly string[] = ['vimeo.com', 'player.vimeo.com'];

/**
 * Reads an address as a URL, or gives up.
 *
 * Only `http` and `https`: a scheme nobody thought of must not become a frame,
 * which is the same allow-list the link classifier keeps.
 *
 * @param url - The address as written.
 * @returns The parsed URL, or `null`.
 */
const parseAddress = (url: string): URL | null => {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed : null;
};

/**
 * The first path segment, without its slashes.
 *
 * @param parsed - A parsed address.
 * @returns The segment, or `''` at the root.
 */
const firstSegment = (parsed: URL): string => parsed.pathname.split('/').filter(Boolean)[0] ?? '';

/**
 * The YouTube video an address names.
 *
 * The four shapes people actually paste: `watch?v=…`, `youtu.be/…`,
 * `/shorts/…` and `/embed/…`. Query parameters that come with them (`t=`,
 * `list=`) are kept in the address a reader can open and dropped from the id.
 *
 * @param parsed - A parsed address.
 * @returns The video, or `null` when the shape is not one of these.
 */
const youtubeOf = (parsed: URL): VideoEmbed | null => {
  const host = parsed.hostname.replace(/^www\./u, '');
  if (!YOUTUBE_HOSTS.includes(host)) {
    return null;
  }

  const segment = firstSegment(parsed);
  const candidate =
    host === 'youtu.be'
      ? segment
      : segment === 'watch'
        ? (parsed.searchParams.get('v') ?? '')
        : segment === 'shorts' || segment === 'embed'
          ? (parsed.pathname.split('/').filter(Boolean)[1] ?? '')
          : '';

  if (!YOUTUBE_ID.test(candidate)) {
    return null;
  }
  return {
    provider: 'youtube',
    id: candidate,
    url: parsed.toString(),
    frameUrl: `https://www.youtube-nocookie.com/embed/${candidate}`,
  };
};

/**
 * The Vimeo video an address names.
 *
 * @param parsed - A parsed address.
 * @returns The video, or `null` when the shape is not one of these.
 */
const vimeoOf = (parsed: URL): VideoEmbed | null => {
  const host = parsed.hostname.replace(/^www\./u, '');
  if (!VIMEO_HOSTS.includes(host)) {
    return null;
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  const candidate =
    host === 'player.vimeo.com' && segments[0] === 'video' ? (segments[1] ?? '') : (segments[0] ?? '');
  if (!VIMEO_ID.test(candidate)) {
    return null;
  }
  return {
    provider: 'vimeo',
    id: candidate,
    url: parsed.toString(),
    frameUrl: `https://player.vimeo.com/video/${candidate}`,
  };
};

/**
 * Reads an address as a video this application can play.
 *
 * @param url - The address, with or without surrounding whitespace.
 * @returns The video, or `null` when the address is not one it knows.
 */
export const videoEmbedOf = (url: string): VideoEmbed | null => {
  const trimmed = url.trim();
  if (trimmed === '' || /\s/u.test(trimmed)) {
    // An address with a space in it is two things, or a broken one.
    return null;
  }
  const parsed = parseAddress(trimmed);
  if (parsed === null) {
    return null;
  }
  return youtubeOf(parsed) ?? vimeoOf(parsed);
};

/**
 * Reads a line as a video, when the line is **only** that address.
 *
 * A link inside a sentence is a link: it is part of what the sentence says, and
 * turning it into a player would rewrite the sentence. A line that is nothing
 * but the address is the author saying "play this", and that is what a surface
 * may draw as a card. Indentation is not allowed either, because in Org an
 * indented line is a line *inside* something — a list item's child — and a card
 * there would take the item apart.
 *
 * @param line - One line of Org text.
 * @returns The video, or `null`.
 */
export const loneVideoEmbedOf = (line: string): VideoEmbed | null => {
  if (line !== line.trimStart()) {
    return null;
  }
  const address = line.replace(/\s+$/u, '');
  return videoEmbedOf(address);
};
