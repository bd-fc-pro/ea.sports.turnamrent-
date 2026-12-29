import { getClubBrandAsset } from '../data/clubBranding';
import { resolvePlayerPhotoUrl } from '../data/playerPhotoGallery';

export interface PlayerCardExportData {
  fullName: string;
  idName: string;
  ovr: number;
  starRating: number;
  price: number;
  winRate: number;
  photoUrl?: string | null;
  clubId?: string | null;
  clubShortCode?: string;
  clubAccentColor?: string;
  clubName?: string;
  isCaptain?: boolean;
}

function resolvePublicAsset(path: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${path.replace(/^\/+/, '')}`;
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    const timer = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCoverTopImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const srcRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const dstRatio = dw / Math.max(1, dh);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (srcRatio > dstRatio) {
    sw = img.naturalHeight * dstRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / dstRatio;
    // Anchor portrait near top so head and face are never clipped
    sy = Math.min(img.naturalHeight - sh, img.naturalHeight * 0.04);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawStudioSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accentColor: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const cx = x + w * 0.5;
  const baseY = y + h;
  const scale = w / 468;

  // Soft volumetric studio smoke
  const mist1 = ctx.createRadialGradient(
    cx - 50 * scale,
    y + h * 0.42,
    20,
    cx - 50 * scale,
    y + h * 0.42,
    260 * scale
  );
  mist1.addColorStop(0, 'rgba(148, 163, 184, 0.2)');
  mist1.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = mist1;
  ctx.fillRect(x, y, w, h);

  // Head & neck
  const skinGrad = ctx.createLinearGradient(cx, baseY - 760 * scale, cx, baseY - 520 * scale);
  skinGrad.addColorStop(0, '#94a3b8');
  skinGrad.addColorStop(1, '#64748b');

  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.ellipse(cx, baseY - 640 * scale, 62 * scale, 78 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair cap
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.ellipse(cx, baseY - 686 * scale, 64 * scale, 40 * scale, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Neck
  ctx.fillStyle = skinGrad;
  ctx.fillRect(cx - 28 * scale, baseY - 575 * scale, 56 * scale, 74 * scale);

  // Athletic jersey shoulders & torso
  const kitGrad = ctx.createLinearGradient(x, baseY - 520 * scale, x + w, baseY);
  kitGrad.addColorStop(0, '#182b52');
  kitGrad.addColorStop(0.55, '#0e1d3b');
  kitGrad.addColorStop(1, '#081124');

  ctx.fillStyle = kitGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 195 * scale, baseY);
  ctx.lineTo(cx - 178 * scale, baseY - 380 * scale);
  ctx.quadraticCurveTo(cx - 155 * scale, baseY - 495 * scale, cx - 42 * scale, baseY - 520 * scale);
  ctx.quadraticCurveTo(cx, baseY - 472 * scale, cx + 42 * scale, baseY - 520 * scale);
  ctx.quadraticCurveTo(cx + 155 * scale, baseY - 495 * scale, cx + 178 * scale, baseY - 380 * scale);
  ctx.lineTo(cx + 195 * scale, baseY);
  ctx.closePath();
  ctx.fill();

  // Shoulder piping
  ctx.strokeStyle = accentColor || '#29a7f3';
  ctx.lineWidth = 7 * scale;
  ctx.beginPath();
  ctx.moveTo(cx - 165 * scale, baseY - 432 * scale);
  ctx.quadraticCurveTo(cx - 110 * scale, baseY - 492 * scale, cx - 42 * scale, baseY - 515 * scale);
  ctx.moveTo(cx + 165 * scale, baseY - 432 * scale);
  ctx.quadraticCurveTo(cx + 110 * scale, baseY - 492 * scale, cx + 42 * scale, baseY - 515 * scale);
  ctx.stroke();

  // Collar trim
  ctx.strokeStyle = '#e11d48';
  ctx.lineWidth = 5 * scale;
  ctx.beginPath();
  ctx.moveTo(cx - 46 * scale, baseY - 518 * scale);
  ctx.quadraticCurveTo(cx, baseY - 462 * scale, cx + 46 * scale, baseY - 518 * scale);
  ctx.stroke();

  // Chest badge wordmark
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 italic ${Math.round(44 * scale)}px Inter, system-ui, sans-serif`;
  ctx.fillText('BD FC', cx, baseY - 310 * scale);
  ctx.fillStyle = '#38bdf8';
  ctx.font = `800 ${Math.round(22 * scale)}px Inter, system-ui, sans-serif`;
  ctx.fillText('PRO LEAGUE', cx, baseY - 262 * scale);

  ctx.restore();
}

function drawFacetedStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number
) {
  ctx.save();
  const points: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    points.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
  }

  const grad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
  grad.addColorStop(0, '#fef08a');
  grad.addColorStop(0.45, '#f59e0b');
  grad.addColorStop(1, '#d97706');

  ctx.beginPath();
  points.forEach(([px, py], idx) => {
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Faceted inner specular bevel
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(points[0][0], points[0][1]);
  ctx.lineTo(points[1][0], points[1][1]);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(points[4][0], points[4][1]);
  ctx.lineTo(points[5][0], points[5][1]);
  ctx.closePath();
  ctx.fillStyle = 'rgba(180, 83, 9, 0.28)';
  ctx.fill();

  ctx.restore();
}

function drawVectorClubBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  shortCode: string,
  accentColor: string
) {
  ctx.save();
  const cx = x + size / 2;
  const cy = y + size / 2;
  const r = size * 0.42;

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = accentColor || '#1565c0';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r - 7, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(size * 0.26)}px Inter, system-ui, sans-serif`;
  ctx.fillText((shortCode || 'FA').slice(0, 3).toUpperCase(), cx, cy + 2);
  ctx.restore();
}

function fitTextFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  baseSize: number,
  minSize: number,
  fontTemplate: (size: number) => string
): number {
  let size = baseSize;
  while (size > minSize) {
    ctx.font = fontTemplate(size);
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

/**
 * Generates and downloads an ultra-crisp 1200x1500 HD PNG matching the official
 * BD FC PRO white-and-sky-blue esports player card design with generous bottom
 * breathing space so WIN RATE sits cleanly above the overlapping nameplate.
 */
export async function downloadPlayerCardPng(data: PlayerCardExportData): Promise<void> {
  const W = 1200;
  const H = 1500;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const safeOvr = Math.max(50, Math.min(130, Math.round(data.ovr)));
  const safeStar = Math.max(0, Math.min(500, Math.round(data.starRating)));
  const safePrice = Math.max(0, Math.round(data.price));
  const safeWinRate = Math.max(0, Math.min(100, Math.round(data.winRate)));
  const displayFullName = (data.fullName || data.idName || 'PLAYER NAME').trim().toUpperCase();
  const displayIdName = (data.idName || 'Player_ID').trim();

  // Preload assets in parallel (gracefully falling back on any CORS/load miss)
  const brandAsset = data.clubId ? getClubBrandAsset(data.clubId) : null;
  const resolvedPortraitUrl = resolvePlayerPhotoUrl(data.photoUrl);
  const [portraitImg, clubLogoImg, siteLogoImg] = await Promise.all([
    resolvedPortraitUrl ? loadImageSafe(resolvedPortraitUrl) : Promise.resolve(null),
    brandAsset?.logoUrl ? loadImageSafe(brandAsset.logoUrl) : Promise.resolve(null),
    loadImageSafe(resolvePublicAsset('assets/brand/bdfc-logo-light.png')),
  ]);

  // 1. OUTER BEVELED FROST-WHITE & ICE-BLUE SHELL (1200x1500)
  ctx.save();
  roundedRectPath(ctx, 12, 12, W - 24, H - 24, 54);
  const shellGrad = ctx.createLinearGradient(0, 0, W, H);
  shellGrad.addColorStop(0, '#ffffff');
  shellGrad.addColorStop(0.55, '#f2f8fe');
  shellGrad.addColorStop(1, '#e1f0fc');
  ctx.fillStyle = shellGrad;
  ctx.fill();
  ctx.clip();

  // Subtle diagonal pale-sky sheen across outer frame
  ctx.fillStyle = 'rgba(41, 167, 243, 0.08)';
  ctx.beginPath();
  ctx.moveTo(800, 0);
  ctx.lineTo(1025, 0);
  ctx.lineTo(650, H);
  ctx.lineTo(425, H);
  ctx.closePath();
  ctx.fill();

  // Halftone cyan dot pattern in top-left & bottom-left frame margins
  ctx.fillStyle = 'rgba(41, 167, 243, 0.19)';
  for (let gx = 28; gx <= 150; gx += 17) {
    for (let gy = 28; gy <= 260; gy += 17) {
      const dist = Math.hypot(gx - 28, gy - 28);
      const dotR = Math.max(1.0, 3.8 - dist / 95);
      ctx.beginPath();
      ctx.arc(gx, gy, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (let gx = 28; gx <= 325; gx += 17) {
    for (let gy = H - 140; gy <= H - 26; gy += 17) {
      ctx.beginPath();
      ctx.arc(gx, gy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Crisp outer shell border
  roundedRectPath(ctx, 12, 12, W - 24, H - 24, 54);
  ctx.strokeStyle = '#c5e2f9';
  ctx.lineWidth = 5;
  ctx.stroke();

  // 2. ELECTRIC SKY-BLUE STRUCTURAL INNER FRAME (#29a7f3)
  const frameX = 68;
  const frameY = 68;
  const frameW = W - 136; // 1064
  const frameH = H - 136; // 1364
  const borderT = 20;

  ctx.fillStyle = data.isCaptain ? '#f59e0b' : '#29a7f3';
  ctx.fillRect(frameX, frameY, frameW, frameH);

  const innerX = frameX + borderT; // 88
  const innerY = frameY + borderT; // 88
  const innerW = frameW - borderT * 2; // 1024
  const innerH = frameH - borderT * 2; // 1324

  const leftW = Math.round(innerW * 0.575); // 589
  const rightX = innerX + leftW; // 677
  const rightW = innerW - leftW; // 435

  // 3. LEFT DARK STUDIO PORTRAIT PANEL
  const studioGrad = ctx.createLinearGradient(innerX, innerY, innerX, innerY + innerH);
  studioGrad.addColorStop(0, '#161922');
  studioGrad.addColorStop(0.5, '#0e1118');
  studioGrad.addColorStop(1, '#07090e');
  ctx.fillStyle = studioGrad;
  ctx.fillRect(innerX, innerY, leftW, innerH);

  if (portraitImg) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(innerX, innerY, leftW, innerH);
    ctx.clip();
    drawCoverTopImage(ctx, portraitImg, innerX, innerY, leftW, innerH);
    ctx.restore();
  } else {
    drawStudioSilhouette(
      ctx,
      innerX,
      innerY,
      leftW,
      innerH,
      data.clubAccentColor || '#29a7f3'
    );
  }

  // Subtle top-left official BD FC PRO brand watermark inside portrait studio
  if (siteLogoImg) {
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 14;
    ctx.drawImage(siteLogoImg, innerX + 22, innerY + 22, 86, 86);
    ctx.restore();
  }

  // Optional Captain gold chip in top-right of portrait
  if (data.isCaptain) {
    ctx.save();
    roundedRectPath(ctx, innerX + leftW - 92, innerY + 24, 70, 40, 12);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 22px Inter, system-ui, sans-serif';
    ctx.fillText('CAP', innerX + leftW - 57, innerY + 45);
    ctx.restore();
  }

  // 4. RIGHT PURE-WHITE 5-ROW DATA COLUMN WITH ZERO-OVERLAP MATH
  // Nameplate starts at y = 1236, leaving 1148px of 100% unobstructed space from y = 88..1236
  const bannerTop = 1236;
  const bannerBottom = 1392;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(rightX, innerY, rightW, innerH);

  const divH = 13;
  const r1H = 166;
  const r2H = 192;
  const r3H = 192;
  const r4H = 192;
  const r1Y = innerY; // 88
  const r2Y = r1Y + r1H + divH; // 267
  const r3Y = r2Y + r2H + divH; // 472
  const r4Y = r3Y + r3H + divH; // 677
  const r5Y = r4Y + r4H + divH; // 882 (visible space above bannerTop: 1236 - 882 = 354px!)
  const rightCenter = rightX + rightW / 2;

  // Draw the 4 vivid horizontal dividers
  ctx.fillStyle = data.isCaptain ? '#f59e0b' : '#29a7f3';
  ctx.fillRect(rightX, r1Y + r1H, rightW, divH);
  ctx.fillRect(rightX, r2Y + r2H, rightW, divH);
  ctx.fillRect(rightX, r3Y + r3H, rightW, divH);
  ctx.fillRect(rightX, r4Y + r4H, rightW, divH);

  // --- ROW 1: I'D NAME ---
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0c2d5c';
  ctx.font = '800 34px Inter, system-ui, sans-serif';
  ctx.fillText("I'D NAME", rightCenter, r1Y + 50);

  const idFontSize = fitTextFont(
    ctx,
    displayIdName,
    rightW - 36,
    46,
    26,
    (s) => `800 ${s}px Inter, system-ui, sans-serif`
  );
  ctx.fillStyle = '#0a0f1c';
  ctx.font = `800 ${idFontSize}px Inter, system-ui, sans-serif`;
  ctx.fillText(displayIdName, rightCenter, r1Y + 114);

  // --- ROW 2: OVR WITH DYNAMIC CYAN SPEED-BURST ACCENTS ---
  ctx.save();
  ctx.beginPath();
  ctx.rect(rightX, r2Y, rightW, r2H);
  ctx.clip();

  const leftBurst = ctx.createLinearGradient(rightX, r2Y + r2H, rightX + 130, r2Y + 78);
  leftBurst.addColorStop(0, 'rgba(34, 211, 238, 0.55)');
  leftBurst.addColorStop(1, 'rgba(41, 167, 243, 0)');
  ctx.fillStyle = leftBurst;
  ctx.beginPath();
  ctx.moveTo(rightX, r2Y + r2H);
  ctx.lineTo(rightX, r2Y + 96);
  ctx.lineTo(rightX + 124, r2Y + 112);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(41, 167, 243, 0.55)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(rightX, r2Y + r2H - 16);
  ctx.lineTo(rightX + 98, r2Y + 118);
  ctx.moveTo(rightX, r2Y + 130);
  ctx.lineTo(rightX + 82, r2Y + 125);
  ctx.stroke();

  const rightBurst = ctx.createLinearGradient(
    rightX + rightW,
    r2Y + 26,
    rightX + rightW - 130,
    r2Y + 126
  );
  rightBurst.addColorStop(0, 'rgba(34, 211, 238, 0.55)');
  rightBurst.addColorStop(1, 'rgba(41, 167, 243, 0)');
  ctx.fillStyle = rightBurst;
  ctx.beginPath();
  ctx.moveTo(rightX + rightW, r2Y + 30);
  ctx.lineTo(rightX + rightW, r2Y + 134);
  ctx.lineTo(rightX + rightW - 120, r2Y + 108);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(41, 167, 243, 0.55)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(rightX + rightW, r2Y + 52);
  ctx.lineTo(rightX + rightW - 92, r2Y + 104);
  ctx.moveTo(rightX + rightW, r2Y + 142);
  ctx.lineTo(rightX + rightW - 76, r2Y + 140);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#0a0f1c';
  ctx.font = '800 38px Inter, system-ui, sans-serif';
  ctx.fillText('OVR', rightCenter, r2Y + 48);

  ctx.fillStyle = '#18ad49';
  ctx.font = '900 100px Inter, system-ui, sans-serif';
  ctx.fillText(String(safeOvr), rightCenter, r2Y + 128);

  // --- ROW 3: STAR ---
  ctx.fillStyle = '#0a0f1c';
  ctx.font = '800 38px Inter, system-ui, sans-serif';
  ctx.fillText('STAR', rightCenter, r3Y + 48);

  const starText = String(safeStar);
  ctx.font = '900 80px Inter, system-ui, sans-serif';
  const starNumW = ctx.measureText(starText).width;
  const starIconR = 42;
  const starGap = 20;
  const starTotalW = starNumW + starGap + starIconR * 1.9;
  const starStartX = rightCenter - starTotalW / 2;

  const starTextGrad = ctx.createLinearGradient(0, r3Y + 90, 0, r3Y + 165);
  starTextGrad.addColorStop(0, '#f59e0b');
  starTextGrad.addColorStop(1, '#ea580c');
  ctx.fillStyle = starTextGrad;
  ctx.textAlign = 'left';
  ctx.fillText(starText, starStartX, r3Y + 126);

  drawFacetedStar(
    ctx,
    starStartX + starNumW + starGap + starIconR * 0.9,
    r3Y + 122,
    starIconR,
    starIconR * 0.44
  );

  // --- ROW 4: PRICE ---
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0a0f1c';
  ctx.font = '800 38px Inter, system-ui, sans-serif';
  ctx.fillText('PRICE', rightCenter, r4Y + 48);

  const priceLabel = `${safePrice.toLocaleString()} ৳`;
  const priceFontSize = fitTextFont(
    ctx,
    priceLabel,
    rightW - 32,
    70,
    40,
    (s) => `900 ${s}px Inter, system-ui, sans-serif`
  );
  ctx.fillStyle = '#0f9b8e';
  ctx.font = `900 ${priceFontSize}px Inter, system-ui, sans-serif`;
  ctx.fillText(priceLabel, rightCenter, r4Y + 126);

  // --- ROW 5: WIN RATE DOUBLE-RING RADIAL GAUGE (100% ABOVE NAMEPLATE) ---
  ctx.fillStyle = '#0a0f1c';
  ctx.font = '800 36px Inter, system-ui, sans-serif';
  ctx.fillText('WIN RATE', rightCenter, r5Y + 48);

  const gaugeCx = rightCenter;
  const gaugeCy = r5Y + 190; // 1072 -> bottom of outer ring (1072 + 88 = 1160) sits 76px above bannerTop (1236)!
  const innerR = 72;
  const outerR = 88;
  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + (safeWinRate / 100) * Math.PI * 2;

  // Outer thin accent ring
  ctx.beginPath();
  ctx.arc(gaugeCx, gaugeCy, outerR, startAngle + 0.18, endAngle + 0.35);
  ctx.strokeStyle = 'rgba(41, 167, 243, 0.72)';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Main light grey track
  ctx.beginPath();
  ctx.arc(gaugeCx, gaugeCy, innerR, 0, Math.PI * 2);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 16;
  ctx.stroke();

  // Progress arc
  const ringGrad = ctx.createLinearGradient(
    gaugeCx - innerR,
    gaugeCy - innerR,
    gaugeCx + innerR,
    gaugeCy + innerR
  );
  ringGrad.addColorStop(0, '#4cc3ff');
  ringGrad.addColorStop(0.55, '#29a7f3');
  ringGrad.addColorStop(1, '#0284c7');

  ctx.beginPath();
  ctx.arc(gaugeCx, gaugeCy, innerR, startAngle, endAngle);
  ctx.strokeStyle = ringGrad;
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Center percentage
  ctx.fillStyle = '#0c2d5c';
  ctx.font = '900 44px Inter, system-ui, sans-serif';
  ctx.fillText(`${safeWinRate}%`, gaugeCx, gaugeCy + 2);

  // 5. BOTTOM OVERLAPPING PRO NAMEPLATE RIBBON
  const bannerLeft = 214;
  const bannerRight = 1166;
  const chamfer = 40;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;

  ctx.beginPath();
  ctx.moveTo(bannerLeft, bannerTop);
  ctx.lineTo(bannerRight, bannerTop);
  ctx.lineTo(bannerRight, bannerBottom - chamfer);
  ctx.lineTo(bannerRight - chamfer, bannerBottom);
  ctx.lineTo(bannerLeft, bannerBottom);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  // Crisp subtle banner border
  ctx.beginPath();
  ctx.moveTo(bannerLeft, bannerTop);
  ctx.lineTo(bannerRight, bannerTop);
  ctx.lineTo(bannerRight, bannerBottom - chamfer);
  ctx.lineTo(bannerRight - chamfer, bannerBottom);
  ctx.lineTo(bannerLeft, bannerBottom);
  ctx.closePath();
  ctx.strokeStyle = '#d4e8fa';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Top-left sky-blue angled accent bar on nameplate
  ctx.fillStyle = '#5cc4ff';
  ctx.beginPath();
  ctx.moveTo(bannerLeft + 12, bannerTop);
  ctx.lineTo(bannerLeft + 335, bannerTop);
  ctx.lineTo(bannerLeft + 316, bannerTop + 14);
  ctx.lineTo(bannerLeft + 12, bannerTop + 14);
  ctx.closePath();
  ctx.fill();

  // Bottom-right vivid sky-blue geometric underline trim
  ctx.fillStyle = data.isCaptain ? '#f59e0b' : '#29a7f3';
  ctx.beginPath();
  ctx.moveTo(bannerRight - 360, bannerBottom - 15);
  ctx.lineTo(bannerRight - 26, bannerBottom - 15);
  ctx.lineTo(bannerRight - chamfer, bannerBottom);
  ctx.lineTo(bannerRight - 378, bannerBottom);
  ctx.closePath();
  ctx.fill();

  // Player Full Name in Bold Italic Royal Blue
  const nameAreaLeft = 284;
  const nameAreaMaxW = bannerRight - nameAreaLeft - 44;
  const nameFontSize = fitTextFont(
    ctx,
    displayFullName,
    nameAreaMaxW,
    66,
    34,
    (s) => `900 italic ${s}px Inter, system-ui, sans-serif`
  );
  ctx.fillStyle = '#1469c4';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `900 italic ${nameFontSize}px Inter, system-ui, sans-serif`;
  ctx.fillText(displayFullName, nameAreaLeft, (bannerTop + bannerBottom) / 2 + 2);

  // 6. FLOATING WHITE ROUNDED-SQUARE CLUB CREST SHIELD
  const badgeX = 44;
  const badgeY = 1208;
  const badgeSize = 204;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.24)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  roundedRectPath(ctx, badgeX, badgeY, badgeSize, badgeSize, 30);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  roundedRectPath(ctx, badgeX, badgeY, badgeSize, badgeSize, 30);
  ctx.strokeStyle = '#dcebfa';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  if (clubLogoImg) {
    const pad = 22;
    const maxS = badgeSize - pad * 2;
    const ratio = Math.min(maxS / clubLogoImg.naturalWidth, maxS / clubLogoImg.naturalHeight);
    const drawW = clubLogoImg.naturalWidth * ratio;
    const drawH = clubLogoImg.naturalHeight * ratio;
    ctx.drawImage(
      clubLogoImg,
      badgeX + (badgeSize - drawW) / 2,
      badgeY + (badgeSize - drawH) / 2,
      drawW,
      drawH
    );
  } else {
    drawVectorClubBadge(
      ctx,
      badgeX,
      badgeY,
      badgeSize,
      data.clubShortCode || 'FA',
      data.clubAccentColor || '#1469c4'
    );
  }

  // Export clean high-res PNG blob and trigger browser download
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 1.0)
  );
  if (!blob) {
    throw new Error('Could not generate PNG image.');
  }

  const safeFileBase =
    (data.fullName || data.idName || 'player')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'player';

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = `${safeFileBase}_BDFC_Card.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}
