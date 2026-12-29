import { Club, Player } from '../types/league';
import { GroupStandingRow, TournamentAwardsSummary } from '../types/tournament';
import { formatMoney } from './leagueEngine';

function triggerCanvasPngDownload(canvas: HTMLCanvasElement, filename: string): void {
  const safeName =
    filename
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'bdfc-pro-graphic';
  const link = document.createElement('a');
  link.download = `${safeName}.png`;
  link.href = canvas.toDataURL('image/png', 1.0);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function drawRoundedRect(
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

function drawStudioBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  accentA = '#38bdf8',
  accentB = '#f97316'
) {
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#070b14');
  bg.addColorStop(0.5, '#0f172a');
  bg.addColorStop(1, '#090d18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Dual stadium floodlight glows
  const glowA = ctx.createRadialGradient(w * 0.18, h * 0.18, 20, w * 0.18, h * 0.18, w * 0.65);
  glowA.addColorStop(0, `${accentA}38`);
  glowA.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glowA;
  ctx.fillRect(0, 0, w, h);

  const glowB = ctx.createRadialGradient(w * 0.85, h * 0.82, 20, w * 0.85, h * 0.82, w * 0.65);
  glowB.addColorStop(0, `${accentB}33`);
  glowB.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glowB;
  ctx.fillRect(0, 0, w, h);

  // Subtle diagonal broadcast lines
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 2;
  for (let x = -h; x < w + h; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + h * 0.35, h);
    ctx.stroke();
  }
  ctx.restore();

  // Outer frame border
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 28, 28, w - 56, h - 56, 36);
  ctx.stroke();
}

function drawBroadcastHeader(
  ctx: CanvasRenderingContext2D,
  w: number,
  kicker: string,
  title: string
) {
  ctx.fillStyle = '#38bdf8';
  ctx.font = '800 24px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(kicker.toUpperCase(), w / 2, 108);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px Inter, system-ui, sans-serif';
  ctx.fillText(title.toUpperCase(), w / 2, 174);

  // Accent divider
  const lineGrad = ctx.createLinearGradient(w * 0.25, 0, w * 0.75, 0);
  lineGrad.addColorStop(0, 'rgba(56,189,248,0)');
  lineGrad.addColorStop(0.5, '#38bdf8');
  lineGrad.addColorStop(1, 'rgba(56,189,248,0)');
  ctx.fillStyle = lineGrad;
  ctx.fillRect(w * 0.22, 198, w * 0.56, 4);
}

function drawBroadcastFooter(ctx: CanvasRenderingContext2D, w: number, h: number, note: string) {
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  drawRoundedRect(ctx, 72, h - 124, w - 144, 62, 18);
  ctx.fill();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 20px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('BD FC PRO · OFFICIAL ARENA BROADCAST', 102, h - 86);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '800 20px Inter, system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(note.toUpperCase(), w - 102, h - 86);
}

function drawClubBadgeCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  shortCode: string,
  accentColor: string
) {
  ctx.save();
  const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  grad.addColorStop(0, accentColor);
  grad.addColorStop(1, '#0f172a');

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(r * 0.62)}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(shortCode.toUpperCase().slice(0, 4), cx, cy + 2);
  ctx.restore();
}

export function downloadMatchdayPosterPng(params: {
  competition: string;
  stageLabel: string;
  matchCode: string;
  homeName: string;
  homeShort: string;
  homeColor: string;
  homeOvr?: number | null;
  awayName: string;
  awayShort: string;
  awayColor: string;
  awayOvr?: number | null;
}): void {
  const w = 1200;
  const h = 1500;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  drawStudioBackdrop(ctx, w, h, params.homeColor || '#38bdf8', params.awayColor || '#f97316');
  drawBroadcastHeader(ctx, w, params.competition, 'MATCHDAY SHOWDOWN');

  // Stage & Match Code pill block
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  drawRoundedRect(ctx, 290, 236, 620, 62, 18);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '800 24px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${params.stageLabel.toUpperCase()}  ·  ID ${params.matchCode}`, w / 2, 276);

  // Home Club panel
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  drawRoundedRect(ctx, 90, 360, 460, 640, 36);
  ctx.fill();
  ctx.strokeStyle = `${params.homeColor}80`;
  ctx.lineWidth = 3;
  ctx.stroke();
  drawClubBadgeCircle(ctx, 320, 560, 122, params.homeShort, params.homeColor);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(params.homeName.slice(0, 18).toUpperCase(), 320, 765);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 24px Inter, system-ui, sans-serif';
  ctx.fillText(`HOME CLUB · AVG OVR ${params.homeOvr || 110}`, 320, 822);

  // Away Club panel
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  drawRoundedRect(ctx, 650, 360, 460, 640, 36);
  ctx.fill();
  ctx.strokeStyle = `${params.awayColor}80`;
  ctx.lineWidth = 3;
  ctx.stroke();
  drawClubBadgeCircle(ctx, 880, 560, 122, params.awayShort, params.awayColor);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(params.awayName.slice(0, 18).toUpperCase(), 880, 765);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 24px Inter, system-ui, sans-serif';
  ctx.fillText(`AWAY CLUB · AVG OVR ${params.awayOvr || 110}`, 880, 822);

  // Center VS medallion
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(w / 2, 660, 64, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#38bdf8';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VS', w / 2, 663);
  ctx.textBaseline = 'alphabetic';

  // Bottom callout
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 30px Inter, system-ui, sans-serif';
  ctx.fillText('OFFICIAL 2-LEG CLUB-VS-CLUB FIXTURE', w / 2, 1140);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 24px Inter, system-ui, sans-serif';
  ctx.fillText('Track live leg scores, goalscorers & standings on BD FC PRO Arena', w / 2, 1192);

  drawBroadcastFooter(ctx, w, h, `${params.homeShort} VS ${params.awayShort}`);
  triggerCanvasPngDownload(canvas, `matchday-${params.homeShort}-vs-${params.awayShort}`);
}

export function downloadMatchResultPosterPng(params: {
  competition: string;
  stageLabel: string;
  matchCode: string;
  homeName: string;
  homeShort: string;
  homeColor: string;
  homeScore: number;
  awayName: string;
  awayShort: string;
  awayColor: string;
  awayScore: number;
  subtitle?: string;
}): void {
  const w = 1200;
  const h = 1500;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  drawStudioBackdrop(ctx, w, h, params.homeColor || '#10b981', params.awayColor || '#6366f1');
  drawBroadcastHeader(ctx, w, params.competition, 'FULL-TIME RESULT');

  ctx.fillStyle = 'rgba(16,185,129,0.16)';
  drawRoundedRect(ctx, 320, 236, 560, 58, 16);
  ctx.fill();
  ctx.fillStyle = '#6ee7b7';
  ctx.font = '800 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${params.stageLabel.toUpperCase()}  ·  FINAL VERIFIED`, w / 2, 273);

  // Giant scoreboard card
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  drawRoundedRect(ctx, 84, 370, w - 168, 560, 40);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 3;
  ctx.stroke();

  drawClubBadgeCircle(ctx, 270, 575, 108, params.homeShort, params.homeColor);
  drawClubBadgeCircle(ctx, 930, 575, 108, params.awayShort, params.awayColor);

  // Score numbers
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 132px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${params.homeScore}  -  ${params.awayScore}`, w / 2, 580);
  ctx.textBaseline = 'alphabetic';

  // Club names
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 32px Inter, system-ui, sans-serif';
  ctx.fillText(params.homeName.slice(0, 18).toUpperCase(), 270, 758);
  ctx.fillText(params.awayName.slice(0, 18).toUpperCase(), 930, 758);

  // Winner banner
  const winnerLabel =
    params.homeScore > params.awayScore
      ? `${params.homeName.toUpperCase()} WIN!`
      : params.awayScore > params.homeScore
      ? `${params.awayName.toUpperCase()} WIN!`
      : 'HONORS EVEN · DRAW';

  ctx.fillStyle = '#fbbf24';
  ctx.font = '900 40px Inter, system-ui, sans-serif';
  ctx.fillText(winnerLabel, w / 2, 1045);

  if (params.subtitle) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 24px Inter, system-ui, sans-serif';
    ctx.fillText(params.subtitle, w / 2, 1110);
  }

  drawBroadcastFooter(ctx, w, h, `MATCH ${params.matchCode}`);
  triggerCanvasPngDownload(
    canvas,
    `result-${params.homeShort}-${params.homeScore}-${params.awayScore}-${params.awayShort}`
  );
}

async function loadCorsImageSafe(url: string, timeoutMs = 1800): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (img: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(img);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      try {
        // Verify canvas won't be tainted before returning
        const testCanvas = document.createElement('canvas');
        testCanvas.width = 4;
        testCanvas.height = 4;
        const testCtx = testCanvas.getContext('2d');
        if (!testCtx) {
          finish(null);
          return;
        }
        testCtx.drawImage(img, 0, 0, 4, 4);
        testCanvas.toDataURL('image/png');
        finish(img);
      } catch {
        finish(null);
      }
    };
    img.onerror = () => finish(null);
    img.src = url;
  });
}

function fitTextWithEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function drawCrestTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  shortCode: string,
  accentColor: string,
  logoImg: HTMLImageElement | null
) {
  ctx.save();
  if (logoImg) {
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, x, y, size, size, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const pad = 6;
    const maxDim = size - pad * 2;
    const ratio = Math.min(maxDim / logoImg.naturalWidth, maxDim / logoImg.naturalHeight);
    const drawW = logoImg.naturalWidth * ratio;
    const drawH = logoImg.naturalHeight * ratio;
    ctx.drawImage(
      logoImg,
      x + (size - drawW) / 2,
      y + (size - drawH) / 2,
      drawW,
      drawH
    );
  } else {
    const grad = ctx.createLinearGradient(x, y, x + size, y + size);
    grad.addColorStop(0, accentColor || '#38bdf8');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    drawRoundedRect(ctx, x, y, size, size, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.32)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 18px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(shortCode.toUpperCase().slice(0, 3), x + size / 2, y + size / 2 + 1);
  }
  ctx.restore();
}

export async function downloadGroupStandingsPng(params: {
  tournamentTitle: string;
  groupName: string;
  rows: GroupStandingRow[];
  clubMeta?: Record<string, { shortCode: string; accentColor: string; logoUrl?: string }>;
}): Promise<void> {
  const visibleRows = params.rows.slice(0, 8);
  const w = 1200;
  const tableX = 64;
  const tableW = w - tableX * 2; // 1072px
  const headerH = 68;
  const rowH = 114;
  const tableY = 304;
  const tableH = headerH + Math.max(visibleRows.length, 1) * rowH + 24;
  const summaryY = tableY + tableH + 26;
  const summaryH = 74;
  const h = summaryY + summaryH + 156;

  // Render at 2x resolution for razor-sharp retina PNG export
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(scale, scale);

  // Preload club crests safely in parallel (CORS-verified with instant fallback)
  const logoMap = new Map<string, HTMLImageElement | null>();
  await Promise.all(
    visibleRows.map(async (row) => {
      const logoUrl = params.clubMeta?.[row.clubId]?.logoUrl;
      if (!logoUrl) {
        logoMap.set(row.clubId, null);
        return;
      }
      const img = await loadCorsImageSafe(logoUrl);
      logoMap.set(row.clubId, img);
    })
  );

  // Studio midnight backdrop + accent glows
  drawStudioBackdrop(ctx, w, h, '#38bdf8', '#6366f1');

  // Subtle top spotlight beam
  const topBeam = ctx.createRadialGradient(w / 2, 0, 10, w / 2, 0, 540);
  topBeam.addColorStop(0, 'rgba(56,189,248,0.22)');
  topBeam.addColorStop(1, 'rgba(56,189,248,0)');
  ctx.fillStyle = topBeam;
  ctx.fillRect(0, 0, w, 460);

  // Tournament kicker pill
  const kickerText = params.tournamentTitle.toUpperCase();
  ctx.font = '800 20px Inter, system-ui, sans-serif';
  const kickerFitted = fitTextWithEllipsis(ctx, kickerText, w - 220);
  const kickerW = Math.min(w - 160, Math.max(320, ctx.measureText(kickerFitted).width + 56));
  ctx.fillStyle = 'rgba(56,189,248,0.12)';
  drawRoundedRect(ctx, (w - kickerW) / 2, 66, kickerW, 44, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(56,189,248,0.38)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#7dd3fc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(kickerFitted, w / 2, 89);

  // Bold Broadcast Title: GROUP X STANDINGS
  ctx.textBaseline = 'alphabetic';
  ctx.font = 'italic 900 62px Inter, system-ui, sans-serif';
  const groupPrefix = `GROUP ${params.groupName.toUpperCase()} `;
  const suffix = 'STANDINGS';
  const totalTitleW = ctx.measureText(groupPrefix).width + ctx.measureText(suffix).width;
  const titleStartX = (w - totalTitleW) / 2;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(groupPrefix, titleStartX, 186);

  const suffixGrad = ctx.createLinearGradient(
    titleStartX + ctx.measureText(groupPrefix).width,
    136,
    titleStartX + totalTitleW,
    190
  );
  suffixGrad.addColorStop(0, '#38bdf8');
  suffixGrad.addColorStop(1, '#818cf8');
  ctx.fillStyle = suffixGrad;
  ctx.fillText(suffix, titleStartX + ctx.measureText(groupPrefix).width, 186);

  // Subtle accent divider bar
  const lineGrad = ctx.createLinearGradient(w * 0.22, 0, w * 0.78, 0);
  lineGrad.addColorStop(0, 'rgba(56,189,248,0)');
  lineGrad.addColorStop(0.5, '#38bdf8');
  lineGrad.addColorStop(1, 'rgba(56,189,248,0)');
  ctx.fillStyle = lineGrad;
  ctx.fillRect(w * 0.22, 206, w * 0.56, 4);

  // Subtitle stats bar under divider
  const totalGoals = visibleRows.reduce((sum, r) => sum + (r.gf || 0), 0);
  const totalPlayed = Math.round(visibleRows.reduce((sum, r) => sum + (r.played || 0), 0) / 2);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 20px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `${visibleRows.length} CLUBS  ·  ${totalPlayed} PLAYER MATCHES  ·  ${totalGoals} NET GOALS`,
    w / 2,
    252
  );

  // Table Container Card
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = 'rgba(12, 19, 36, 0.9)';
  drawRoundedRect(ctx, tableX, tableY, tableW, tableH, 30);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, tableX, tableY, tableW, tableH, 30);
  ctx.stroke();

  // Header strip inside table
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  drawRoundedRect(ctx, tableX + 2, tableY + 2, tableW - 4, headerH - 2, 28);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(tableX + 20, tableY + headerH);
  ctx.lineTo(tableX + tableW - 20, tableY + headerH);
  ctx.stroke();

  // Fixed, generously spaced column coordinates (ZERO overlap possible)
  const colRankX = tableX + 52;       // Center
  const colCrestX = tableX + 96;      // Left edge of 54x54 crest
  const colClubX = tableX + 168;      // Left edge of club name (max 330px -> ends at 498)
  const colPX = tableX + 558;         // Center
  const colWX = tableX + 634;         // Center (+76px)
  const colDX = tableX + 710;         // Center (+76px)
  const colLX = tableX + 786;         // Center (+76px)
  const colGDX = tableX + 878;        // Center (+92px)
  const colPTSX = tableX + 992;       // Center (+114px from GD, inside 92px pill)

  // Column headers
  ctx.textBaseline = 'middle';
  const headerTextY = tableY + headerH / 2 + 1;
  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 20px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('#', colRankX, headerTextY);
  ctx.textAlign = 'left';
  ctx.fillText('CLUB', colCrestX, headerTextY);

  ctx.textAlign = 'center';
  ctx.fillText('P', colPX, headerTextY);
  ctx.fillText('W', colWX, headerTextY);
  ctx.fillText('D', colDX, headerTextY);
  ctx.fillText('L', colLX, headerTextY);
  ctx.fillText('GD', colGDX, headerTextY);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '900 21px Inter, system-ui, sans-serif';
  ctx.fillText('PTS', colPTSX, headerTextY);

  // Table rows
  visibleRows.forEach((row, idx) => {
    const rowTop = tableY + headerH + 10 + idx * rowH;
    const cardH = rowH - 16;
    const centerY = rowTop + cardH / 2;
    const isLeader = idx === 0;
    const isQualifying = idx < 2;

    // Row card background
    if (isLeader) {
      const rowGrad = ctx.createLinearGradient(tableX + 18, rowTop, tableX + tableW - 18, rowTop);
      rowGrad.addColorStop(0, 'rgba(251,191,36,0.16)');
      rowGrad.addColorStop(0.55, 'rgba(56,189,248,0.12)');
      rowGrad.addColorStop(1, 'rgba(56,189,248,0.06)');
      ctx.fillStyle = rowGrad;
    } else if (isQualifying) {
      const rowGrad = ctx.createLinearGradient(tableX + 18, rowTop, tableX + tableW - 18, rowTop);
      rowGrad.addColorStop(0, 'rgba(56,189,248,0.14)');
      rowGrad.addColorStop(1, 'rgba(99,102,241,0.06)');
      ctx.fillStyle = rowGrad;
    } else {
      ctx.fillStyle = idx % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.022)';
    }

    drawRoundedRect(ctx, tableX + 18, rowTop, tableW - 36, cardH, 20);
    ctx.fill();

    ctx.strokeStyle = isLeader
      ? 'rgba(251,191,36,0.34)'
      : isQualifying
      ? 'rgba(56,189,248,0.28)'
      : 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Left qualification indicator stripe
    if (isQualifying) {
      ctx.fillStyle = isLeader ? '#fbbf24' : '#38bdf8';
      drawRoundedRect(ctx, tableX + 18, rowTop + 18, 6, cardH - 36, 3);
      ctx.fill();
    }

    // Rank number
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isLeader ? '#fbbf24' : isQualifying ? '#38bdf8' : '#64748b';
    ctx.font = '900 28px Inter, system-ui, sans-serif';
    ctx.fillText(String(idx + 1).padStart(2, '0'), colRankX, centerY + 1);

    // Club crest badge
    const meta = params.clubMeta?.[row.clubId];
    const fallbackShort =
      meta?.shortCode ||
      row.inGameName
        .replace(/[^A-Za-z0-9]/g, '')
        .slice(0, 3)
        .toUpperCase() ||
      'CLB';
    drawCrestTile(
      ctx,
      colCrestX,
      centerY - 27,
      54,
      fallbackShort,
      meta?.accentColor || (isLeader ? '#fbbf24' : '#38bdf8'),
      logoMap.get(row.clubId) ?? null
    );

    // Club name + subtle GF/GA sub-caption
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 27px Inter, system-ui, sans-serif';
    const clubLabel = fitTextWithEllipsis(ctx, row.inGameName.toUpperCase(), 340);
    ctx.fillText(clubLabel, colClubX, centerY - 9);

    ctx.fillStyle = isQualifying ? '#93c5fd' : '#64748b';
    ctx.font = '700 15px Inter, system-ui, sans-serif';
    ctx.fillText(
      `GF ${row.gf}  ·  GA ${row.ga}${isQualifying ? '  ·  QUALIFIED ZONE' : ''}`,
      colClubX,
      centerY + 18
    );

    // Stat columns — strictly center-aligned
    ctx.textAlign = 'center';
    ctx.font = '700 26px Inter, system-ui, sans-serif';

    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(String(row.played), colPX, centerY + 1);

    ctx.fillStyle = '#34d399';
    ctx.font = '800 26px Inter, system-ui, sans-serif';
    ctx.fillText(String(row.won), colWX, centerY + 1);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 26px Inter, system-ui, sans-serif';
    ctx.fillText(String(row.drawn), colDX, centerY + 1);

    ctx.fillStyle = '#fb7185';
    ctx.fillText(String(row.lost), colLX, centerY + 1);

    // Goal Difference
    const gdLabel = row.gd > 0 ? `+${row.gd}` : String(row.gd);
    ctx.fillStyle = row.gd > 0 ? '#34d399' : row.gd < 0 ? '#fb7185' : '#94a3b8';
    ctx.font = '800 26px Inter, system-ui, sans-serif';
    ctx.fillText(gdLabel, colGDX, centerY + 1);

    // Dedicated PTS pill badge (zero collision with GD)
    const pillW = 88;
    const pillH = 54;
    const pillX = colPTSX - pillW / 2;
    const pillY = centerY - pillH / 2;

    if (isLeader) {
      const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
      pillGrad.addColorStop(0, '#f59e0b');
      pillGrad.addColorStop(1, '#fbbf24');
      ctx.fillStyle = pillGrad;
    } else if (isQualifying) {
      const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
      pillGrad.addColorStop(0, '#0284c7');
      pillGrad.addColorStop(1, '#38bdf8');
      ctx.fillStyle = pillGrad;
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
    }
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 16);
    ctx.fill();

    if (!isQualifying) {
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.fillStyle = isLeader ? '#0f172a' : '#ffffff';
    ctx.font = '900 30px Inter, system-ui, sans-serif';
    ctx.fillText(String(row.points), colPTSX, centerY + 2);
  });

  // Qualification Legend & Group Leader Strip
  ctx.fillStyle = 'rgba(56,189,248,0.08)';
  drawRoundedRect(ctx, tableX, summaryY, tableW, summaryH, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(56,189,248,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const summaryMidY = summaryY + summaryH / 2;
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(tableX + 34, summaryMidY, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e0f2fe';
  ctx.font = '800 20px Inter, system-ui, sans-serif';
  ctx.fillText('TOP 2 CLUBS QUALIFY FOR KNOCKOUT STAGE', tableX + 54, summaryMidY + 1);

  if (visibleRows[0]) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 20px Inter, system-ui, sans-serif';
    const leaderStr = fitTextWithEllipsis(
      ctx,
      `LEADER: ${visibleRows[0].inGameName.toUpperCase()} (${visibleRows[0].points} PTS)`,
      420
    );
    ctx.fillText(leaderStr, tableX + tableW - 28, summaryMidY + 1);
  }

  ctx.textBaseline = 'alphabetic';
  drawBroadcastFooter(ctx, w, h, `GROUP ${params.groupName}`);
  triggerCanvasPngDownload(canvas, `group-${params.groupName}-standings`);
}

export function downloadChampionAwardsPosterPng(params: {
  tournamentTitle: string;
  seasonLabel: string;
  championName: string;
  championShort: string;
  championColor: string;
  prizePool?: string;
  awards: TournamentAwardsSummary;
}): void {
  const w = 1200;
  const h = 1500;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  drawStudioBackdrop(ctx, w, h, '#fbbf24', params.championColor || '#f97316');
  drawBroadcastHeader(ctx, w, `${params.seasonLabel} · OFFICIAL HONORS`, params.tournamentTitle);

  // Champion spotlight
  ctx.fillStyle = 'rgba(251,191,36,0.12)';
  drawRoundedRect(ctx, 110, 260, w - 220, 440, 40);
  ctx.fill();
  ctx.strokeStyle = 'rgba(251,191,36,0.5)';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#fbbf24';
  ctx.font = '900 26px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TOURNAMENT CHAMPIONS', w / 2, 326);

  drawClubBadgeCircle(ctx, w / 2, 466, 98, params.championShort, params.championColor);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px Inter, system-ui, sans-serif';
  ctx.fillText(params.championName.toUpperCase(), w / 2, 632);

  if (params.prizePool) {
    ctx.fillStyle = '#fde68a';
    ctx.font = '800 24px Inter, system-ui, sans-serif';
    ctx.fillText(`PRIZE POOL: ${params.prizePool}`, w / 2, 676);
  }

  // Awards grid (3 cards)
  const awardCards = [
    {
      label: 'GOLDEN BOOT',
      accent: '#f97316',
      name: params.awards.goldenBoot?.playerName || 'TBD',
      sub: params.awards.goldenBoot
        ? `${params.awards.goldenBoot.gf} Goals · ${params.awards.goldenBoot.clubName}`
        : 'Pending',
    },
    {
      label: 'TOURNAMENT MVP',
      accent: '#38bdf8',
      name: params.awards.mvp?.playerName || 'TBD',
      sub: params.awards.mvp
        ? `${params.awards.mvp.points} Pts · ${params.awards.mvp.won}W (${params.awards.mvp.gf}G)`
        : 'Pending',
    },
    {
      label: 'BEST WIN RATE',
      accent: '#10b981',
      name: params.awards.bestWinRate?.playerName || 'TBD',
      sub: params.awards.bestWinRate
        ? `${params.awards.bestWinRate.winRate}% Win Rate · ${params.awards.bestWinRate.played} Legs`
        : 'Pending',
    },
  ];

  awardCards.forEach((card, idx) => {
    const y = 748 + idx * 184;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    drawRoundedRect(ctx, 110, y, w - 220, 156, 26);
    ctx.fill();
    ctx.fillStyle = card.accent;
    drawRoundedRect(ctx, 110, y + 24, 10, 108, 5);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = card.accent;
    ctx.font = '900 22px Inter, system-ui, sans-serif';
    ctx.fillText(card.label, 154, y + 54);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 38px Inter, system-ui, sans-serif';
    ctx.fillText(card.name.slice(0, 26).toUpperCase(), 154, y + 102);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 22px Inter, system-ui, sans-serif';
    ctx.fillText(card.sub, 154, y + 136);
  });

  drawBroadcastFooter(ctx, w, h, 'OFFICIAL CHAMPIONSHIP ARCHIVE');
  triggerCanvasPngDownload(canvas, `champion-${params.championShort}-${params.tournamentTitle}`);
}

export function downloadClubSquadSheetPng(params: {
  club: Club;
  players: Player[];
  seasonName: string;
}): void {
  const w = 1200;
  const h = 1500;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  drawStudioBackdrop(ctx, w, h, params.club.accentColor || '#38bdf8', '#6366f1');
  drawBroadcastHeader(ctx, w, params.seasonName, `${params.club.name} SQUAD`);

  drawClubBadgeCircle(ctx, 184, 330, 74, params.club.shortCode, params.club.accentColor);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 36px Inter, system-ui, sans-serif';
  ctx.fillText(`MANAGER: ${params.club.managerName.toUpperCase()}`, 290, 314);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 24px Inter, system-ui, sans-serif';
  const totalValue = params.players.reduce((s, p) => s + p.marketValue, 0);
  ctx.fillText(
    `ROSTER ${params.players.length}/7  ·  BUDGET ${formatMoney(params.club.budget)}  ·  SQUAD VALUE ${formatMoney(totalValue)}`,
    290,
    360
  );

  const sorted = [...params.players].sort((a, b) => b.ovr - a.ovr).slice(0, 7);
  sorted.forEach((player, idx) => {
    const y = 446 + idx * 124;
    const isCap = params.club.captainId === player.id;
    const isActive = params.club.activePlayerIds.includes(player.id);

    ctx.fillStyle = isCap ? 'rgba(251,191,36,0.12)' : 'rgba(255,255,255,0.06)';
    drawRoundedRect(ctx, 84, y, w - 168, 106, 22);
    ctx.fill();
    ctx.strokeStyle = isCap ? 'rgba(251,191,36,0.45)' : 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // OVR square
    ctx.fillStyle = params.club.accentColor || '#38bdf8';
    drawRoundedRect(ctx, 106, y + 18, 74, 70, 16);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(player.ovr), 143, y + 66);

    // Player details
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 30px Inter, system-ui, sans-serif';
    ctx.fillText(`${player.name.slice(0, 22).toUpperCase()}${isCap ? '  [C]' : ''}`, 206, y + 52);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 20px Inter, system-ui, sans-serif';
    ctx.fillText(
      `${isActive ? 'ACTIVE 5' : 'BENCH'}  ·  ${player.tier}  ·  ${player.winRate ?? 50}% WIN  ·  ${player.goals} GOALS`,
      206,
      y + 84
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = '#34d399';
    ctx.font = '900 30px Inter, system-ui, sans-serif';
    ctx.fillText(formatMoney(player.marketValue), w - 118, y + 64);
  });

  drawBroadcastFooter(ctx, w, h, `${params.club.shortCode} OFFICIAL ROSTER`);
  triggerCanvasPngDownload(canvas, `${params.club.shortCode}-squad-sheet`);
}
