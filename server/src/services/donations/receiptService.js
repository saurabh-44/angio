import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import { User } from '../../models/User.js';
import { HttpError } from '../../utils/httpError.js';
import { getDonation } from './donationService.js';

// Layout and wording follow the Foundation's own "Invoice Format.xlsx".
// The registration numbers are statutory: change them only on the
// Foundation's instruction.
const FOUNDATION = 'EPCPL Environ Foundation';
const REGISTRATION = [
  'Licence Number: 163011',
  'NITI Aayog Number: GJ/2025/0503076',
  'CIN: U88900GJ2025NPL157614',
];
const TAX_LINES = [
  '12A (Provisional) URN: AAICE5731FE20241   |   Valid up to: 2027-28',
  '80G (Provisional) URN: AAICE5731FF20251   |   Valid up to: 2027-28',
  'PAN: AAICE5731F',
];
const ADDRESS = '1103, Ganesh Glory, Jagatpur-Chenpur Road, SG Highway, Gota, Ahmedabad - 382481.';
const LOGO = fileURLToPath(new URL('../../assets/environ-logo.png', import.meta.url));

const METHOD_LABELS = {
  cash: 'Cash',
  upi: 'UPI',
  bank_transfer: 'Bank transfer',
  cheque: 'Cheque',
  online: 'Online (Razorpay)',
  other: 'Other',
};

const GREEN = '#548235';

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen',
  'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const UNITS = [[10_000_000, 'Crore'], [100_000, 'Lakh'], [1000, 'Thousand'], [100, 'Hundred']];

function words(n) {
  for (const [size, label] of UNITS) {
    if (n >= size) return `${words(Math.floor(n / size))} ${label} ${words(n % size)}`.trim();
  }
  return (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`).trim();
}

// Indian numbering: 150000.5 → "Rupees One Lakh Fifty Thousand and Fifty Paise Only".
export function amountInWords(amount) {
  const totalPaise = Math.round(amount * 100);
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;
  return `Rupees ${words(rupees) || 'Zero'}${paise ? ` and ${words(paise)} Paise` : ''} Only`;
}

// Built only from the donation's immutable id (creation day in IST + the
// order suffix the sponsor sees), so every re-download carries the same number.
export function receiptNumber(donationId) {
  const day = donationId.getTimestamp().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return `EEF/${day.replaceAll('-', '')}/${String(donationId).slice(-6).toUpperCase()}`;
}

function formatDay(date) {
  return new Date(date).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

function formatAddress(a) {
  if (!a) return '';
  const cityPin = [a.city, a.pinCode].filter(Boolean).join(' - ');
  return [a.line1, a.line2, cityPin, a.state, a.country].filter(Boolean).join(', ');
}

// Returns a finished one-page A4 PDF stream. Read access follows
// getDonation: sponsors get their own donations, the NGO admin gets any.
export async function buildDonationReceipt({ id, actor }) {
  const donation = await getDonation({ id, actor });
  if (donation.status !== 'paid') {
    throw HttpError.badRequest('A receipt is available only after the payment is received');
  }
  // Offline donations have no billing address; use the sponsor's saved one.
  const billed = formatAddress(donation.billingAddress);
  const saved = billed
    ? null
    : await User.findById(donation.donor?._id).select('address').lean();

  const paidOn = formatDay(donation.paidAt);
  const paymentId = donation.razorpay?.paymentId;
  return renderReceipt([
    ['Receipt No.', receiptNumber(donation._id)],
    ['Date', paidOn],
    ['Received with thanks from', donation.donor?.name ?? ''],
    ['Address', billed || formatAddress(saved?.address)],
    [
      'Amount received (Rs.)',
      donation.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    ],
    ['Amount in words', amountInWords(donation.amount)],
    // The app does not collect PAN; left blank to fill in by hand.
    ['PAN (if any)', ''],
    ['Mode of Payment', METHOD_LABELS[donation.method] ?? donation.method],
    ['Bank & Date of transaction', paymentId ? `Razorpay ${paymentId}, ${paidOn}` : paidOn],
    ['Purpose of donation', 'Towards the objects and charitable activities of the Foundation'],
  ]);
}

// shortcut: Helvetica covers Latin text only, embed a Unicode font if
// sponsors start registering names in Hindi or Gujarati script.
function renderReceipt(rows) {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 40,
    info: { Title: 'Donation Receipt', Author: FOUNDATION },
  });
  const left = 40;
  const width = doc.page.width - left * 2;
  const tableX = 85;
  const tableWidth = doc.page.width - tableX * 2;
  const labelWidth = 170;
  const valueWidth = tableWidth - labelWidth;
  const pad = 6;

  doc.font('Helvetica-Bold').fontSize(24).fillColor('#000000')
    .text(FOUNDATION, left, 40, { width, align: 'center' });
  doc.font('Helvetica').fontSize(11).fillColor('#404040')
    .text('(A company registered under Section 8 of the Companies Act, 2013)', { width, align: 'center' });

  doc.fillColor('#000000').text(REGISTRATION.join('\n'), left, 104, { lineGap: 3 });
  doc.image(LOGO, left + width - 125, 102, { width: 125 });

  doc.font('Helvetica-Bold').fontSize(18).fillColor(GREEN)
    .text('DONATION RECEIPT', left, 176, { width, align: 'center' });

  doc.font('Helvetica').fontSize(11).fillColor('#000000').strokeColor('#000000').lineWidth(0.75);
  let y = 212;
  for (const [label, value] of rows) {
    const textWidth = valueWidth - pad * 2;
    const textHeight = doc.heightOfString(value || ' ', { width: textWidth });
    const height = Math.max(28, textHeight + pad * 2);
    doc.rect(tableX, y, labelWidth, height).stroke();
    doc.rect(tableX + labelWidth, y, valueWidth, height).stroke();
    doc.text(label, tableX + pad, y + (height - doc.currentLineHeight()) / 2);
    doc.text(value, tableX + labelWidth + pad, y + (height - textHeight) / 2, { width: textWidth });
    y += height;
  }

  doc.text(
    'We sincerely acknowledge the receipt of the above donation, which will be utilised solely for ' +
      'the charitable objects of the Foundation. Being a Section 8 company, no part of the income or ' +
      'property of the Foundation is distributable as dividend or profit to its members.',
    tableX,
    y + 16,
    { width: tableWidth },
  );
  doc.moveDown(1).text(TAX_LINES.join('\n'), { width: tableWidth, lineGap: 3 });
  doc.moveDown(1).font('Helvetica-Bold').fillColor(GREEN)
    .text('Thank you for your generous support towards a greener, sustainable future', {
      width: tableWidth,
      align: 'center',
    });

  // Signature block + address stay together; a very long donor address
  // moves them to a second page instead of splitting them.
  const footerHeight = 100;
  const footerY = doc.page.height - 40 - footerHeight;
  if (doc.y + 12 > footerY) doc.addPage();
  const signX = tableX + tableWidth - 170;
  doc.font('Helvetica').fillColor('#000000')
    .text(`For ${FOUNDATION}`, signX, footerY, { width: 170, align: 'center' })
    .text('Authorised Signatory', signX, footerY + 54, { width: 170, align: 'center' })
    .fontSize(10)
    .text(ADDRESS, left, footerY + 84, { width, align: 'center' });

  doc.end();
  return doc;
}
