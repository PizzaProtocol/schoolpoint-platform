const AVATAR_PALETTE = [
  '#3B82F6', '#8B5CF6', '#F59E0B', '#EF4444',
  '#22C55E', '#F97316', '#06B6D4', '#A855F7',
];

export function avatarColor(identifier: string): string {
  let hash = 0;
  for (let i = 0; i < identifier.length; i++) {
    hash = identifier.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}
