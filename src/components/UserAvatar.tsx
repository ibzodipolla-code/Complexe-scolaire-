import { useEffect, useState } from 'react';
import { getAvatarImageSrc, getFallbackLogoSrc } from '@/lib/avatars';
import type { Profile } from '@/types';

export default function UserAvatar({
  profile,
  size = 32,
  radius,
  className = '',
}: {
  profile: Pick<Profile, 'id' | 'full_name' | 'role' | 'avatar'>;
  size?: number;
  radius?: number;
  className?: string;
}) {
  const computedRadius = radius ?? (size >= 48 ? 12 : size >= 34 ? 8 : 6);
  const primarySrc = getAvatarImageSrc(profile);
  const [src, setSrc] = useState<string>(primarySrc);
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    setSrc(primarySrc);
    setFailed(false);
  }, [primarySrc]);

  const initial = (profile.full_name || '?').trim().charAt(0).toUpperCase() || '?';

  if (failed) {
    return (
      <span
        className={`user-avatar ${className}`.trim()}
        style={{
          width: size,
          height: size,
          borderRadius: computedRadius,
          fontSize: Math.max(11, Math.round(size * 0.4)),
          fontWeight: 700,
        }}
        role="img"
        aria-label={`Logo de ${profile.full_name}`}
      >
        {initial}
      </span>
    );
  }

  return (
    <span
      className={`user-avatar ${className}`.trim()}
      style={{
        width: size,
        height: size,
        borderRadius: computedRadius,
        backgroundColor: '#ffffff',
      }}
    >
      <img
        src={src}
        alt={`Logo de ${profile.full_name}`}
        referrerPolicy="no-referrer"
        onError={() => {
          const fallback = getFallbackLogoSrc(profile.role, profile.id);
          if (src !== fallback) {
            setSrc(fallback);
          } else {
            setFailed(true);
          }
        }}
        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', borderRadius: computedRadius }}
      />
    </span>
  );
}
