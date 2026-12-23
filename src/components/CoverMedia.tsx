import { useEffect, useState } from 'react';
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

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#ECEFF4] to-[#DCE2EE] dark:from-[#161D2B] dark:to-[#1F293D] p-6 text-center text-[#525B6B] dark:text-[#94A0B5] ${className}`}
      >
        {type === 'WEB' ? (
          <Globe className="h-8 w-8 mb-2 stroke-[1.5] text-[#2563EB] dark:text-[#60A5FA]" />
        ) : (
          <Package className="h-8 w-8 mb-2 stroke-[1.5] text-[#2563EB] dark:text-[#60A5FA]" />
        )}
        <span className="font-display text-sm font-semibold text-[#0F141C] dark:text-[#F3F5F9] line-clamp-1">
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
