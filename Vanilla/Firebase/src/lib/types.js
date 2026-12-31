export function roleLabel(role) {
  switch (role) {
    case 'admin': return 'Administration';
    case 'teacher': return 'Professeur';
    case 'surveillant': return 'Surveillant';
    case 'student': return 'Élève';
    default: return '';
  }
}

export function identifierOf(email) {
  const prefix = String(email ?? '').split('@')[0] ?? String(email ?? '');
  if (prefix.toLowerCase() === 'admin') return 'admin';
  return prefix.toUpperCase();
}

export function displayIdentifier(profile) {
  if (!profile) return '';
  if (profile.id === 'admin' || profile.role === 'admin') return 'admin';
  const raw = profile.identifiant ?? identifierOf(profile.email);
  return raw.toLowerCase() === 'admin' ? 'admin' : raw;
}

export function initialsOf(fullName) {
  return String(fullName ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(d);
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}
