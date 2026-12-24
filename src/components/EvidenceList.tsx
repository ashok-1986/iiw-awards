import { useEffect, useState } from 'react';
import { ExternalLink, FileText } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { EvidenceItem } from '../types.ts';

const linkStyle = 'font-semibold text-[#7A1426] underline cursor-pointer disabled:opacity-50';

// Give this a key per nominee, so an open preview never carries over to the next one.
export function EvidenceList({ items }: { items: EvidenceItem[] }) {
  const [open, setOpen] = useState<{ item: EvidenceItem; url: string } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    if (open) URL.revokeObjectURL(open.url);
  }, [open]);

  const load = async (item: EvidenceItem, action: 'view' | 'download') => {
    setError(null);
    setBusyId(item.id);
    try {
      const res = await authFetch(`/api/jury/evidence/${item.id}`);
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      if (action === 'view') {
        setOpen({ item, url });
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = item.name;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    } catch {
      setError(`Could not open ${item.name}. Please try again.`);
    } finally {
      setBusyId(null);
    }
  };

  const canPreview = (mime: string | null) =>
    mime === 'application/pdf' || Boolean(mime?.startsWith('image/') || mime?.startsWith('video/'));

  if (items.length === 0) return <p className="mt-2 text-sm text-[#6E6164]">None provided.</p>;

  return (
    <div className="mt-2 space-y-3 text-sm">
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border border-[#E0D4C1] bg-[#F8F4EC] px-3 py-2.5">
            {item.kind === 'link' ? (
              <a href={item.name} target="_blank" rel="noopener noreferrer" className={`${linkStyle} inline-flex min-w-0 items-center gap-2 break-all`}>
                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                {item.name}
              </a>
            ) : (
              <>
                <span className="inline-flex min-w-0 flex-1 items-center gap-2 break-all text-[#1E1619]">
                  <FileText className="h-4 w-4 shrink-0 text-[#8C6A12]" aria-hidden="true" />
                  {item.name} ({Math.max(0.1, item.size / 1024 / 1024).toFixed(1)} MB)
                </span>
                {canPreview(item.mime) && (
                  <button type="button" disabled={busyId !== null} onClick={() => void load(item, 'view')} className={linkStyle}>
                    {busyId === item.id ? 'Opening...' : 'View'}
                  </button>
                )}
                <button type="button" disabled={busyId !== null} onClick={() => void load(item, 'download')} className={linkStyle}>
                  Download
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-[#991B1B]">{error}</p>}
      {open && (
        <div className="border border-[#C59B27]/50 bg-[#FFFDFA] p-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <span className="break-all font-semibold text-[#1E1619]">{open.item.name}</span>
            <span className="flex gap-4">
              <a href={open.url} target="_blank" rel="noopener noreferrer" className={linkStyle}>Open in new tab</a>
              <button type="button" onClick={() => setOpen(null)} className={linkStyle}>Close</button>
            </span>
          </div>
          {open.item.mime === 'application/pdf' ? (
            <iframe src={open.url} title={open.item.name} className="h-[70vh] w-full border-0" />
          ) : open.item.mime?.startsWith('video/') ? (
            <video src={open.url} controls className="max-h-[70vh] w-full bg-black" />
          ) : (
            <img src={open.url} alt={open.item.name} className="mx-auto max-h-[70vh] max-w-full" />
          )}
        </div>
      )}
    </div>
  );
}
