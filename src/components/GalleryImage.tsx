import { useEffect, useState } from 'react';
import { createSchoolFileUrl, isSafeMediaUrl } from '@/lib/storage';

export function GalleryImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const isDirect =
    src.startsWith('http://') || src.startsWith('https://') || src.startsWith('data:') || src.startsWith('/');
  const [resolved, setResolved] = useState<string | null>(isDirect && isSafeMediaUrl(src) ? src : null);

  useEffect(() => {
    let active = true;
    if (isDirect) {
      setResolved(isSafeMediaUrl(src) ? src : null);
      return;
    }
    void createSchoolFileUrl(src).then((url) => {
      if (active) setResolved(url && isSafeMediaUrl(url) ? url : null);
    });
    return () => {
      active = false;
    };
  }, [src, isDirect]);

  if (!resolved) {
    return (
      <div className={`gallery-img-placeholder${className ? ` ${className}` : ''}`} aria-label={alt}>
        <span>Image</span>
      </div>
    );
  }

  return <img className={className} src={resolved} alt={alt} loading="lazy" referrerPolicy="no-referrer" />;
}
