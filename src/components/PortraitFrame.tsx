import { useState } from 'react';
import { Award } from 'lucide-react';

interface PortraitFrameProps {
  src: string;
  name: string;
  className?: string;
  aspectClass?: string;
}

export function PortraitFrame({
  src,
  name,
  className = '',
  aspectClass = 'aspect-[3/4]',
}: PortraitFrameProps) {
  const [failed, setFailed] = useState(false);

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const isMonogram = !src || src.startsWith('monogram:') || failed;
  const monogramLabel = src.startsWith('monogram:')
    ? src.replace('monogram:', '') || initials
    : initials || 'AL';

  return (
    <div
      className={`relative overflow-hidden bg-[#16161B] border border-[#D4AF37]/20 ${aspectClass} ${className}`}
    >
      {!isMonogram ? (
        <img
          src={src}
          alt={`Portrait of ${name}`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-top"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-[#1A1A21] via-[#121217] to-[#0B0B0D] p-6 text-center">
          <div className="flex h-20 w-20 items-center justify-center border border-[#D4AF37]/40 bg-[#0B0B0D]/80">
            <span className="font-editorial text-3xl font-medium tracking-wider text-[#D4AF37]">
              {monogramLabel}
            </span>
          </div>
          <Award className="mt-4 h-4 w-4 text-[#D4AF37]/60" aria-hidden="true" />
          <span className="mt-2 text-xs tracking-widest text-[#A8A298] uppercase">
            Honoree Dossier
          </span>
        </div>
      )}
    </div>
  );
}
