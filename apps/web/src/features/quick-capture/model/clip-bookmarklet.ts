/**
 * The bookmarklet that clips a page (`F-CI-002` US-CI-002.3, `ADR-0249`).
 *
 * The other side of this feature is a route the bridge answers for a **page**
 * (`POST /clip`, and only with the workspace's token). What a person needs in
 * their browser is the smallest thing that uses it: a bookmark that posts the
 * address, the title and the selection, and says one sentence about what
 * happened.
 *
 * Both halves live here, as pure functions, because a bookmarklet is a string
 * that can be wrong in ways nobody sees until they are on some other page: the
 * token is embedded in it, the address it posts to is this application's own
 * origin, and the sentence it says comes from the bridge's answer.
 */

import { CLIP_TOKEN_FILE } from '@orgdown/orgdown-core';

/** Where the workspace keeps the token the bookmarklet carries (`ADR-0256`). */
export { CLIP_TOKEN_FILE };

/**
 * A fresh token: sixteen random bytes, as hex.
 *
 * The same amount of entropy the bridge's own tokens have, and the same shape
 * (`apps/api/src/token.ts`) — how much randomness a secret needs is not a
 * question two halves of one feature should answer differently.
 *
 * @param bytes - Sixteen random bytes from the browser's own generator.
 * @returns Thirty-two hex characters.
 */
export const newClipToken = (bytes: Uint8Array): string =>
  [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');

/**
 * What a person pastes into a bookmark's address.
 *
 * One line, because that is what a bookmark address is. It posts the page's own
 * facts (`location.href`, `document.title`, the selection) and then says what
 * the bridge answered — `mode: 'cors'` and the route's own CORS header are what
 * make that sentence possible, and `text/plain` is what keeps the request
 * simple enough to need no preflight.
 *
 * @param origin - This application's origin, where the bridge answers.
 * @param token - The workspace's clip token.
 * @returns The bookmarklet's address.
 */
export const clipBookmarklet = (origin: string, token: string): string =>
  'javascript:(()=>{' +
  'const say=(m)=>{' +
  "const d=document.createElement('div');d.textContent=m;" +
  "d.style.cssText='position:fixed;z-index:2147483647;left:50%;bottom:24px;" +
  'transform:translateX(-50%);background:#1c1c1e;color:#fff;padding:8px 14px;' +
  "border-radius:10px;font:13px -apple-system,sans-serif';" +
  'document.body.appendChild(d);setTimeout(()=>d.remove(),4000)};' +
  `fetch('${origin}/clip',{method:'POST',headers:{'Content-Type':'text/plain'},` +
  `body:JSON.stringify({token:'${token}',url:location.href,` +
  'title:document.title,text:String(getSelection())})})' +
  ".then((r)=>r.json()).then((a)=>say(a.error?'没有剪下来：'+a.error:" +
  "'已经剪藏到 OrgDown')).catch(()=>say('够不到 OrgDown：应用开着吗？'))" +
  '})()';
