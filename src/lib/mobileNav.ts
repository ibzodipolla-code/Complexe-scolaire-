import type { ReactNode } from 'react';

export type NavItemMeta = {
  id: string;
  label: string;
  icon: ReactNode;
};

const CORE_PRIORITY_IDS = [
  'overview',
  'quizzes',
  'messenger',
  'courses',
  'accounts',
  'classes',
  'exercises',
  'submissions',
  'mailbox',
] as const;

const MOBILE_SHORT_LABELS: Record<string, string> = {
  overview: 'Accueil',
  messenger: 'Messages',
  mailbox: 'Mail',
  courses: 'Cours',
  practice: 'Pratique',
  exercises: 'Devoirs',
  quizzes: 'Quiz',
  submissions: 'Rendus',
  evaluations: 'Notes',
  students: 'Élèves',
  announcements: 'Annonces',
  accounts: 'Comptes',
  classes: 'Classes',
  requests: 'Demandes',
  gallery: 'Galerie',
  contact: 'Contact',
  trash: 'Corbeille',
  settings: 'Profil',
};

export function getMobileDockLabel(entry: Pick<NavItemMeta, 'id' | 'label'>): string {
  return MOBILE_SHORT_LABELS[entry.id] ?? entry.label;
}

export function selectMobileDockEntries<T extends Pick<NavItemMeta, 'id' | 'label'>>(
  entries: readonly T[],
  max = 4,
): T[] {
  if (entries.length <= max) return [...entries];

  const byId = new Map(entries.map((e) => [e.id, e]));
  const chosenIds = new Set<string>();

  for (const id of CORE_PRIORITY_IDS) {
    if (chosenIds.size >= max) break;
    if (byId.has(id)) chosenIds.add(id);
  }

  for (const entry of entries) {
    if (chosenIds.size >= max) break;
    chosenIds.add(entry.id);
  }

  return entries.filter((e) => chosenIds.has(e.id));
}

export function selectMobileOverflowEntries<T extends Pick<NavItemMeta, 'id' | 'label'>>(
  entries: readonly T[],
  maxDock = 4,
): T[] {
  const dockIds = new Set(selectMobileDockEntries(entries, maxDock).map((e) => e.id));
  return entries.filter((e) => !dockIds.has(e.id) && e.id !== 'announcements' && e.id !== 'settings');
}


