import { describe, expect, it } from 'vitest';
import { contentFromEntryDocument, entryAsDocument } from './entry-document';

describe('entry document conversion', () => {
  it('restores the bucket heading for the shared document surface', () => {
    expect(entryAsDocument('今天做判断\n- 先写清楚标准', 2)).toBe(
      '** 今天做判断\n- 先写清楚标准',
    );
  });

  it('removes only the heading prefix before saving', () => {
    expect(contentFromEntryDocument('** 今天做判断\n- 先写清楚标准')).toBe(
      '今天做判断\n- 先写清楚标准',
    );
  });

  it('does not mistake a star inside the body for the heading', () => {
    expect(contentFromEntryDocument('** 标题\n* 正文里的星号')).toBe('标题\n* 正文里的星号');
  });
});
