export interface HasDisplayData {
  displayName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  username?: string | null;
  email?: string | null;
}

export function getUserDisplayName(user: HasDisplayData): string {
  if (user.displayName) return user.displayName;
  if (user.firstName || user.lastName) return `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim();
  if (user.username) return user.username;
  if (user.email) return user.email;
  return '—';
}

export function getUserInitials(user: HasDisplayData): string {
  if (user.firstName && user.lastName) return (user.firstName[0] + user.lastName[0]).toUpperCase();
  if (user.firstName) return user.firstName[0].toUpperCase();
  if (user.displayName) return user.displayName.split(' ').map((p) => p[0]).join('').toUpperCase().slice(0, 2);
  if (user.username) return user.username[0].toUpperCase();
  if (user.email) return user.email[0].toUpperCase();
  return '';
}
