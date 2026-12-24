/**
 * The "Interrupt and send" button: `hidden` with the agent idle, nothing typed or an old session open (read-only); `blocked`
 * (shown, `aria-disabled`, with the reason) while the live turn is a delegated one, because stopping it would fail the
 * orchestrator's task; `enabled` otherwise.
 */
export type SendNowState = 'hidden' | 'enabled' | 'blocked';

export function sendNowState({ running, source, hasInput, readOnly }: { running: boolean; source?: 'user' | 'dispatch' | null; hasInput: boolean; readOnly: boolean }): SendNowState {
  if (readOnly || !running || !hasInput) return 'hidden';
  return source === 'dispatch' ? 'blocked' : 'enabled';
}
