// "Synced 5 min ago". Falls back to a date once it is more than a day old.
export function formatAgo(timestamp: string | null | undefined, now: number = Date.now()): string | null {
  if (!timestamp) return null;
  const then = Date.parse(timestamp);
  if (Number.isNaN(then)) return null;
  const minutes = Math.floor((now - then) / 60000);
  // A clock a little ahead of the ring still reads as just now.
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? '1 hr ago' : `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(then).toLocaleDateString([], { month: 'short', day: 'numeric' });
}
