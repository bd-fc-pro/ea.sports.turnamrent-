import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { auth, storage } from '../lib/firebase';
import { BLUEPRINT_LIMITS, sanitizeId } from './validation';

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024; // 15 MB input guard
const TARGET_MAX_DATA_URI_CHARS = BLUEPRINT_LIMITS.PLAYER_PHOTO_URL_MAX - 8000;
const STORAGE_UPLOAD_TIMEOUT_MS = 4500;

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

function drawPortraitToCanvas(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  mime: 'image/webp' | 'image/jpeg'
): HTMLCanvasElement {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  // Never upscale small source images; keep exact native sharpness up to targetW x targetH
  const scaleDown = Math.min(1, targetW / Math.max(1, srcW), targetH / Math.max(1, srcH));
  const outW = Math.max(240, Math.round(targetW * Math.min(1, srcW / targetW < 1 ? srcW / targetW : 1)));
  const outH = Math.max(360, Math.round(outW * (targetH / targetW)));
  const finalW = scaleDown < 1 ? targetW : Math.min(targetW, outW);
  const finalH = scaleDown < 1 ? targetH : Math.min(targetH, outH);

  const canvas = document.createElement('canvas');
  canvas.width = finalW;
  canvas.height = finalH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  const targetRatio = finalW / finalH;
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
    // Anchor upper portrait tightly so head and shoulders stay cleanly framed
    sy = Math.max(0, (srcH - sh) * 0.08);
  }

  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#11141c';
    ctx.fillRect(0, 0, finalW, finalH);
  } else {
    ctx.clearRect(0, 0, finalW, finalH);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, finalW, finalH);
  return canvas;
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

async function tryUploadToFirebaseStorage(
  blob: Blob,
  folder = 'portraits',
  entityKey?: string
): Promise<string | null> {
  if (!storage || !auth.currentUser) return null;
  try {
    const safeKey = sanitizeId(entityKey || `${auth.currentUser.uid}-${Date.now().toString(36)}`, 64);
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `bdfc-media/${folder}/${auth.currentUser.uid}/${safeKey}-${Date.now().toString(36)}.${ext}`;
    const fileRef = storageRef(storage, path);

    const uploadPromise = (async () => {
      await uploadBytes(fileRef, blob, {
        contentType: blob.type || 'image/webp',
        cacheControl: 'public,max-age=31536000,immutable',
      });
      return getDownloadURL(fileRef);
    })();

    const timeoutPromise = new Promise<null>((resolve) =>
      window.setTimeout(() => resolve(null), STORAGE_UPLOAD_TIMEOUT_MS)
    );

    const url = await Promise.race([uploadPromise, timeoutPromise]);
    if (typeof url === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(url)) {
      return url;
    }
    return null;
  } catch {
    // Graceful fallback to embedded HD WebP Data URI if Storage bucket/rules are unavailable
    return null;
  }
}

/**
 * Crops and encodes a high-definition player portrait (up to 720x1080 WebP).
 * Uploads to Firebase Storage CDN first for ultra-light Firestore documents,
 * automatically falling back to a verified HD WebP Data URI if offline/unconfigured.
 */
export async function processPlayerPortraitFile(
  file: File,
  options?: { entityKey?: string; skipCloudStorage?: boolean }
): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
    throw new Error('Please upload a PNG, JPG, or WebP image.');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Image file is too large (max 15 MB).');
  }

  const img = await loadImageElement(file);

  // 1. Try Firebase Storage CDN upload with full 720x1080 HD WebP first
  if (!options?.skipCloudStorage && storage && auth.currentUser) {
    const hdCanvas = drawPortraitToCanvas(img, 720, 1080, 'image/webp');
    const hdBlob = await canvasToBlob(hdCanvas, 'image/webp', 0.92);
    if (hdBlob && hdBlob.size > 0) {
      const cdnUrl = await tryUploadToFirebaseStorage(hdBlob, 'portraits', options?.entityKey);
      if (cdnUrl) {
        return cdnUrl;
      }
    }
  }

  // 2. Fallback: crisp compressed WebP/JPEG Data URI within Firestore size bounds
  const attempts: Array<{ w: number; h: number; mime: 'image/webp' | 'image/jpeg'; q: number }> = [
    { w: 720, h: 1080, mime: 'image/webp', q: 0.92 },
    { w: 720, h: 1080, mime: 'image/webp', q: 0.86 },
    { w: 640, h: 960, mime: 'image/webp', q: 0.86 },
    { w: 560, h: 840, mime: 'image/webp', q: 0.82 },
    { w: 640, h: 960, mime: 'image/jpeg', q: 0.86 },
    { w: 520, h: 780, mime: 'image/jpeg', q: 0.82 },
    { w: 420, h: 630, mime: 'image/jpeg', q: 0.76 },
  ];

  for (const step of attempts) {
    const canvas = drawPortraitToCanvas(img, step.w, step.h, step.mime);
    const dataUri = canvas.toDataURL(step.mime, step.q);
    if (
      dataUri.startsWith(`data:${step.mime};base64,`) &&
      dataUri.length <= TARGET_MAX_DATA_URI_CHARS
    ) {
      return dataUri;
    }
  }

  throw new Error('Compressed image exceeded size limit. Please choose a simpler image.');
}
