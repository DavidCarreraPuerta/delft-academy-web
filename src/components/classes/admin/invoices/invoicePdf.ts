// Only import this file on demand: jspdf is large.
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import logoUrl from "@/assets/delftquest-logo.png";
import type { InvoiceContent } from "./invoices";

type Rgb = [number, number, number];
const INK: Rgb = [15, 23, 42];
const TEXT: Rgb = [51, 65, 85];
const HEADING: Rgb = [71, 85, 105];
const MUTED: Rgb = [100, 116, 139];
const LINE: Rgb = [226, 232, 240];
const HEAD_LINE: Rgb = [203, 213, 225];
const HEAD_FILL: Rgb = [248, 250, 252];
const BOX_FILL: Rgb = [241, 245, 249];
const BLUE: Rgb = [59, 130, 246];
const RED: Rgb = [185, 28, 28];

// Millimetres on A4, measured from the template.
const LEFT = 18;
const RIGHT = 193;
const NEXT_PAGE_TOP = 20;
const LAST_LINE = 278;
const TABLE_TOP = 84;
const TOTALS_TOP = 184;
const TOTALS_GAP = 14;
const TOTALS_LEFT = 126;
const PAYMENT_OFFSET = 30;
const PAYMENT_LINE_HEIGHT = 5;
const LOGO = { x: 143, y: 14.5, width: 41, height: 30 };

// Part of the picture with the logo, as fractions of its size.
const CROP = { x: 0.045, y: 0.1, width: 0.92, height: 0.865 };
const LOGO_PIXELS = 700;

/** The logo on white: the picture has a pale blue background, which would show as a box on paper. */
async function loadLogo() {
  const image = new Image();
  image.src = logoUrl;
  await image.decode();

  const source = {
    width: image.naturalWidth * CROP.width,
    height: image.naturalHeight * CROP.height,
  };
  const canvas = document.createElement("canvas");
  canvas.width = LOGO_PIXELS;
  canvas.height = Math.round((LOGO_PIXELS * source.height) / source.width);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't draw the logo.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(
    image,
    image.naturalWidth * CROP.x,
    image.naturalHeight * CROP.y,
    source.width,
    source.height,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    if (Math.min(pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]) > 225) {
      pixels.data.fill(255, i, i + 3);
    }
  }
  context.putImageData(pixels, 0, 0);
  return { data: canvas.toDataURL("image/png"), ratio: canvas.height / canvas.width };
}

export async function downloadInvoicePdf(content: InvoiceContent) {
  const logo = await loadLogo();
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  doc.setProperties({ title: content.fileName.replace(/\.pdf$/, "") });

  const setText = (size: number, style: "normal" | "bold", color: Rgb) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };
  const drawLine = (x: number, y: number, width: number, color: Rgb) => {
    doc.setDrawColor(...color);
    doc.setLineWidth(width);
    doc.line(x, y, RIGHT, y);
  };
  const textRight = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "right" });

  // Heading
  setText(31, "bold", INK);
  doc.text("INVOICE", LEFT, 27.5);
  if (content.isCancelled) {
    setText(18, "bold", RED);
    doc.text("CANCELLED", LEFT, 38);
  }
  const logoHeight = Math.min(LOGO.height, LOGO.width * logo.ratio);
  doc.addImage(logo.data, "PNG", LOGO.x, LOGO.y, logoHeight / logo.ratio, logoHeight);
  setText(14, "bold", INK);
  const emailWidth = doc.getTextWidth(content.contactEmail);
  if (emailWidth > RIGHT - LEFT) doc.setFontSize((14 * (RIGHT - LEFT)) / emailWidth);
  textRight(content.contactEmail, RIGHT, 51.5);
  drawLine(LEFT, 58.9, 0.7, LINE);

  // Student, number and date
  setText(10, "bold", MUTED);
  doc.text("BILL TO", LEFT, 68);
  setText(12, "bold", TEXT);
  const nameLines: string[] = doc.splitTextToSize(content.billTo, 85);
  doc.text(nameLines, LEFT, 74.3);
  setText(12, "normal", TEXT);
  const labelRight = RIGHT - Math.max(doc.getTextWidth(content.number), doc.getTextWidth(content.date)) - 4;
  textRight(content.number, RIGHT, 68.6);
  textRight(content.date, RIGHT, 74);
  setText(12, "bold", MUTED);
  textRight("Invoice Number:", labelRight, 68.6);
  textRight("Invoice Date:", labelRight, 74);

  // Lines
  let tableEnd = TABLE_TOP;
  autoTable(doc, {
    startY: TABLE_TOP + (nameLines.length - 1) * 5,
    margin: { left: LEFT, right: 210 - RIGHT, top: NEXT_PAGE_TOP, bottom: 297 - LAST_LINE },
    theme: "plain",
    rowPageBreak: "avoid",
    head: [
      [
        "Date",
        "Description",
        { content: "Hours", styles: { halign: "center" } },
        { content: "Rate/Hr", styles: { halign: "center" } },
        { content: "Amount", styles: { halign: "right" } },
      ],
    ],
    body: content.rows,
    styles: {
      font: "helvetica",
      fontSize: 12,
      textColor: TEXT,
      cellPadding: { horizontal: 3.2, vertical: 3.1 },
      lineColor: LINE,
      lineWidth: { bottom: 0.4 },
      valign: "middle",
    },
    headStyles: {
      fontStyle: "bold",
      textColor: HEADING,
      fillColor: HEAD_FILL,
      lineColor: HEAD_LINE,
      lineWidth: { bottom: 0.7 },
    },
    columnStyles: {
      0: { cellWidth: 36 },
      2: { cellWidth: 22, halign: "center" },
      3: { cellWidth: 30, halign: "center" },
      4: { cellWidth: 33, halign: "right" },
    },
    didDrawPage: ({ cursor }) => {
      if (cursor) tableEnd = cursor.y;
    },
  });

  // Totals and payment stay together: at the template's place, lower, or on a new page.
  setText(10.5, "normal", TEXT);
  const paymentLines: string[] = content.payment.lines.flatMap((line) => doc.splitTextToSize(line, 160));
  const paymentHeight = 15 + paymentLines.length * PAYMENT_LINE_HEIGHT;
  const onFirstPage = doc.getNumberOfPages() === 1;
  let top = onFirstPage ? Math.max(TOTALS_TOP, tableEnd + TOTALS_GAP) : tableEnd + TOTALS_GAP;
  if (top + PAYMENT_OFFSET + paymentHeight > LAST_LINE + 2) {
    doc.addPage();
    top = NEXT_PAGE_TOP;
  }

  drawLine(TOTALS_LEFT, top, 0.4, LINE);
  setText(12, "normal", TEXT);
  doc.text("Total", TOTALS_LEFT + 3.4, top + 5.8);
  textRight(content.total, RIGHT - 3.4, top + 5.8);
  drawLine(TOTALS_LEFT, top + 9, 0.7, INK);
  setText(14, "bold", INK);
  doc.text("Amount Due", TOTALS_LEFT + 3.4, top + 16);
  textRight(content.amountDue, RIGHT - 3.4, top + 16);

  const boxTop = top + PAYMENT_OFFSET;
  doc.setFillColor(...BOX_FILL);
  doc.rect(LEFT, boxTop, RIGHT - LEFT, paymentHeight, "F");
  doc.setFillColor(...BLUE);
  doc.rect(LEFT, boxTop, 1.1, paymentHeight, "F");
  setText(10.5, "bold", INK);
  doc.text(content.payment.title, LEFT + 5.3, boxTop + 7.6);
  setText(10.5, "normal", TEXT);
  paymentLines.forEach((line, index) => {
    doc.text(line, LEFT + 5.3, boxTop + 13.8 + index * PAYMENT_LINE_HEIGHT);
  });

  // Footer, once the number of pages is known
  for (let page = 1; page <= doc.getNumberOfPages(); page += 1) {
    doc.setPage(page);
    setText(9.5, "normal", MUTED);
    doc.text(content.footer, LEFT, 285.3);
    textRight(`Page ${page}`, RIGHT, 285.3);
  }

  doc.save(content.fileName);
}
