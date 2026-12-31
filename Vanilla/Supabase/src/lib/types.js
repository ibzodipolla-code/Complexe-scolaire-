export function roleLabel(role) {
  switch (role) {
    case 'admin': return 'Direction';
    case 'teacher': return 'Professeur';
    case 'surveillant': return 'Surveillant';
    case 'student': return 'Élève';
    default: return '';
  }
}

export function identifierOf(email) {
  return String(email ?? '').replace(/@csse-sada\.sn$/i, '');
}

export function formatDate(iso) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}
