import { describe, expect, it } from 'vitest';
import { decideNavigation } from './navigation.js';

const ORIGIN = 'http://127.0.0.1:4317';

describe('where a link goes', () => {
  it('keeps the application in a window: its own pages may be navigated to', () => {
    for (const url of [`${ORIGIN}/`, `${ORIGIN}/notes/reading`, `${ORIGIN}/timeline?day=2026-09-17`]) {
      expect(decideNavigation(url, ORIGIN)).toEqual({ action: 'allow' });
    }
  });

  it('hands a page or a mail address to the system, and never opens a window', () => {
    /*
     * `ADR-0240`: this is the case that was broken. A note's `[[https://…]]` is a
     * link, and a link outside this application belongs to the system's own
     * handler — the alternative is a second OrgDown window with somebody else's
     * page inside it, which is what the record measured.
     */
    expect(decideNavigation('https://example.com/a?b=1', ORIGIN)).toEqual({
      action: 'external',
      url: 'https://example.com/a?b=1',
    });
    expect(decideNavigation('http://example.com/', ORIGIN)).toEqual({
      action: 'external',
      url: 'http://example.com/',
    });
    expect(decideNavigation('mailto:someone@example.com', ORIGIN)).toEqual({
      action: 'external',
      url: 'mailto:someone@example.com',
    });
  });

  it('refuses everything else, including the schemes a page would try', () => {
    for (const url of [
      'file:///etc/hosts',
      'javascript:alert(1)',
      'data:text/html,<h1>hi</h1>',
      'orgdown://note/reading',
      'notes/reading.org',
      '',
      'not a url',
    ]) {
      expect(decideNavigation(url, ORIGIN)).toEqual({ action: 'deny' });
    }
  });

  it('an address that merely looks like ours is not ours', () => {
    // The port is part of the origin: another local service is somebody else.
    expect(decideNavigation('http://127.0.0.1:4318/', ORIGIN)).toEqual({
      action: 'external',
      url: 'http://127.0.0.1:4318/',
    });
    expect(decideNavigation('https://127.0.0.1:4317/', ORIGIN)).toEqual({
      action: 'external',
      url: 'https://127.0.0.1:4317/',
    });
  });
});
