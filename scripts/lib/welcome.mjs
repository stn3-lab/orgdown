/**
 * The screen a device sees before any workspace (`ADR-0280`).
 *
 * A probe that launches the packaged application makes its own workspace folder
 * and gives the application a fresh user-data directory, so the device has never
 * been welcomed and the window opens on 欢迎 before the workspace it prepared.
 * Clicking 进入随记 is the path a person takes: it records the visit the way the
 * application does, so what the probe measures afterwards is the workspace
 * rather than a flag the probe set behind the application's back.
 */

/** How long to wait for the welcome before deciding it is not the screen on show. */
const WELCOME_WAIT = 5000;

/**
 * Leaves the welcome when it is the screen in front.
 *
 * @param page - The window the application opened.
 * @returns Whether the welcome was on screen.
 */
export const passWelcome = async (page) => {
  const enter = page.getByRole('button', { name: '进入随记' });
  try {
    await enter.waitFor({ timeout: WELCOME_WAIT });
  } catch {
    return false;
  }
  await enter.click();
  await page.waitForTimeout(1200);
  return true;
};
