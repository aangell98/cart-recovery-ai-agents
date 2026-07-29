export function boundedReconnectDelay(attempt: number, maxAttempts = 2): number | null {
  return attempt >= maxAttempts ? null : 500 * (2 ** attempt);
}

export function isCurrentSocketLifecycle(
  generation: number,
  currentGeneration: number,
  socketEpoch: number,
  currentSocketEpoch: number,
  disposed: boolean,
): boolean {
  return !disposed && generation === currentGeneration && socketEpoch === currentSocketEpoch;
}
