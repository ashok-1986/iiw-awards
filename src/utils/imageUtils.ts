import type { PublicNominee } from '../types.ts';

export const PORTRAIT_RULES = {
  allowedTypes: ['image/jpeg', 'image/png', 'image/webp'],
  maxFileSizeBytes: 10 * 1024 * 1024, // 10 MB
  minWidth: 400,
  minHeight: 400,
  recommendedWidth: 600,
  recommendedHeight: 800,
  targetWidth: 540,
  targetHeight: 720,
  jpegQuality: 0.82,
  maxBase64Length: 340000,
  minSharpnessError: 18,
  minSharpnessWarn: 45,
  darkLuminanceWarn: 52,
  brightLuminanceWarn: 224,
} as const;

export interface PortraitAnalysisResult {
  dataUrl: string;
  originalWidth: number;
  originalHeight: number;
  outputWidth: number;
  outputHeight: number;
  sharpnessScore: number;
  brightnessScore: number;
  detectedFaces: number | null;
  warnings: string[];
  enhancementsApplied: string[];
  fileSizeKb: number;
}

interface DetectedFaceLike {
  boundingBox: DOMRectReadOnly;
}

interface FaceDetectorLike {
  detect(image: ImageBitmapSource): Promise<DetectedFaceLike[]>;
}

interface WindowWithFaceDetector extends Window {
  FaceDetector?: new (options?: { fastMode?: boolean; maxDetectedFaces?: number }) => FaceDetectorLike;
}

function estimateSharpnessAndBrightness(
  img: HTMLImageElement,
): { sharpness: number; brightness: number } {
  const sampleW = 160;
  const sampleH = Math.max(80, Math.round((img.height / img.width) * sampleW));
  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { sharpness: 100, brightness: 128 };

  ctx.drawImage(img, 0, 0, sampleW, sampleH);
  const { data } = ctx.getImageData(0, 0, sampleW, sampleH);
  const gray = new Float32Array(sampleW * sampleH);
  let sumLum = 0;

  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    gray[p] = lum;
    sumLum += lum;
  }

  const brightness = sumLum / gray.length;

  // Compute Laplacian variance on interior pixels for blur estimation
  let lapSum = 0;
  let lapSqSum = 0;
  let count = 0;
  for (let y = 1; y < sampleH - 1; y += 1) {
    for (let x = 1; x < sampleW - 1; x += 1) {
      const idx = y * sampleW + x;
      const lap =
        gray[idx - sampleW] +
        gray[idx + sampleW] +
        gray[idx - 1] +
        gray[idx + 1] -
        4 * gray[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
      count += 1;
    }
  }

  const meanLap = count > 0 ? lapSum / count : 0;
  const variance = count > 0 ? lapSqSum / count - meanLap * meanLap : 100;
  return {
    sharpness: Math.max(0, Math.round(variance)),
    brightness: Math.round(brightness),
  };
}

async function detectFaceCount(img: HTMLImageElement): Promise<number | null> {
  try {
    const win = window as WindowWithFaceDetector;
    if (!win.FaceDetector) return null;
    const detector = new win.FaceDetector({ fastMode: true, maxDetectedFaces: 6 });
    const faces = await detector.detect(img);
    return faces.length;
  } catch {
    return null;
  }
}

export async function analyzeAndPreparePortrait(
  file: File,
  options?: { autoBalance?: boolean },
): Promise<PortraitAnalysisResult> {
  if (!PORTRAIT_RULES.allowedTypes.includes(file.type as (typeof PORTRAIT_RULES.allowedTypes)[number])) {
    throw new Error('Please upload a JPG, PNG, or WebP portrait photo.');
  }

  if (file.size > PORTRAIT_RULES.maxFileSizeBytes) {
    throw new Error('Image file is larger than 10 MB. Please choose a smaller photo.');
  }

  const dataUrlInput = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    el.onload = () => resolve(el);
    el.src = dataUrlInput;
  });

  if (img.width < PORTRAIT_RULES.minWidth || img.height < PORTRAIT_RULES.minHeight) {
    throw new Error(
      `Image resolution (${img.width} × ${img.height} px) is too low. Minimum requirement is ${PORTRAIT_RULES.minWidth} × ${PORTRAIT_RULES.minHeight} px (recommended ${PORTRAIT_RULES.recommendedWidth} × ${PORTRAIT_RULES.recommendedHeight} px vertical portrait).`,
    );
  }

  const { sharpness, brightness } = estimateSharpnessAndBrightness(img);
  if (sharpness < PORTRAIT_RULES.minSharpnessError) {
    throw new Error(
      'This image appears too blurry or out of focus for stage display. Please upload a sharper, well-lit solo portrait.',
    );
  }

  const detectedFaces = await detectFaceCount(img);
  const warnings: string[] = [];

  if (detectedFaces !== null && detectedFaces > 1) {
    warnings.push(
      `Multiple faces detected (${detectedFaces} people). Group photos may crop poorly or cause misidentification on the Palace of Westminster stage deck — please use a solo portrait.`,
    );
  } else if (detectedFaces === 0) {
    warnings.push(
      'No clear face was automatically detected. Please confirm the nominee’s face is clearly visible and unobstructed.',
    );
  }

  const srcAspect = img.width / img.height;
  if (srcAspect > 1.75) {
    warnings.push(
      'This is a wide landscape photo. Significant side cropping was applied to fit the 3:4 portrait frame — check the preview to make sure the nominee is centered.',
    );
  } else if (srcAspect < 0.45) {
    warnings.push(
      'This image is very tall. Top and bottom cropping was applied to fit the 3:4 portrait frame.',
    );
  }

  if (img.width < PORTRAIT_RULES.recommendedWidth || img.height < PORTRAIT_RULES.recommendedHeight) {
    warnings.push(
      `Photo meets minimum size but is below the recommended ${PORTRAIT_RULES.recommendedWidth} × ${PORTRAIT_RULES.recommendedHeight} px for crisp stage projection.`,
    );
  }

  if (sharpness < PORTRAIT_RULES.minSharpnessWarn) {
    warnings.push(
      'Photo sharpness looks slightly soft. A higher-clarity headshot is recommended for printing and stage slides.',
    );
  }

  if (brightness < PORTRAIT_RULES.darkLuminanceWarn) {
    warnings.push('Photo appears somewhat dark. Consider a brighter portrait or enabling subtle lighting balance.');
  } else if (brightness > PORTRAIT_RULES.brightLuminanceWarn) {
    warnings.push('Photo appears very bright or overexposed. Verify facial details remain clear in the preview.');
  }

  // Crop & prepare canvas
  const targetW = PORTRAIT_RULES.targetWidth;
  const targetH = PORTRAIT_RULES.targetHeight;
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context unavailable in this browser.');
  }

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
    // Slight upward bias keeps head/shoulders better framed for portraits
    sy = Math.max(0, sy * 0.55);
  }

  const enhancementsApplied: string[] = [
    `Centered 3:4 vertical portrait crop (${targetW} × ${targetH} px)`,
    'JPEG web optimization for fast gallery loading',
  ];

  ctx.fillStyle = '#F1EAE0';
  ctx.fillRect(0, 0, targetW, targetH);

  if (options?.autoBalance) {
    const brightAdjust = brightness < 85 ? 1.1 : brightness > 210 ? 0.94 : 1.03;
    ctx.filter = `brightness(${brightAdjust}) contrast(1.06) saturate(1.03)`;
    enhancementsApplied.push('Gentle lighting, contrast, and color balance lift (no facial retouching)');
  } else {
    ctx.filter = 'none';
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
  ctx.filter = 'none';

  // Ensure payload stays safely within API limits
  let quality: number = PORTRAIT_RULES.jpegQuality;
  let outputUrl = canvas.toDataURL('image/jpeg', quality);
  while (outputUrl.length > PORTRAIT_RULES.maxBase64Length && quality > 0.52) {
    quality -= 0.08;
    outputUrl = canvas.toDataURL('image/jpeg', quality);
  }

  if (outputUrl.length > PORTRAIT_RULES.maxBase64Length) {
    throw new Error('Prepared image is still too large. Please try a simpler JPG image.');
  }

  return {
    dataUrl: outputUrl,
    originalWidth: img.width,
    originalHeight: img.height,
    outputWidth: targetW,
    outputHeight: targetH,
    sharpnessScore: sharpness,
    brightnessScore: brightness,
    detectedFaces,
    warnings,
    enhancementsApplied,
    fileSizeKb: Math.round((outputUrl.length * 0.75) / 1024),
  };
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

  // Royal Ivory background
  ctx.fillStyle = '#F8F4EC';
  ctx.fillRect(0, 0, width, height);

  // Subtle Royal Crimson bottom band
  ctx.fillStyle = '#540D1A';
  ctx.fillRect(0, height - 56, width, 56);

  // Double gold & crimson royal frames
  ctx.strokeStyle = 'rgba(197, 155, 39, 0.75)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(24, 24, width - 48, height - 98);

  ctx.strokeStyle = 'rgba(122, 20, 38, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(34, 34, width - 68, height - 118);

  // Portrait area on right
  const portX = 768;
  const portY = 62;
  const portW = 356;
  const portH = 468;

  ctx.fillStyle = '#F1EAE0';
  ctx.fillRect(portX, portY, portW, portH);
  ctx.strokeStyle = 'rgba(197, 155, 39, 0.8)';
  ctx.lineWidth = 2;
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
        sy = Math.max(0, (img.height - sh) * 0.35);
      }
      ctx.drawImage(img, sx, sy, sw, sh, portX, portY, portW, portH);
    } catch {
      ctx.fillStyle = '#7A1426';
      ctx.font = '600 92px Georgia, serif';
      ctx.textAlign = 'center';
      const initials = nominee.nomineeName
        .split(/\s+/)
        .slice(0, 2)
        .map((s) => s[0])
        .join('');
      ctx.fillText(initials, portX + portW / 2, portY + portH / 2 + 30);
      ctx.textAlign = 'left';
    }
  } else {
    ctx.fillStyle = '#7A1426';
    ctx.font = '600 92px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      nominee.portraitUrl.replace('monogram:', ''),
      portX + portW / 2,
      portY + portH / 2 + 30,
    );
    ctx.textAlign = 'left';
  }

  // Left editorial typography
  ctx.fillStyle = '#7A1426';
  ctx.font = '700 18px sans-serif';
  ctx.fillText(eventTitle.toUpperCase(), 72, 102);

  ctx.fillStyle = '#8C6A12';
  ctx.font = '600 15px sans-serif';
  ctx.fillText(`POPULAR CHOICE NOMINEE  ·  ${nominee.categoryName.toUpperCase()}`, 72, 138);

  ctx.fillStyle = '#1E1619';
  ctx.font = '600 58px Georgia, serif';
  wrapText(ctx, nominee.nomineeName, 72, 224, 640, 66, 2);

  ctx.fillStyle = '#7A1426';
  ctx.font = '500 23px sans-serif';
  ctx.fillText(`${nominee.nomineeTitle} · ${nominee.nomineeOrg}`, 72, 336);

  ctx.strokeStyle = 'rgba(197, 155, 39, 0.75)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(72, 368);
  ctx.lineTo(680, 368);
  ctx.stroke();

  ctx.fillStyle = '#4A3F42';
  ctx.font = '400 20px sans-serif';
  wrapText(ctx, nominee.impactSummary, 72, 412, 628, 30, 3);

  // Footer strip text
  ctx.fillStyle = '#FBF8F3';
  ctx.font = '600 16px sans-serif';
  ctx.fillText('Palace of Westminster · Inspiring Indian Women (IIW)', 72, height - 22);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}
