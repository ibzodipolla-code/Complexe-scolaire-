export type MailRole = 'admin' | 'teacher' | 'student';
export type MailPriority = 'normal' | 'important' | 'urgent' | 'info' | 'rappel';

export const MAIL_PRIORITIES: Array<{ id: MailPriority; label: string; hint: string }> = [
  { id: 'urgent', label: 'Urgent', hint: 'Action immédiate' },
  { id: 'important', label: 'Important', hint: 'À lire en priorité' },
  { id: 'rappel', label: 'Rappel', hint: 'Suivi ou échéance' },
  { id: 'info', label: 'Information', hint: 'Note générale' },
  { id: 'normal', label: 'Aucune mention', hint: 'Envoi standard' },
];

export function mailPriorityLabel(priority: MailPriority): string {
  return MAIL_PRIORITIES.find((p) => p.id === priority)?.label ?? '';
}

export function normalizePriority(value: unknown): MailPriority {
  if (value === 'important' || value === 'urgent' || value === 'info' || value === 'rappel') {
    return value;
  }
  return 'normal';
}

export type MailRecipient = {
  id: string;
  full_name: string;
  role: MailRole;
  detail: string;
  class_id?: string | null;
  class_name?: string | null;
  identifiant?: string | null;
  avatar?: string | null;
};

export function splitPersonName(fullName: string): { firstNames: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstNames: '', lastName: '' };
  if (parts.length === 1) return { firstNames: '', lastName: parts[0] };
  return {
    firstNames: parts.slice(0, -1).join(' '),
    lastName: parts[parts.length - 1],
  };
}

export function lastNameOf(fullName: string): string {
  return splitPersonName(fullName).lastName;
}

export function sortRecipientsByLastName(list: MailRecipient[]): MailRecipient[] {
  return [...list].sort((a, b) => {
    const na = splitPersonName(a.full_name);
    const nb = splitPersonName(b.full_name);
    const byLast = na.lastName.localeCompare(nb.lastName, 'fr', { sensitivity: 'base' });
    if (byLast !== 0) return byLast;
    return na.firstNames.localeCompare(nb.firstNames, 'fr', { sensitivity: 'base' });
  });
}
