import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import { db } from "@workspace/db";
import { invoiceSequencesTable } from "@workspace/db/schema";
import { eq, sql } from "drizzle-orm";

export interface InvoiceData {
  invoiceNumber: string;
  invoiceDate: Date;
  dueDate: Date;
  customerName: string;
  customerEmail: string;
  roomName: string;
  bookingTitle: string;
  startTime: Date;
  endTime: Date;
  totalCost: number;
}

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;

function hexToRgb(hex: string) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return rgb(r, g, b);
}

const COLOR_PRIMARY = hexToRgb("#1A2744");
const COLOR_ACCENT = hexToRgb("#4A90D9");
const COLOR_MUTED = hexToRgb("#6B7280");
const COLOR_LIGHT = hexToRgb("#F3F4F6");
const COLOR_BORDER = hexToRgb("#E5E7EB");
const COLOR_WHITE = rgb(1, 1, 1);
const COLOR_RED = hexToRgb("#DC2626");

function formatDanishDate(date: Date): string {
  return date.toLocaleDateString("da-DK", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatDanishTime(date: Date): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function formatDuration(start: Date, end: Date): string {
  const ms = end.getTime() - start.getTime();
  const totalMinutes = Math.round(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (minutes === 0) return `${hours} time${hours !== 1 ? "r" : ""}`;
  return `${hours} t. ${minutes} min.`;
}

function drawText(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  font: PDFFont,
  size: number,
  color = COLOR_PRIMARY
) {
  page.drawText(text, { x, y, font, size, color });
}

function drawRect(
  page: PDFPage,
  x: number,
  y: number,
  width: number,
  height: number,
  color: ReturnType<typeof rgb>
) {
  page.drawRectangle({ x, y, width, height, color, borderWidth: 0 });
}

function drawLine(
  page: PDFPage,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: ReturnType<typeof rgb>,
  thickness = 0.5
) {
  page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, color, thickness });
}

export async function generateInvoicePdf(data: InvoiceData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const margin = 60;
  const contentWidth = A4_WIDTH - margin * 2;

  // In pdf-lib, y=0 is bottom. We work top-down so we convert: y_from_top = A4_HEIGHT - y
  const top = (yFromTop: number) => A4_HEIGHT - yFromTop;

  // ── Header bar ─────────────────────────────────────────────────────────────
  const headerH = 70;
  drawRect(page, margin, top(margin + headerH), contentWidth, headerH, COLOR_PRIMARY);

  drawText(page, "WECOWORK", margin + 20, top(margin + 25), fontBold, 22, COLOR_WHITE);
  drawText(page, "Coworking Space", margin + 20, top(margin + 46), fontRegular, 11, hexToRgb("#94A3B8"));

  const invoiceLabel = "FAKTURA";
  const invoiceLabelW = fontBold.widthOfTextAtSize(invoiceLabel, 18);
  drawText(page, invoiceLabel, margin + contentWidth - invoiceLabelW - 20, top(margin + 30), fontBold, 18, COLOR_WHITE);

  // ── Meta block ────────────────────────────────────────────────────────────
  const metaY = margin + headerH + 14;
  const metaH = 68;
  drawRect(page, margin, top(metaY + metaH), contentWidth, metaH, COLOR_LIGHT);

  const col1 = margin + 20;
  const col2 = margin + 165;
  const col3 = margin + 335;

  drawText(page, "FAKTURANUMMER", col1, top(metaY + 16), fontBold, 8, COLOR_MUTED);
  drawText(page, data.invoiceNumber, col1, top(metaY + 31), fontBold, 13, COLOR_PRIMARY);

  drawText(page, "FAKTURADATO", col2, top(metaY + 16), fontBold, 8, COLOR_MUTED);
  drawText(page, formatDanishDate(data.invoiceDate), col2, top(metaY + 31), fontRegular, 10, COLOR_PRIMARY);

  drawText(page, "BETALINGSFRIST", col3, top(metaY + 16), fontBold, 8, COLOR_MUTED);
  drawText(page, formatDanishDate(data.dueDate), col3, top(metaY + 31), fontBold, 10, COLOR_RED);

  // ── Bill to ───────────────────────────────────────────────────────────────
  const billY = metaY + metaH + 20;
  drawText(page, "FAKTURERET TIL", margin, top(billY + 12), fontBold, 8, COLOR_MUTED);
  drawText(page, data.customerName, margin, top(billY + 28), fontBold, 13, COLOR_PRIMARY);
  drawText(page, data.customerEmail, margin, top(billY + 46), fontRegular, 10, COLOR_MUTED);

  // ── Divider ───────────────────────────────────────────────────────────────
  const dividerY = billY + 60;
  drawLine(page, margin, top(dividerY), margin + contentWidth, top(dividerY), COLOR_BORDER, 0.75);

  // ── Table header ──────────────────────────────────────────────────────────
  const tableHeaderY = dividerY + 12;
  const tableHeaderH = 26;
  drawRect(page, margin, top(tableHeaderY + tableHeaderH), contentWidth, tableHeaderH, COLOR_PRIMARY);

  const colDesc = margin + 10;
  const colDate = margin + 215;
  const colDur = margin + 335;
  const colAmt = margin + contentWidth - 55;

  const tableTextY = tableHeaderY + tableHeaderH - 17;
  drawText(page, "BESKRIVELSE", colDesc, top(tableTextY), fontBold, 8, COLOR_WHITE);
  drawText(page, "DATO & TID", colDate, top(tableTextY), fontBold, 8, COLOR_WHITE);
  drawText(page, "VARIGHED", colDur, top(tableTextY), fontBold, 8, COLOR_WHITE);
  drawText(page, "BELOB", colAmt, top(tableTextY), fontBold, 8, COLOR_WHITE);

  // ── Table row ────────────────────────────────────────────────────────────
  const rowY = tableHeaderY + tableHeaderH;
  const rowH = 56;
  drawRect(page, margin, top(rowY + rowH), contentWidth, rowH, COLOR_WHITE);
  drawLine(page, margin, top(rowY + rowH), margin + contentWidth, top(rowY + rowH), COLOR_BORDER, 0.75);

  drawText(page, data.roomName, colDesc, top(rowY + 16), fontBold, 11, COLOR_PRIMARY);
  const titleDisplay = `"${data.bookingTitle}"`;
  drawText(page, titleDisplay, colDesc, top(rowY + 32), fontRegular, 9, COLOR_MUTED);

  drawText(page, formatDanishDate(data.startTime), colDate, top(rowY + 16), fontRegular, 9, COLOR_PRIMARY);
  drawText(
    page,
    `${formatDanishTime(data.startTime)} - ${formatDanishTime(data.endTime)}`,
    colDate,
    top(rowY + 30),
    fontRegular,
    9,
    COLOR_MUTED
  );

  drawText(page, formatDuration(data.startTime, data.endTime), colDur, top(rowY + 16), fontRegular, 9, COLOR_PRIMARY);

  const amtStr = `${Math.round(data.totalCost)} kr.`;
  const amtW = fontBold.widthOfTextAtSize(amtStr, 13);
  drawText(page, amtStr, colAmt + 55 - amtW, top(rowY + 16), fontBold, 13, COLOR_ACCENT);

  // ── Total block ───────────────────────────────────────────────────────────
  const totalY = rowY + rowH + 14;
  const totalBlockX = colDur - 10;
  const totalBlockW = margin + contentWidth - totalBlockX;
  const totalBlockH = 34;
  drawRect(page, totalBlockX, top(totalY + totalBlockH), totalBlockW, totalBlockH, COLOR_PRIMARY);

  drawText(page, "TOTAL (DKK)", totalBlockX + 10, top(totalY + totalBlockH - 12), fontBold, 10, COLOR_WHITE);
  const totalStr = `${Math.round(data.totalCost)} kr.`;
  const totalStrW = fontBold.widthOfTextAtSize(totalStr, 13);
  drawText(page, totalStr, totalBlockX + totalBlockW - totalStrW - 10, top(totalY + totalBlockH - 12), fontBold, 13, COLOR_WHITE);

  drawText(page, "Priser er ekskl. moms.", totalBlockX, top(totalY + totalBlockH + 16), fontRegular, 8, COLOR_MUTED);

  // ── Payment info block ────────────────────────────────────────────────────
  const payY = totalY + totalBlockH + 32;
  const payH = 70;
  drawRect(page, margin, top(payY + payH), contentWidth, payH, COLOR_LIGHT);

  drawText(page, "BETALINGSINFORMATION", margin + 20, top(payY + 16), fontBold, 9, COLOR_PRIMARY);
  drawText(
    page,
    "Betal belobet via bankoverforsel eller MobilePay senest pa forfaldsdatoen.",
    margin + 20,
    top(payY + 33),
    fontRegular,
    9,
    COLOR_MUTED
  );
  drawText(
    page,
    `Oplys venligst fakturanummer ${data.invoiceNumber} som reference ved betaling.`,
    margin + 20,
    top(payY + 49),
    fontRegular,
    9,
    COLOR_MUTED
  );

  // ── Footer ────────────────────────────────────────────────────────────────
  const footerY = A4_HEIGHT - 50;
  drawLine(page, margin, footerY, margin + contentWidth, footerY, COLOR_BORDER, 0.5);
  const footerText = "Wecowork  |  wecowork.dk";
  const footerW = fontRegular.widthOfTextAtSize(footerText, 8);
  drawText(page, footerText, (A4_WIDTH - footerW) / 2, footerY - 14, fontRegular, 8, COLOR_MUTED);

  return pdfDoc.save();
}

/**
 * Atomically increments the per-year invoice sequence and returns the next
 * invoice number in the format WCW-YYYY-XXXX.
 *
 * Uses INSERT … ON CONFLICT DO UPDATE SET last_seq = last_seq + 1 so each
 * calendar year has its own monotonically increasing counter independent of
 * booking IDs (WCW-2026-0001, WCW-2026-0002, …).
 */
export async function getNextInvoiceNumber(): Promise<string> {
  const year = new Date().getFullYear();

  const [row] = await db
    .insert(invoiceSequencesTable)
    .values({ year, lastSeq: 1 })
    .onConflictDoUpdate({
      target: invoiceSequencesTable.year,
      set: { lastSeq: sql`${invoiceSequencesTable.lastSeq} + 1` },
    })
    .returning();

  const seq = String(row.lastSeq).padStart(4, "0");
  return `WCW-${year}-${seq}`;
}
