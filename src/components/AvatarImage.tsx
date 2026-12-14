import { useEffect, useState } from 'react';

interface AvatarImageProps {
  src: string;
  name: string;
  borderColor: string;
  sizeClass?: string;
}

export function AvatarImage({
  src,
  name,
  borderColor,
  sizeClass = 'w-12 h-12',
}: AvatarImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const initial = (name || '?').trim().charAt(0).toUpperCase();

  if (!src || failed) {
    return (
      <div
        aria-label={name}
        style={{ borderColor }}
        className={`${sizeClass} rounded-full border-2 bg-gradient-to-br from-slate-800 to-slate-900 flex items-center justify-center font-extrabold text-sm text-white shrink-0`}
      >
        {initial}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      style={{ borderColor }}
      className={`${sizeClass} rounded-full object-cover border-2 shrink-0 bg-slate-900`}
    />
  );
}
