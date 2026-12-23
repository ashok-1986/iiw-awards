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
    : initials || 'IIW';

  return (
    <div
      className={`relative overflow-hidden bg-[#F1EAE0] border border-[#C59B27]/40 ${aspectClass} ${className}`}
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
        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-[#FAF6EE] via-[#F1EAE0] to-[#E9DFCE] p-6 text-center">
          <div className="flex h-20 w-20 items-center justify-center border border-[#C59B27]/65 bg-[#FFFDFA] shadow-sm">
            <span className="font-editorial text-3xl font-semibold tracking-wider text-[#7A1426]">
              {monogramLabel}
            </span>
          </div>
          <Award className="mt-4 h-4 w-4 text-[#8C6A12]" aria-hidden="true" />
          <span className="mt-2 text-xs tracking-widest text-[#6E6164] uppercase">
            Honoree Dossier
          </span>
        </div>
      )}
    </div>
  );
}
