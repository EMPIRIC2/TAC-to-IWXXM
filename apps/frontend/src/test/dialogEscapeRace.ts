/**
 * Reproduce the Radix `DismissableLayer` Escape race (issue #1805).
 *
 * Radix adds a dialog layer to its stack inside a passive effect and then
 * re-renders the layer through a custom event. Until that follow-up render
 * commits, the layer's Escape handler still holds the index from the render
 * before registration (`-1`), so it treats itself as "not the highest layer"
 * and ignores the key. On live hosts the gap is tens of milliseconds, which is
 * enough for a keyboard user (or Playwright) to press Escape into the void.
 *
 * jsdom reproduces the same window: the open click is flushed by React in a
 * microtask, while the registration re-render is queued on the Scheduler as a
 * macrotask. Dispatching Escape after the microtasks but before any macrotask
 * hits the stale handler.
 */

/** Let React flush its sync-lane microtask work without yielding to timers. */
async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 5; i += 1) {
    await Promise.resolve();
  }
}

/**
 * Click `openControl`, let only microtasks run, then press Escape on the
 * focused element. Runs outside `act` on purpose so React cannot flush the
 * Scheduler-queued registration render first.
 *
 * @param openControl - Control that opens the dialog
 * @param isMounted - Returns true while the dialog content is in the DOM
 * @example
 * const run = async () => {
 *   await openThenEscapeBeforeLayerSettles(button, () => !!screen.queryByRole('dialog'));
 * };
 */
export async function openThenEscapeBeforeLayerSettles(
  openControl: HTMLElement,
  isMounted: () => boolean,
): Promise<void> {
  const actFlag = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previous = actFlag.IS_REACT_ACT_ENVIRONMENT;
  actFlag.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    openControl.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
    await flushMicrotasks();
    if (!isMounted()) {
      throw new Error('dialog did not mount synchronously after the open click');
    }
    const target = document.activeElement ?? document.body;
    target.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    );
  } finally {
    actFlag.IS_REACT_ACT_ENVIRONMENT = previous;
  }
}
