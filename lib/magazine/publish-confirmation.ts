export function canConfirmPublish(typed: string, ready: boolean) {
  return ready && typed === "PUBLISH";
}
