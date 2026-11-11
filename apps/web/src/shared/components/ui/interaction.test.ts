import { describe, expect, it } from 'vitest';
import {
  documentTabClass,
  navRowClass,
  outlineRowClass,
  pageActionClass,
  PICKABLE_CARD_CLASS,
  quietChoiceClass,
} from './interaction';

describe('interaction variants', () => {
  it('selects one ink colour instead of composing rest over selected', () => {
    for (const selected of [
      navRowClass('selected'),
      documentTabClass('selected'),
      outlineRowClass('selected'),
      quietChoiceClass(true),
      quietChoiceClass(true, true),
    ]) {
      const utilities = selected.split(/\s+/u);
      expect(utilities).toContain('text-text-primary');
      expect(utilities).not.toContain('text-text-secondary');
      expect(selected).not.toContain('!');
    }
  });

  it('keeps state selection behind the semantic functions', () => {
    expect(navRowClass('rest').split(/\s+/u)).not.toContain('bg-bg-active-pill');
    expect(navRowClass('rest')).toContain('hover:bg-bg-active-pill');
    expect(navRowClass('soft-selected')).toContain('bg-bg-ui');
    expect(navRowClass('soft-selected')).not.toContain('shadow-selected');
    expect(quietChoiceClass(false, true)).toContain('border-border-subtle');
    expect(quietChoiceClass(true, true)).toContain('shadow-choice-selected');
  });

  it('uses the selected fill for a navigation hover and keeps tab width stable', () => {
    const restingTab = documentTabClass('rest').split(/\s+/u);
    const selectedTab = documentTabClass('selected').split(/\s+/u);

    expect(restingTab).toContain('hover:bg-bg-active-pill');
    expect(selectedTab).toContain('bg-bg-active-pill');
    expect(restingTab).not.toContain('font-medium');
    expect(selectedTab).not.toContain('font-medium');
  });

  it('gives page actions one complete resting and selected recipe', () => {
    expect(pageActionClass('label')).toContain('text-text-secondary');
    expect(pageActionClass('label')).not.toContain('bg-bg-active-pill');
    expect(pageActionClass('label', true)).toContain('bg-bg-active-pill');
    expect(pageActionClass('label', true)).toContain('shadow-selected');
    expect(pageActionClass('label', true)).not.toContain('ring-1');
    expect(pageActionClass('icon')).toContain('size-7');
    expect(pageActionClass('icon', true)).toContain('bg-bg-active-pill');
  });

  it('owns the pickable card radius with the rest of its material', () => {
    expect(PICKABLE_CARD_CLASS).toContain('rounded-card');
    expect(PICKABLE_CARD_CLASS).toContain('shadow-card');
    expect(PICKABLE_CARD_CLASS).toContain('hover:shadow-card-hover');
    expect(PICKABLE_CARD_CLASS).not.toContain('hover:-translate');
    expect(PICKABLE_CARD_CLASS).not.toContain('transform');
  });
});
