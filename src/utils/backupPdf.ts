import { ShopState } from '../types';
import {
  TRANSACTION_TYPE_LABEL,
  formatDateBn,
  formatFullDateBn,
  formatNumberBn,
  formatTaka,
  getTodayISO,
} from './format';

const BACKUP_START_MARKER = '%KHATAPOTRO_BACKUP_BEGIN%';
const BACKUP_END_MARKER = '%KHATAPOTRO_BACKUP_END%';

const PAGE_W = 1240;
const PAGE_H = 1754;
const MARGIN_X = 76;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const TOP_Y = 82;
const BOTTOM_LIMIT = PAGE_H - 96;

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const binary = atob(b64.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

function createPageCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('পিডিএফ ক্যানভাস তৈরি করা যায়নি।');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  return { canvas, ctx };
}

function renderShopReportPages(state: ShopState): Uint8Array[] {
  const pages: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }[] = [];
  let current = createPageCanvas();
  pages.push(current);
  let y = TOP_Y;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > BOTTOM_LIMIT) {
      current = createPageCanvas();
      pages.push(current);
      y = TOP_Y;
    }
  };

  const drawSectionHeader = (title: string) => {
    ensureSpace(72);
    const { ctx } = current;
    y += 10;
    ctx.fillStyle = '#E6F4EA';
    ctx.fillRect(MARGIN_X, y, CONTENT_W, 44);
    ctx.fillStyle = '#0B7D2B';
    ctx.font = 'bold 24px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, MARGIN_X + 18, y + 30);
    y += 62;
  };

  // Top Header Banner
  {
    const { ctx } = current;
    ctx.fillStyle = '#0B7D2B';
    ctx.fillRect(MARGIN_X, y, CONTENT_W, 134);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 38px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      fitText(ctx, state.profile.shopName || 'দোকানের হিসাব', CONTENT_W - 48),
      MARGIN_X + 26,
      y + 52
    );

    ctx.font = '21px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
    ctx.fillStyle = '#DCFCE7';
    const subParts = [
      state.profile.ownerName ? `মালিক: ${state.profile.ownerName}` : '',
      state.profile.phone ? `মোবাইল: ${state.profile.phone}` : '',
      `তারিখ: ${formatFullDateBn(getTodayISO())}`,
    ].filter(Boolean);
    ctx.fillText(fitText(ctx, subParts.join('  |  '), CONTENT_W - 48), MARGIN_X + 26, y + 90);

    if (state.profile.address) {
      ctx.font = '18px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
      ctx.fillText(
        fitText(ctx, `ঠিকানা: ${state.profile.address}`, CONTENT_W - 48),
        MARGIN_X + 26,
        y + 118
      );
    }

    y += 160;
  }

  // Summary Metrics
  const totalSales = state.transactions
    .filter((t) => t.type === 'sale')
    .reduce((sum, t) => sum + t.totalAmount, 0);
  const totalProfit = state.transactions
    .filter((t) => t.type === 'sale')
    .reduce((sum, t) => sum + (t.profitAmount ?? 0), 0);
  const totalCustomerDue = state.parties
    .filter((p) => p.role === 'customer' && p.balance > 0)
    .reduce((sum, p) => sum + p.balance, 0);
  const totalSupplierPayable = state.parties
    .filter((p) => p.role === 'supplier' && p.balance > 0)
    .reduce((sum, p) => sum + p.balance, 0);

  {
    const { ctx } = current;
    const cardW = (CONTENT_W - 30) / 3;
    const cards = [
      { label: 'মোট বিক্রি', val: formatTaka(totalSales), color: '#0B7D2B' },
      { label: 'মোট আনুমানিক লাভ', val: formatTaka(totalProfit), color: '#0B7D2B' },
      {
        label: 'ক্রেতার বাকি / মহাজন দেনা',
        val: `${formatTaka(totalCustomerDue)} / ${formatTaka(totalSupplierPayable)}`,
        color: '#C42525',
      },
    ];

    cards.forEach((c, idx) => {
      const cx = MARGIN_X + idx * (cardW + 15);
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.5;
      ctx.fillRect(cx, y, cardW, 96);
      ctx.strokeRect(cx, y, cardW, 96);

      ctx.fillStyle = '#475569';
      ctx.font = '19px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(fitText(ctx, c.label, cardW - 24), cx + 14, y + 34);

      ctx.fillStyle = c.color;
      ctx.font = 'bold 26px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
      ctx.fillText(fitText(ctx, c.val, cardW - 24), cx + 14, y + 74);
    });
    y += 124;
  }

  // Section 1: Due Parties
  const activeParties = state.parties.filter((p) => p.balance > 0);
  drawSectionHeader(`বাকি খাতা ও মহাজন হিসাব (${formatNumberBn(activeParties.length)} জন)`);
  if (activeParties.length === 0) {
    const { ctx } = current;
    ctx.fillStyle = '#64748B';
    ctx.font = '20px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('কোনো বকেয়া হিসাব নেই।', MARGIN_X + 12, y + 18);
    y += 46;
  } else {
    activeParties.forEach((party, idx) => {
      ensureSpace(44);
      const { ctx } = current;
      if (idx % 2 === 0) {
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(MARGIN_X, y, CONTENT_W, 40);
      }
      ctx.fillStyle = '#0F172A';
      ctx.font = '20px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
      ctx.textAlign = 'left';
      const roleLabel = party.role === 'customer' ? 'ক্রেতা' : 'মহাজন';
      const leftText = `${party.name} (${roleLabel}${party.phone ? ` · ${party.phone}` : ''})`;
      ctx.fillText(fitText(ctx, leftText, CONTENT_W - 230), MARGIN_X + 14, y + 27);

      ctx.fillStyle = party.role === 'customer' ? '#0B7D2B' : '#C42525';
      ctx.font = 'bold 21px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(formatTaka(party.balance), MARGIN_X + CONTENT_W - 14, y + 27);
      y += 42;
    });
    y += 14;
  }

  // Section 2: Inventory Products
  drawSectionHeader(`মালপত্র ও স্টক (${formatNumberBn(state.products.length)} টি)`);
  if (state.products.length === 0) {
    const { ctx } = current;
    ctx.fillStyle = '#64748B';
    ctx.font = '20px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('কোনো পণ্য যোগ করা হয়নি।', MARGIN_X + 12, y + 18);
    y += 46;
  } else {
    state.products.forEach((prod, idx) => {
      ensureSpace(44);
      const { ctx } = current;
      if (idx % 2 === 0) {
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(MARGIN_X, y, CONTENT_W, 40);
      }
      ctx.fillStyle = '#0F172A';
      ctx.font = '20px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
      ctx.textAlign = 'left';
      const expText = prod.expiryDate ? ` · মেয়াদ ${formatDateBn(prod.expiryDate)}` : '';
      const leftText = `${prod.name} (${prod.category}${expText})`;
      ctx.fillText(fitText(ctx, leftText, CONTENT_W - 280), MARGIN_X + 14, y + 27);

      ctx.fillStyle = '#334155';
      ctx.font = '20px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
      ctx.textAlign = 'right';
      const rightText = `${formatNumberBn(prod.stock)} ${prod.unit} · ${formatTaka(prod.sellPrice)}`;
      ctx.fillText(rightText, MARGIN_X + CONTENT_W - 14, y + 27);
      y += 42;
    });
    y += 14;
  }

  // Section 3: Transactions
  drawSectionHeader(`সাম্প্রতিক লেনদেন (${formatNumberBn(state.transactions.length)} টি)`);
  if (state.transactions.length === 0) {
    const { ctx } = current;
    ctx.fillStyle = '#64748B';
    ctx.font = '20px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('কোনো লেনদেন রেকর্ড করা হয়নি।', MARGIN_X + 12, y + 18);
    y += 46;
  } else {
    const txSlice = state.transactions.slice(0, 120);
    txSlice.forEach((tx, idx) => {
      ensureSpace(44);
      const { ctx } = current;
      if (idx % 2 === 0) {
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(MARGIN_X, y, CONTENT_W, 40);
      }
      ctx.fillStyle = '#475569';
      ctx.font = '18px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(formatDateBn(tx.date), MARGIN_X + 12, y + 27);

      ctx.fillStyle = '#0F172A';
      ctx.font = '20px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
      const titleText = `${tx.title} (${TRANSACTION_TYPE_LABEL[tx.type]})`;
      ctx.fillText(fitText(ctx, titleText, CONTENT_W - 360), MARGIN_X + 165, y + 27);

      const isInflow =
        tx.type === 'sale' || tx.type === 'due_collection' || tx.type === 'balance_add';
      ctx.fillStyle = isInflow ? '#0B7D2B' : '#C42525';
      ctx.font = 'bold 20px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(formatTaka(tx.totalAmount), MARGIN_X + CONTENT_W - 14, y + 27);
      y += 42;
    });
  }

  // Page footers
  pages.forEach((page, index) => {
    const { ctx } = page;
    ctx.fillStyle = '#64748B';
    ctx.font = '17px "Noto Sans Bengali", "Hind Siliguri", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('খাতা-পত্তর | দোকানের হিসাব ব্যাকআপ পিডিএফ', MARGIN_X, PAGE_H - 36);
    ctx.textAlign = 'right';
    ctx.fillText(
      `পৃষ্ঠা ${formatNumberBn(index + 1)} / ${formatNumberBn(pages.length)}`,
      PAGE_W - MARGIN_X,
      PAGE_H - 36
    );
  });

  return pages.map((p) => dataUrlToBytes(p.canvas.toDataURL('image/jpeg', 0.88)));
}

function buildPdfBytes(jpegPages: Uint8Array[], embeddedStateJson: string): Blob {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    offset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    offset += b.length;
  };

  const embeddedB64 = utf8ToBase64(embeddedStateJson);
  pushStr(`%PDF-1.4\n${BACKUP_START_MARKER}${embeddedB64}${BACKUP_END_MARKER}\n`);

  const offsets: number[] = [0]; // index 0 unused (object 0)
  const pageCount = jpegPages.length;
  // Object layout:
  // 1 = Catalog
  // 2 = Pages
  // For page i (0..pageCount-1):
  //   imgObj = 3 + i * 3
  //   contentObj = 4 + i * 3
  //   pageObj = 5 + i * 3
  const pageObjIds = jpegPages.map((_, i) => 5 + i * 3);

  // 1: Catalog
  offsets[1] = offset;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets[2] = offset;
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>\nendobj\n`
  );

  // Pages & Image Objects
  jpegPages.forEach((jpegBytes, i) => {
    const imgObj = 3 + i * 3;
    const contentObj = 4 + i * 3;
    const pageObj = 5 + i * 3;

    offsets[imgObj] = offset;
    pushStr(
      `${imgObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${PAGE_W} /Height ${PAGE_H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    pushBytes(jpegBytes);
    pushStr('\nendstream\nendobj\n');

    const contentStream = `q 595.28 0 0 841.89 0 0 cm /Im1 Do Q\n`;
    offsets[contentObj] = offset;
    pushStr(
      `${contentObj} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`
    );

    offsets[pageObj] = offset;
    pushStr(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im1 ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );
  });

  const totalObjects = 3 + pageCount * 3;
  const xrefOffset = offset;
  pushStr(`xref\n0 ${totalObjects}\n0000000000 65535 f \n`);
  for (let id = 1; id < totalObjects; id++) {
    pushStr(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const blobParts: BlobPart[] = chunks.map((c) => {
    const copy = new Uint8Array(c.byteLength);
    copy.set(c);
    return copy.buffer;
  });
  return new Blob(blobParts, { type: 'application/pdf' });
}

export async function buildShopBackupPdf(state: ShopState): Promise<Blob> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading failures
    }
  }
  const jpegPages = renderShopReportPages(state);
  const jsonText = JSON.stringify(state);
  return buildPdfBytes(jpegPages, jsonText);
}

function isValidShopState(parsed: unknown): parsed is ShopState {
  if (!parsed || typeof parsed !== 'object') return false;
  const candidate = parsed as Partial<ShopState>;
  return Boolean(
    candidate.profile &&
      typeof candidate.profile.shopName === 'string' &&
      Array.isArray(candidate.transactions) &&
      Array.isArray(candidate.parties) &&
      Array.isArray(candidate.products)
  );
}

export async function parseBackupFile(file: File): Promise<ShopState> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  // Decode header region first or full text safely
  const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);

  const startIdx = text.indexOf(BACKUP_START_MARKER);
  if (startIdx !== -1) {
    const afterStart = startIdx + BACKUP_START_MARKER.length;
    const endIdx = text.indexOf(BACKUP_END_MARKER, afterStart);
    if (endIdx !== -1) {
      const b64 = text.slice(afterStart, endIdx);
      const jsonStr = base64ToUtf8(b64);
      const parsed = JSON.parse(jsonStr) as unknown;
      if (isValidShopState(parsed)) {
        return parsed;
      }
    }
  }

  const parsedJson = JSON.parse(text) as unknown;
  if (isValidShopState(parsedJson)) {
    return parsedJson;
  }

  throw new Error('ফাইলটি সঠিক ব্যাকআপ ফাইল নয়। দয়া করে খাতা-পত্তরের ব্যাকআপ ফাইল বাছুন।');
}
