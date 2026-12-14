import { BLUEPRINT_LIMITS } from './validation';

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
const MAX_RAW_FILE_BYTES = 12 * 1024 * 1024; // 12 MB input guard
const TARGET_MAX_DATA_URI_CHARS = BLUEPRINT_LIMITS.PLAYER_PHOTO_URL_MAX - 5000;

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode selected image file.'));
    };
    img.src = objectUrl;
  });
}

function renderPortraitCanvas(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  mime: 'image/webp' | 'image/jpeg',
  quality: number
): string {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const targetRatio = targetW / targetH;
  const srcRatio = srcW / srcH;

  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (srcRatio > targetRatio) {
    sw = srcH * targetRatio;
    sx = (srcW - sw) / 2;
  } else {
    sh = srcW / targetRatio;
    // Keep upper portion (head & jersey shoulders) anchored near top
    sy = Math.max(0, (srcH - sh) * 0.16);
  }

  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, targetW, targetH);
  } else {
    ctx.clearRect(0, 0, targetW, targetH);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  return canvas.toDataURL(mime, quality);
}

/**
 * Compresses and crops a player portrait image client-side into a lightweight
 * WebP/JPEG data URI (< 60 KB) safe for instant local & Firestore sync.
 */
export async function processPlayerPortraitFile(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
    throw new Error('Please upload a PNG, JPG, or WebP image.');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Image file is too large (max 12 MB).');
  }

  const img = await loadImageElement(file);
  const attempts: Array<{ w: number; h: number; mime: 'image/webp' | 'image/jpeg'; q: number }> = [
    { w: 300, h: 360, mime: 'image/webp', q: 0.82 },
    { w: 280, h: 336, mime: 'image/webp', q: 0.72 },
    { w: 240, h: 288, mime: 'image/webp', q: 0.64 },
    { w: 240, h: 288, mime: 'image/jpeg', q: 0.72 },
    { w: 200, h: 240, mime: 'image/jpeg', q: 0.62 },
  ];

  for (const step of attempts) {
    const dataUri = renderPortraitCanvas(img, step.w, step.h, step.mime, step.q);
    if (
      dataUri.startsWith(`data:${step.mime};base64,`) &&
      dataUri.length <= TARGET_MAX_DATA_URI_CHARS
    ) {
      return dataUri;
    }
  }

  throw new Error('Compressed image exceeded size limit. Please choose a simpler image.');
}
