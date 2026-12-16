import type { PublicNominee } from '../types.ts';

export function compressPortraitFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const targetW = 420;
        const targetH = 560;
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }

        const srcAspect = img.width / img.height;
        const dstAspect = targetW / targetH;
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;

        if (srcAspect > dstAspect) {
          sw = img.height * dstAspect;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / dstAspect;
          sy = (img.height - sh) / 2;
        }

        ctx.fillStyle = '#0B0B0D';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
) {
  const words = text.split(/\s+/);
  let line = '';
  let lineCount = 0;
  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, y + lineCount * lineHeight);
      line = words[i];
      lineCount += 1;
      if (lineCount >= maxLines - 1) {
        const remaining = words.slice(i).join(' ');
        const truncated =
          remaining.length > 48 ? `${remaining.slice(0, 45)}...` : remaining;
        ctx.fillText(truncated, x, y + lineCount * lineHeight);
        return;
      }
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, y + lineCount * lineHeight);
  }
}

export async function generateSocialShareCardPng(
  nominee: PublicNominee,
  eventTitle: string,
): Promise<Blob | null> {
  const width = 1200;
  const height = 630;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#0B0B0E';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, width - 56, height - 56);

  ctx.strokeStyle = 'rgba(158, 27, 50, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(40, 40, width - 80, height - 80);

  // Portrait area on right
  const portX = 760;
  const portY = 72;
  const portW = 368;
  const portH = 486;

  ctx.fillStyle = '#16151B';
  ctx.fillRect(portX, portY, portW, portH);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
  ctx.strokeRect(portX, portY, portW, portH);

  if (!nominee.portraitUrl.startsWith('monogram:')) {
    try {
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => res(el);
        el.onerror = rej;
        el.src = nominee.portraitUrl;
      });
      const srcAspect = img.width / img.height;
      const dstAspect = portW / portH;
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;
      if (srcAspect > dstAspect) {
        sw = img.height * dstAspect;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width / dstAspect;
        sy = (img.height - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, portX, portY, portW, portH);
    } catch {
      ctx.fillStyle = '#D4AF37';
      ctx.font = '500 96px Georgia, serif';
      ctx.textAlign = 'center';
      const initials = nominee.nomineeName
        .split(/\s+/)
        .slice(0, 2)
        .map((s) => s[0])
        .join('');
      ctx.fillText(initials, portX + portW / 2, portY + portH / 2 + 32);
      ctx.textAlign = 'left';
    }
  } else {
    ctx.fillStyle = '#D4AF37';
    ctx.font = '500 96px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      nominee.portraitUrl.replace('monogram:', ''),
      portX + portW / 2,
      portY + portH / 2 + 32,
    );
    ctx.textAlign = 'left';
  }

  // Left editorial typography
  ctx.fillStyle = '#D4AF37';
  ctx.font = '600 18px sans-serif';
  ctx.fillText(eventTitle.toUpperCase(), 76, 108);

  ctx.fillStyle = '#A8A298';
  ctx.font = '500 15px sans-serif';
  ctx.fillText(`POPULAR CHOICE NOMINEE  ·  ${nominee.categoryName.toUpperCase()}`, 76, 146);

  ctx.fillStyle = '#F5F2EB';
  ctx.font = '600 58px Georgia, serif';
  wrapText(ctx, nominee.nomineeName, 76, 232, 630, 66, 2);

  ctx.fillStyle = '#D4AF37';
  ctx.font = '500 24px sans-serif';
  ctx.fillText(`${nominee.nomineeTitle} · ${nominee.nomineeOrg}`, 76, 344);

  ctx.strokeStyle = 'rgba(158, 27, 50, 0.7)';
  ctx.beginPath();
  ctx.moveTo(76, 376);
  ctx.lineTo(680, 376);
  ctx.stroke();

  ctx.fillStyle = '#D6D1C7';
  ctx.font = '400 20px sans-serif';
  wrapText(ctx, nominee.impactSummary, 76, 422, 620, 30, 3);

  ctx.fillStyle = '#F5F2EB';
  ctx.font = '600 17px sans-serif';
  ctx.fillText('Palace of Westminster · Inspiring Indian Women (IIW)', 76, 548);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}
