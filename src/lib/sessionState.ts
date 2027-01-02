import type { Profile } from '@/types';

let currentProfile: Profile | null = null;
const sessionListeners = new Set<(profile: Profile | null) => void>();

export function publishSessionProfile(profile: Profile | null): void {
  currentProfile = profile;
  for (const listener of sessionListeners) {
    listener(profile);
  }
}

export function getSessionProfile(): Profile | null {
  return currentProfile;
}

export function subscribeSession(listener: (profile: Profile | null) => void): () => void {
  sessionListeners.add(listener);
  listener(currentProfile);
  return () => {
    sessionListeners.delete(listener);
  };
}
