import { useState } from 'react';
import { Globe, Package } from 'lucide-react';
import type { AppType } from '../lib/types.ts';

interface CoverMediaProps {
  src?: string | null;
  alt: string;
  type?: AppType;
  className?: string;
}

export function CoverMedia({ src, alt, type = 'DOWNLOAD', className = '' }: CoverMediaProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#ECEEF1] to-[#E1E4E9] p-6 text-center text-[#596069] ${className}`}
      >
        {type === 'WEB' ? (
          <Globe className="h-8 w-8 mb-2 stroke-[1.5]" />
        ) : (
          <Package className="h-8 w-8 mb-2 stroke-[1.5]" />
        )}
        <span className="font-display text-sm font-semibold text-[#111315] line-clamp-1">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover ${className}`}
    />
  );
}
