// Shared by the form and the server.
export const MAX_EVIDENCE_FILES = 3;
export const MAX_EVIDENCE_LINKS = 3;
export const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024;

// The file type is decided by us from this list, never by what the browser claims.
const TYPES: Record<string, { mime: string; signature: 'pdf' | 'jpg' | 'png' | 'webp' | 'zip' | 'ole' | 'mp4' | 'webm' }> = {
  pdf: { mime: 'application/pdf', signature: 'pdf' },
  jpg: { mime: 'image/jpeg', signature: 'jpg' },
  jpeg: { mime: 'image/jpeg', signature: 'jpg' },
  png: { mime: 'image/png', signature: 'png' },
  webp: { mime: 'image/webp', signature: 'webp' },
  doc: { mime: 'application/msword', signature: 'ole' },
  ppt: { mime: 'application/vnd.ms-powerpoint', signature: 'ole' },
  xls: { mime: 'application/vnd.ms-excel', signature: 'ole' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', signature: 'zip' },
  pptx: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', signature: 'zip' },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', signature: 'zip' },
  mp4: { mime: 'video/mp4', signature: 'mp4' },
  mov: { mime: 'video/mp4', signature: 'mp4' },
  webm: { mime: 'video/webm', signature: 'webm' },
};

export const EVIDENCE_ACCEPT = Object.keys(TYPES).map((ext) => `.${ext}`).join(',');

export function evidenceType(fileName: string) {
  return TYPES[fileName.split('.').pop()?.toLowerCase() ?? ''] ?? null;
}

export function matchesSignature(fileName: string, bytes: Uint8Array): boolean {
  const type = evidenceType(fileName);
  if (!type || bytes.length < 12) return false;
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  const starts = (...values: number[]) => values.every((value, i) => bytes[i] === value);
  switch (type.signature) {
    case 'pdf': return text(0, 5) === '%PDF-';
    case 'jpg': return starts(0xff, 0xd8, 0xff);
    case 'png': return starts(0x89, 0x50, 0x4e, 0x47);
    case 'webp': return text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP';
    case 'zip': return starts(0x50, 0x4b, 0x03, 0x04);
    case 'ole': return starts(0xd0, 0xcf, 0x11, 0xe0);
    case 'mp4': return ['ftyp', 'moov', 'mdat', 'wide', 'free'].includes(text(4, 8));
    case 'webm': return starts(0x1a, 0x45, 0xdf, 0xa3);
  }
}
