import { amountToWords, formatDate, toTitleCase } from '@/shared/lib/format';
import { SITE } from '@/shared/lib/site';

// Brand colors as RGB tuples (matching tokens.css)
const PINE = [27, 56, 43];           // --accent (#1B382B)
const SAGE = [46, 125, 91];          // --brand-sage (#2E7D5B)
const SAGE_TEXT = [23, 78, 54];      // --brand-sage-text (#174E36)
const MINT_BG = [232, 244, 236];     // --brand-sage-subtle (#E8F4EC)
const MINT_SOFT = [242, 248, 244];   // subtle tint for metadata strip
const MINT_BORDER = [188, 226, 204]; // --brand-sage-border (#BCE2CC)
const TEXT = [17, 24, 39];           // --text (#111827)
const MUTED = [75, 85, 99];          // --text-muted (#4B5563)
const BORDER = [202, 214, 208];      // unified smooth hairline border
const HEAD_DIV = [46, 86, 68];       // subtle divider inside pine header
const RED = [185, 28, 28];
const RED_BG = [254, 242, 242];
const RED_BORDER = [252, 165, 165];
const AMBER = [146, 64, 14];
const AMBER_BG = [255, 251, 235];
const AMBER_BORDER = [252, 211, 77];

/** Format currency using ASCII "Rs." for built-in jsPDF fonts (avoids missing ₹ glyph). */
function fmtRs(amount) {
  const rounded = Math.round(Number(amount) || 0);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.abs(rounded));
  return rounded < 0 ? `-Rs. ${formatted}` : `Rs. ${formatted}`;
}

function resolveItemWarranty(item) {
  if (item.warranty) return item.warranty;
  if (item.product_units?.warranty_months) {
    return `${item.product_units.warranty_months} Months Store Warranty`;
  }
  if (item.products?.specs?.warranty) {
    return item.products.specs.warranty;
  }
  const name = (item.item_name || item.name || '').toLowerCase();
  if (name.includes('iphone') || name.includes('apple')) return '1 Year Official Apple India Warranty';
  if (name.includes('samsung') || name.includes('galaxy')) return '1 Year Official Samsung Warranty';
  if (name.includes('tv') || name.includes('bravia') || name.includes('sony')) return '2 Years Brand Comprehensive';
  if (name.includes('refrigerator') || name.includes('fridge') || name.includes('washing machine')) {
    return '2 Yrs Comprehensive + 10 Yrs Motor';
  }
  if (
    name.includes('sofa') ||
    name.includes('recliner') ||
    name.includes('furniture') ||
    name.includes('desk') ||
    name.includes('chair')
  ) {
    return '3 Years Frame & Structural Warranty';
  }
  return '1 Year Official Brand Warranty';
}

async function loadLogoDataUrl() {
  if (typeof window === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          ratio: img.naturalWidth / Math.max(1, img.naturalHeight),
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = '/images/Star%20logo%20transparent.png';
  });
}

function buildWhatsAppMessage(invoiceDetail, store, grandTotal, totalPaid, balanceDue) {
  const isDue = balanceDue > 0.01;
  const storeName = toTitleCase(store.name || SITE.name);
  const storePhone = store.phone || SITE.displayPhone;
  const customerName = toTitleCase(invoiceDetail.customer_name?.trim() || 'Valued Customer');
  const purchaseDate = invoiceDetail.created_at
    ? formatDate(invoiceDetail.created_at, false)
    : 'Recent Purchase';

  if (isDue) {
    return `*INVOICE & PAYMENT REMINDER - ${storeName.toUpperCase()}*\n` +
      `Dear ${customerName},\n` +
      `Please find your bill PDF attached.\n\n` +
      `*Invoice:* #${invoiceDetail.invoice_number} (${purchaseDate})\n` +
      `*Total:* Rs. ${Math.round(grandTotal).toLocaleString('en-IN')}\n` +
      `*Paid:* Rs. ${Math.round(totalPaid).toLocaleString('en-IN')}\n` +
      `*Balance Due:* Rs. ${Math.round(balanceDue).toLocaleString('en-IN')}\n\n` +
      `Store Contact: ${storePhone}`;
  }

  return `*TAX INVOICE - ${storeName.toUpperCase()}*\n` +
    `Dear ${customerName},\n` +
    `Thank you for shopping with ${storeName}! Please find your invoice PDF attached.\n\n` +
    `*Invoice:* #${invoiceDetail.invoice_number} (${purchaseDate})\n` +
    `*Total Paid:* Rs. ${Math.round(grandTotal).toLocaleString('en-IN')}\n` +
    `Store Contact: ${storePhone}`;
}

/** Draw a filled rounded rect only on the top two corners. */
function fillTopRoundedRect(doc, x, y, w, h, r) {
  doc.roundedRect(x, y, w, h, r, r, 'F');
  doc.rect(x, y + h - r, w, r, 'F');
}

/**
 * Generates a crisp vector A4 PDF matching InvoicePrintModal's exact unified
 * rounded-card layout, hairline borders, typography, green palette, and Star logo.
 */
export async function generateInvoicePdf(invoiceDetail) {
  const { jsPDF } = await import('jspdf');
  const logo = await loadLogoDataUrl();

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth(); // 210mm
  const margin = 12;
  const contentW = pageW - margin * 2; // 186mm
  const cardR = 2.4; // smooth rounded corner radius matching rounded-lg
  let y = 14;

  const store = invoiceDetail.stores || {};
  const items = invoiceDetail.items || invoiceDetail.order_items || [];
  const payments = invoiceDetail.payments || [];
  const grandTotal = Math.round(Number(invoiceDetail.grand_total || 0));
  const subtotal = Math.round(Number(invoiceDetail.subtotal || 0));
  const cgstAmount = Math.round(Number(invoiceDetail.cgst_amount || 0));
  const sgstAmount = Math.round(Number(invoiceDetail.sgst_amount || 0));
  const igstAmount = Math.round(Number(invoiceDetail.igst_amount || 0));
  const discountAmount = Math.round(Number(invoiceDetail.discount_amount || 0));
  const totalPaid = Math.round(payments.reduce((acc, p) => acc + (parseFloat(p.amount) || 0), 0));
  const balanceDue = Math.round(Math.max(grandTotal - totalPaid, 0));
  const gstin = store.gstin || SITE.gstin;
  const isReturned = invoiceDetail.status === 'returned';
  const isPartReturned = invoiceDetail.status === 'partially_returned';

  // 1. MASTHEAD
  const mastheadTop = y;
  if (logo?.dataUrl) {
    const logoH = 12.5;
    const logoW = Math.min(44, logoH * logo.ratio);
    doc.addImage(logo.dataUrl, 'PNG', margin, y - 1, logoW, logoH);
    y += logoH + 2;
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.setTextColor(...PINE);
    doc.text('STAR ENTERPRISES', margin, y + 5);
    y += 9;
  }

  // Right: ORIGINAL FOR RECIPIENT pill
  const pillW = 42;
  doc.setFillColor(...PINE);
  doc.roundedRect(pageW - margin - pillW, mastheadTop, pillW, 6, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(255, 255, 255);
  doc.text('ORIGINAL FOR RECIPIENT', pageW - margin - pillW / 2, mastheadTop + 4, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...PINE);
  doc.text('GST TAX INVOICE', pageW - margin, mastheadTop + 12.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text('Maharashtra (State Code: 27)', pageW - margin, mastheadTop + 17.5, { align: 'right' });

  // Left subtitle
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...PINE);
  const storeSub = toTitleCase(store.name || 'Star Furniture & Electronics');
  doc.text(storeSub, margin, y + 1.5);
  const storeSubW = doc.getTextWidth(storeSub);
  doc.setDrawColor(...MINT_BORDER);
  doc.setLineWidth(0.35);
  doc.line(margin + storeSubW + 2.5, y - 1.5, margin + storeSubW + 2.5, y + 2);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...SAGE);
  doc.text('EST. 2013', margin + storeSubW + 5, y + 1.3);

  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text('Consumer Electronics • Furniture • Mobiles • Smart Appliances', margin, y);
  y += 4;

  // Masthead divider
  doc.setDrawColor(...PINE);
  doc.setLineWidth(0.65);
  doc.line(margin, y, pageW - margin, y);
  y += 5.5;

  // 2. BILLED BY / BILLED TO
  const halfW = contentW / 2;
  const partyStartY = y;
  const rightPartyX = margin + halfW + 4.5;

  let ly = partyStartY;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...SAGE);
  doc.text('BILLED BY', margin, ly);
  ly += 4.5;

  doc.setFontSize(10);
  doc.setTextColor(...TEXT);
  doc.text(toTitleCase(store.name || 'Star Enterprises'), margin, ly);
  ly += 4.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...MUTED);
  const storeAddr = `${toTitleCase(store.address_line1 || 'Khadka Road, Near Reliance Smart Bazar')}, ${toTitleCase(store.city || SITE.city)} - ${store.pincode || SITE.pincode}`;
  const storeAddrLines = doc.splitTextToSize(storeAddr, halfW - 6);
  doc.text(storeAddrLines, margin, ly);
  ly += storeAddrLines.length * 3.8;

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...TEXT);
  doc.text('GSTIN:', margin, ly);
  doc.setTextColor(...PINE);
  doc.text(gstin, margin + 11.5, ly);
  ly += 3.9;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...MUTED);
  doc.text(`Phone: ${store.phone || SITE.displayPhone}   State: Maharashtra (27)`, margin, ly);
  ly += 3.9;

  if (store.email) {
    doc.text(`Email: ${store.email}`, margin, ly);
    ly += 3.9;
  }

  let ry = partyStartY;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...SAGE);
  doc.text('BILLED TO', rightPartyX, ry);
  ry += 4.5;

  doc.setFontSize(10);
  doc.setTextColor(...TEXT);
  doc.text(toTitleCase(invoiceDetail.customer_name || 'Walk-in Customer'), rightPartyX, ry);
  ry += 4.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...MUTED);
  if (invoiceDetail.customer_phone) {
    doc.text(`Mobile: ${invoiceDetail.customer_phone}`, rightPartyX, ry);
    ry += 3.9;
  }
  const custAddr = [toTitleCase(invoiceDetail.customer_address), toTitleCase(invoiceDetail.customer_city)]
    .filter(Boolean)
    .join(', ');
  if (custAddr) {
    const custAddrLines = doc.splitTextToSize(`Address: ${custAddr}`, halfW - 6);
    doc.text(custAddrLines, rightPartyX, ry);
    ry += custAddrLines.length * 3.8;
  }
  if (invoiceDetail.customer_gstin) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...PINE);
    doc.text(`GSTIN: ${invoiceDetail.customer_gstin.toUpperCase()}`, rightPartyX, ry);
    ry += 3.9;
    doc.setFont('helvetica', 'normal');
  }
  doc.setTextColor(...MUTED);
  doc.text('Place of Supply: Maharashtra (27)', rightPartyX, ry);
  ry += 3.9;

  y = Math.max(ly, ry) + 2;
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.28);
  doc.line(margin + halfW, partyStartY - 1.5, margin + halfW, y - 2.5);

  // 3. ROUNDED METADATA STRIP
  const metaH = 14.5;
  doc.setFillColor(...MINT_SOFT);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, metaH, cardR, cardR, 'FD');

  const metaCols = [
    { label: 'INVOICE NUMBER', value: `#${invoiceDetail.invoice_number}` },
    { label: 'DATE & TIME', value: formatDate(invoiceDetail.created_at, true) },
    { label: 'FINANCIAL YEAR', value: `FY ${invoiceDetail.financial_year || '2026-27'}` },
  ];
  const metaStep = contentW / 4;
  metaCols.forEach((col, i) => {
    const mx = margin + i * metaStep + 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...SAGE_TEXT);
    doc.text(col.label, mx, y + 5.2);
    doc.setFontSize(8.5);
    doc.setTextColor(...PINE);
    doc.text(col.value, mx, y + 10.3);
  });

  const sx = margin + 3 * metaStep + 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...SAGE_TEXT);
  doc.text('STATUS', sx, y + 5.2);

  const statusText = isReturned
    ? 'RETURNED'
    : isPartReturned
    ? 'PART RETURN'
    : balanceDue <= 0.01
    ? 'PAID'
    : `DUE (${fmtRs(balanceDue)})`;

  const badgeFill = balanceDue > 0.01 && !isReturned ? (totalPaid > 0 ? AMBER_BG : RED_BG) : [255, 255, 255];
  const badgeBorder = balanceDue > 0.01 && !isReturned ? (totalPaid > 0 ? AMBER_BORDER : RED_BORDER) : MINT_BORDER;
  const badgeText = balanceDue > 0.01 && !isReturned ? (totalPaid > 0 ? AMBER : RED) : SAGE_TEXT;

  doc.setFontSize(6.8);
  const stW = Math.max(15, doc.getTextWidth(statusText) + 5.5);
  doc.setFillColor(...badgeFill);
  doc.setDrawColor(...badgeBorder);
  doc.setLineWidth(0.3);
  doc.roundedRect(sx, y + 6.9, stW, 5.1, 1.3, 1.3, 'FD');
  doc.setTextColor(...badgeText);
  doc.text(statusText, sx + stW / 2, y + 10.4, { align: 'center' });

  y += metaH + 4;

  // 4. UNIFIED ROUNDED INVOICE CARD (Table + Summary + Terms & Signatures)
  const cardTopY = y;
  const cols = [
    { label: '#', w: 7, align: 'center' },
    { label: 'Description of Goods', w: 62, align: 'left' },
    { label: 'HSN', w: 14, align: 'center' },
    { label: 'Qty', w: 9, align: 'center' },
    { label: 'Rate', w: 20, align: 'right' },
    { label: 'Taxable', w: 21, align: 'right' },
    { label: 'CGST', w: 15, align: 'right' },
    { label: 'SGST', w: 15, align: 'right' },
    { label: 'Total', w: 23, align: 'right' }, // sum = 186mm
  ];

  const colEnds = [];
  let accW = margin;
  cols.forEach((c) => {
    accW += c.w;
    colEnds.push(accW);
  });

  // Table header (top-rounded filled pine bar)
  const headH = 8.5;
  doc.setFillColor(...PINE);
  fillTopRoundedRect(doc, margin, y, contentW, headH, cardR);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(255, 255, 255);
  let cx = margin;
  cols.forEach((c, idx) => {
    const tx =
      c.align === 'center' ? cx + c.w / 2 : c.align === 'right' ? cx + c.w - 2.4 : cx + 2.8;
    doc.text(c.label, tx, y + 5.5, { align: c.align });
    cx += c.w;
    if (idx < cols.length - 1) {
      doc.setDrawColor(...HEAD_DIV);
      doc.setLineWidth(0.2);
      doc.line(cx, y + 0.5, cx, y + headH);
    }
  });
  y += headH;

  // Item rows (consistent hairline dividers)
  items.forEach((item, idx) => {
    const qty = Number(item.quantity) || 1;
    const rate = Number(item.unit_price) || 0;
    const gstRate = Number(item.gst_rate ?? 18);
    const halfRate = (gstRate / 2).toFixed(1);
    const taxable = item.taxable_value != null ? Number(item.taxable_value) : rate * qty;
    const cgst = item.cgst_amount != null ? Number(item.cgst_amount) : Math.round(taxable * (gstRate / 200));
    const sgst = item.sgst_amount != null ? Number(item.sgst_amount) : Math.round(taxable * (gstRate / 200));
    const total = item.total_amount != null ? Number(item.total_amount) : taxable + cgst + sgst;
    const warranty = resolveItemWarranty(item);

    const nameLines = doc.splitTextToSize(toTitleCase(item.item_name || 'Product'), cols[1].w - 5.5);
    const serialLine = item.serial_number ? `Serial / IMEI: ${item.serial_number}` : null;
    const serialLines = serialLine ? doc.splitTextToSize(serialLine, cols[1].w - 5.5) : [];
    const warrantyLines = doc.splitTextToSize(`Warranty: ${warranty}`, cols[1].w - 5.5);

    const textBlockH =
      nameLines.length * 3.8 +
      (serialLines.length ? serialLines.length * 3.1 + 0.6 : 0) +
      warrantyLines.length * 3.1;
    const rowH = Math.max(15.5, textBlockH + 5.5);

    // Bottom separator line for row
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.line(margin, y + rowH, pageW - margin, y + rowH);

    // Vertical column dividers
    for (let i = 0; i < colEnds.length - 1; i++) {
      doc.line(colEnds[i], y, colEnds[i], y + rowH);
    }

    const midY = y + rowH / 2 + 1;
    cx = margin;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(String(idx + 1), cx + cols[0].w / 2, midY, { align: 'center' });
    cx += cols[0].w;

    let dy = y + 5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...TEXT);
    doc.text(nameLines, cx + 2.8, dy);
    dy += nameLines.length * 3.8;

    if (serialLines.length) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(...MUTED);
      doc.text(serialLines, cx + 2.8, dy);
      dy += serialLines.length * 3.1 + 0.6;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...SAGE_TEXT);
    doc.text(warrantyLines, cx + 2.8, dy);
    cx += cols[1].w;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(String(item.hsn_code || '8517'), cx + cols[2].w / 2, midY, { align: 'center' });
    cx += cols[2].w;

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...TEXT);
    doc.text(String(qty), cx + cols[3].w / 2, midY, { align: 'center' });
    cx += cols[3].w;

    doc.setFont('helvetica', 'normal');
    doc.text(fmtRs(rate), cx + cols[4].w - 2.4, midY, { align: 'right' });
    cx += cols[4].w;

    doc.text(fmtRs(taxable), cx + cols[5].w - 2.4, midY, { align: 'right' });
    cx += cols[5].w;

    doc.text(fmtRs(cgst), cx + cols[6].w - 2.4, midY - 1.2, { align: 'right' });
    doc.setFontSize(6);
    doc.setTextColor(...MUTED);
    doc.text(`${halfRate}%`, cx + cols[6].w - 2.4, midY + 2.1, { align: 'right' });
    cx += cols[6].w;

    doc.setFontSize(7.5);
    doc.setTextColor(...TEXT);
    doc.text(fmtRs(sgst), cx + cols[7].w - 2.4, midY - 1.2, { align: 'right' });
    doc.setFontSize(6);
    doc.setTextColor(...MUTED);
    doc.text(`${halfRate}%`, cx + cols[7].w - 2.4, midY + 2.1, { align: 'right' });
    cx += cols[7].w;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...PINE);
    doc.text(fmtRs(total), cx + cols[8].w - 2.4, midY, { align: 'right' });

    y += rowH;
  });

  // Pre-compute bottom block heights so we can fill the full A4 page (297mm) cleanly
  const pageH = doc.internal.pageSize.getHeight(); // 297mm
  const bottomFooterH = 7;
  const maxCardBottom = pageH - margin - bottomFooterH; // 278mm

  const leftW = Math.round(contentW * (7 / 12)); // 108mm
  const rightX = margin + leftW;
  const padX = 4.5;

  const wordsLines = doc.splitTextToSize(amountToWords(grandTotal), leftW - padX * 2);
  const warrantyRows = items.slice(0, 4);
  const wBoxH = 9.5 + warrantyRows.length * 4.5 + 4.5;
  const payRowsH = Math.max(1, payments.length) * 4.5;
  const leftContentH = 5.5 + 4.2 + wordsLines.length * 4 + 6 + 4.2 + payRowsH + 4 + wBoxH + 4.5;

  const totalLines = [
    ['Taxable Subtotal:', fmtRs(subtotal)],
    ...(discountAmount > 0 ? [['Discount:', `-${fmtRs(discountAmount)}`]] : []),
    ['CGST:', fmtRs(cgstAmount)],
    ['SGST:', fmtRs(sgstAmount)],
    ...(igstAmount > 0 ? [['IGST:', fmtRs(igstAmount)]] : []),
  ];
  const rightContentH = 6 + totalLines.length * 5 + 3 + 7 + 5.5 + 6 + 4.5;
  const summaryH = Math.max(leftContentH, rightContentH);

  const termsTextMaxW = halfW - padX * 2 - 2;
  const terms = [
    '1. Goods once sold will not be returned or exchanged without original invoice.',
    '2. Warranty on electronics and mobiles is handled by authorized brand service centres.',
    '3. Star Enterprises is not liable for data loss or physical/liquid damage post delivery.',
    '4. All disputes subject to Bhusawal jurisdiction only.',
  ];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  const wrappedTerms = terms.map((t) => doc.splitTextToSize(t, termsTextMaxW));
  const termsTextHeight = wrappedTerms.reduce((acc, lines) => acc + lines.length * 3.1 + 0.5, 0);
  const termsH = Math.max(38, 10 + termsTextHeight + 16);

  // Fill empty A4 vertical space inside the items body with continuous hairline column dividers
  const totalH = 9.5;
  const minTotalTop = maxCardBottom - termsH - summaryH - totalH;
  if (y < minTotalTop) {
    const fillerH = minTotalTop - y;
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    for (let i = 0; i < colEnds.length - 1; i++) {
      doc.line(colEnds[i], y, colEnds[i], y + fillerH);
    }
    y = minTotalTop;
  }

  // Table TOTAL row (soft mint fill + single clean hairline borders)
  const totalQty = items.reduce((acc, it) => acc + (Number(it.quantity) || 1), 0);
  doc.setFillColor(...MINT_SOFT);
  doc.rect(margin, y, contentW, totalH, 'F');
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  doc.line(margin, y, pageW - margin, y);
  doc.line(margin, y + totalH, pageW - margin, y + totalH);
  [2, 3, 4, 5, 6, 7].forEach((i) => doc.line(colEnds[i], y, colEnds[i], y + totalH));

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...PINE);
  doc.text('TOTAL:', colEnds[2] - 2.6, y + 6, { align: 'right' });
  doc.text(String(totalQty), colEnds[2] + cols[3].w / 2, y + 6, { align: 'center' });
  doc.text(fmtRs(subtotal), colEnds[5] - 2.4, y + 6, { align: 'right' });
  doc.text(fmtRs(cgstAmount), colEnds[6] - 2.4, y + 6, { align: 'right' });
  doc.text(fmtRs(sgstAmount), colEnds[7] - 2.4, y + 6, { align: 'right' });
  doc.setFontSize(8.5);
  doc.text(fmtRs(grandTotal), colEnds[8] - 2.4, y + 6.1, { align: 'right' });
  y += totalH;

  // Summary Section (Left 7 cols / Right 5 cols)

  // Center vertical divider + bottom divider
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  doc.line(rightX, y, rightX, y + summaryH);
  doc.line(margin, y + summaryH, pageW - margin, y + summaryH);

  let sumLy = y + 5.8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...SAGE);
  doc.text('AMOUNT IN WORDS', margin + padX, sumLy);
  sumLy += 4.3;

  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(8.2);
  doc.setTextColor(...TEXT);
  doc.text(wordsLines, margin + padX, sumLy);
  sumLy += wordsLines.length * 4 + 2;

  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.22);
  doc.line(margin + padX, sumLy, margin + leftW - padX, sumLy);
  sumLy += 4.6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...SAGE);
  doc.text('PAYMENT DETAILS', margin + padX, sumLy);
  sumLy += 4.3;

  doc.setFontSize(7.8);
  if (payments.length > 0) {
    payments.forEach((p) => {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...TEXT);
      doc.text('Paid via ', margin + padX, sumLy);
      const prefixW = doc.getTextWidth('Paid via ');
      doc.setFont('helvetica', 'bold');
      doc.text(String(p.payment_method || 'cash').toUpperCase(), margin + padX + prefixW, sumLy);
      doc.text(fmtRs(p.amount), margin + leftW - padX, sumLy, { align: 'right' });
      sumLy += 4.5;
    });
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...RED);
    doc.text('Payment Pending', margin + padX, sumLy);
    sumLy += 4.5;
  }
  sumLy += 2.5;

  // Inner rounded warranty card
  const wCardX = margin + padX;
  const wCardW = leftW - padX * 2;
  doc.setFillColor(...MINT_BG);
  doc.setDrawColor(...MINT_BORDER);
  doc.setLineWidth(0.28);
  doc.roundedRect(wCardX, sumLy, wCardW, wBoxH, 1.8, 1.8, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...PINE);
  doc.text('WARRANTY COVERAGE', wCardX + 3, sumLy + 5);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...MINT_BORDER);
  doc.roundedRect(wCardX + wCardW - 28.5, sumLy + 2, 25.5, 4.4, 1.1, 1.1, 'FD');
  doc.setFontSize(5.5);
  doc.setTextColor(...SAGE_TEXT);
  doc.text('GENUINE WARRANTY', wCardX + wCardW - 15.75, sumLy + 4.95, { align: 'center' });

  let wy = sumLy + 10.5;
  doc.setFontSize(7.2);
  warrantyRows.forEach((it) => {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...TEXT);
    doc.text(toTitleCase(it.item_name || '').slice(0, 32), wCardX + 3, wy);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...PINE);
    doc.text(resolveItemWarranty(it), wCardX + wCardW - 3, wy, { align: 'right' });
    wy += 4.5;
  });

  doc.setDrawColor(...MINT_BORDER);
  doc.setLineWidth(0.2);
  doc.line(wCardX + 3, wy - 1.8, wCardX + wCardW - 3, wy - 1.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(...MUTED);
  doc.text(`Valid from ${formatDate(invoiceDetail.created_at, false)}`, wCardX + 3, wy + 1.8);

  // Right column: Totals
  let sy = y + 6;
  const rPadX = rightX + padX;
  const rRight = pageW - margin - padX;
  doc.setFontSize(8);
  totalLines.forEach(([k, v]) => {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...MUTED);
    doc.text(k, rPadX, sy);
    doc.setTextColor(...TEXT);
    doc.text(v, rRight, sy, { align: 'right' });
    sy += 5;
  });

  doc.setDrawColor(...PINE);
  doc.setLineWidth(0.55);
  doc.line(rPadX, sy - 1.5, rRight, sy - 1.5);
  sy += 4.8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...PINE);
  doc.text('Grand Total:', rPadX, sy);
  doc.text(fmtRs(grandTotal), rRight, sy, { align: 'right' });
  sy += 6;

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...MUTED);
  doc.text('Amount Paid:', rPadX, sy);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...TEXT);
  doc.text(fmtRs(totalPaid), rRight, sy, { align: 'right' });
  sy += 5.5;

  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  doc.line(rPadX, sy - 2.6, rRight, sy - 2.6);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...TEXT);
  doc.text('Balance Due:', rPadX, sy + 1.6);
  doc.setTextColor(...(balanceDue > 0.01 ? RED : SAGE));
  doc.text(balanceDue > 0.01 ? fmtRs(balanceDue) : 'Rs. 0 (Settled)', rRight, sy + 1.6, { align: 'right' });

  y += summaryH;

  // Terms & Signatures section (wrapped cleanly inside left half!)
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  doc.line(margin + halfW, y + 2, margin + halfW, y + termsH - 2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.setTextColor(...PINE);
  doc.text('TERMS & CONDITIONS:', margin + padX, y + 5.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(...MUTED);
  let ty = y + 10;
  wrappedTerms.forEach((lines) => {
    doc.text(lines, margin + padX, ty);
    ty += lines.length * 3.1 + 0.5;
  });

  // Right side: For Store + Signatory
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  const forLabel = 'For ';
  const storeLabel = toTitleCase(store.name || 'Star Enterprises');
  const fullForW = doc.getTextWidth(forLabel + storeLabel);
  const startForX = pageW - margin - padX - fullForW;
  doc.text(forLabel, startForX, y + 6);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...PINE);
  doc.text(storeLabel, startForX + doc.getTextWidth(forLabel), y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(...MUTED);
  doc.text('Authorized Signatory & Seal', pageW - margin - padX, y + 9.6, { align: 'right' });

  const sigY = y + termsH - 7.5;
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.line(margin + padX, sigY, margin + padX + 44, sigY);
  doc.setFontSize(7);
  doc.setTextColor(...MUTED);
  doc.text('Customer Signature', margin + padX + 22, sigY + 3.8, { align: 'center' });

  doc.setDrawColor(...PINE);
  doc.setLineWidth(0.45);
  doc.line(pageW - margin - padX - 44, sigY, pageW - margin - padX, sigY);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...PINE);
  doc.text('Authorized Signatory', pageW - margin - padX - 22, sigY + 3.8, { align: 'center' });

  // Single smooth rounded outer border wrapping the entire unified invoice card!
  const cardTotalH = y + termsH - cardTopY;
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, cardTopY, contentW, cardTotalH, cardR, cardR, 'S');

  // Subtle Full-A4 Footer Line
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...MUTED);
  doc.text(
    `Thank you for shopping with ${toTitleCase(store.name || 'Star Enterprises')}  •  Computer-generated GST Tax Invoice`,
    pageW / 2,
    y + termsH + 5,
    { align: 'center' }
  );

  const safeNum = String(invoiceDetail.invoice_number || 'Bill').replace(/[^a-zA-Z0-9_-]/g, '-');
  const filename = `Star-Invoice-${safeNum}.pdf`;
  const blob = doc.output('blob');
  const file = new File([blob], filename, { type: 'application/pdf' });

  return { doc, blob, file, filename, store, grandTotal, totalPaid, balanceDue };
}

/** Downloads the invoice PDF straight to the user's device. */
export async function downloadInvoicePdf(invoiceDetail) {
  const { doc, filename } = await generateInvoicePdf(invoiceDetail);
  doc.save(filename);
  return filename;
}

/**
 * Shares the real PDF file via the native share sheet on mobile (allowing direct WhatsApp attachment),
 * or downloads the PDF and opens the customer's WhatsApp chat on desktop browsers.
 */
export async function shareOrSendInvoicePdf(invoiceDetail, { onShared, onFallbackDownload } = {}) {
  const { doc, file, filename, store, grandTotal, totalPaid, balanceDue } =
    await generateInvoicePdf(invoiceDetail);

  const shareText = buildWhatsAppMessage(invoiceDetail, store, grandTotal, totalPaid, balanceDue);

  if (typeof navigator !== 'undefined' && typeof navigator.canShare === 'function') {
    try {
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `Invoice #${invoiceDetail.invoice_number}`,
          text: shareText,
        });
        onShared?.(filename);
        return 'shared';
      }
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
    }
  }

  doc.save(filename);
  const cleanPhone = (invoiceDetail.customer_phone || '').replace(/\D/g, '');
  const phoneWithCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
  const url = phoneWithCountry
    ? `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(shareText)}`
    : `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
  onFallbackDownload?.(filename);
  return 'downloaded';
}
