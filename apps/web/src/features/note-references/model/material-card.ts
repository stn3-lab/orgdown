import { formatJournalDay } from '@/shared/lib/date/format-captured-at';
import { previewOf } from '@/shared/lib/text/preview';
import {
  isFootnoteMaterial,
  type NoteMaterial,
} from './note-material';

/** Height of a material card with a quoted sentence. */
export const MATERIAL_CARD_WITH_QUOTE_HEIGHT = 68;

/** Height of a material card whose label is the whole quotation. */
export const MATERIAL_CARD_WITHOUT_QUOTE_HEIGHT = 50;

/** Border of the paragraph surface that holds one or more material cards. */
export const MATERIAL_GROUP_BORDER = 1;

/** Padding inside the paragraph surface, matching its `p-2`. */
export const MATERIAL_GROUP_PADDING = 8;

/** Height of the paragraph heading above its material cards. */
export const MATERIAL_GROUP_HEADER_HEIGHT = 24;

/** Gap between material cards in one paragraph, matching `gap-1`. */
export const MATERIAL_GROUP_CARD_GAP = 4;

/** Vertical centre of a group's paragraph label, used by its connector. */
export const MATERIAL_GROUP_ANCHOR_Y =
  MATERIAL_GROUP_BORDER +
  MATERIAL_GROUP_PADDING +
  MATERIAL_GROUP_HEADER_HEIGHT / 2;

/** The rail has no group heading, so its connector meets the first card. */
export const MATERIAL_GROUP_SPINE_ANCHOR_Y = 12;

/**
 * The extra fact a material card can print below its title.
 *
 * The kind is already the card's tag, so repeating it here would make the card
 * say one thing twice. A journal date is new information; a note has no second
 * fact to add.
 */
export const materialMeta = (item: NoteMaterial): string => {
  if (isFootnoteMaterial(item)) {
    return '';
  }
  if (item.kind !== 'journal' || item.day === '') {
    return '';
  }
  return formatJournalDay(item.day);
};

/** The sentence around the link, unless it repeats the material's own label. */
export const materialQuote = (item: NoteMaterial): string => {
  const plain = previewOf(item.context, { limit: 92 });
  return plain === item.label ? '' : plain;
};

/**
 * The card height its content needs.
 *
 * Reference placement needs a height before the card has rendered. A quote
 * takes two caption lines; a material whose label is the whole quotation needs
 * neither the lines nor their gap.
 *
 * @param item - The material the card will draw.
 * @returns The card's height in pixels.
 */
export const materialCardHeight = (item: NoteMaterial): number =>
  materialQuote(item) === ''
    ? MATERIAL_CARD_WITHOUT_QUOTE_HEIGHT
    : MATERIAL_CARD_WITH_QUOTE_HEIGHT;

/**
 * The exact height of one paragraph group, shared by the rendered surface and
 * the rail's placement arithmetic.
 *
 * The group is a border-box element. Its chrome is two borders, two paddings
 * and the heading row; the cards and the gaps between them follow. A rail
 * group has no heading or surrounding surface, so its height is just the
 * cards and the gaps between them.
 *
 * @param items - Materials in the paragraph.
 * @param showParagraphLabel - Whether the group renders its own heading and
 *   surrounding surface.
 * @returns The group's height in pixels.
 */
export const materialGroupHeight = (
  items: readonly NoteMaterial[],
  showParagraphLabel = true,
): number =>
  (showParagraphLabel
    ? MATERIAL_GROUP_BORDER * 2 +
      MATERIAL_GROUP_PADDING * 2 +
      MATERIAL_GROUP_HEADER_HEIGHT
    : 0) +
  items.reduce((sum, item) => sum + materialCardHeight(item), 0) +
  Math.max(0, items.length - 1) * MATERIAL_GROUP_CARD_GAP;

/**
 * Vertical centre of one card's leading marker inside a label-free rail group.
 *
 * The desktop evidence rail omits the paragraph surface, so each card owns one
 * connector. The connector meets the card at the same twelve-pixel inset the
 * compact annotation shell uses for its kind dot.
 *
 * @param items - Materials in the paragraph group.
 * @param index - Card whose marker is wanted.
 * @returns Distance from the group's top edge to the marker centre.
 */
export const materialCardAnchorOffset = (
  items: readonly NoteMaterial[],
  index: number,
): number =>
  items
    .slice(0, index)
    .reduce(
      (sum, item) => sum + materialCardHeight(item) + MATERIAL_GROUP_CARD_GAP,
      MATERIAL_GROUP_SPINE_ANCHOR_Y,
    );
