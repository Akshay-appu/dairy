import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type {
  CustomerBill,
  CustomerKhataSummary,
  DailyGallaSummary,
} from '../db/customerBillsRepo';
import type { HarvestGrade, HarvestPrebook, MandiUnit } from '../db/mandiPrebookRepo';
import {
  buildPassportQrPayload,
  type PassportGrade,
  type PassportUnit,
  type SafeHarvestPassport,
} from '../db/passportRepo';
import type { Copy, Language } from '../i18n/copy';
import { languageToVaaniLang } from '../i18n/LanguageContext';
import {
  buildUpiPayUri,
  formatUpiPaymentSection,
  getUpiUiStrings,
} from './upiService';
import type { VaaniLang } from '../vaani/types';
import {
  formatReturnDeadlineDisplay,
  type ResolvedShopIdentity,
  type SharedCustomerBillPayload,
} from '../utils/billing';
import { formatINR, formatShortDate, todayDateString } from '../utils/format';

function escapeHtml(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeFilenamePart(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return cleaned || 'bsdiary';
}

function formatReceiptDateTime(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getContainerDisplayName(bill: SharedCustomerBillPayload, t: Copy): string {
  const qty = bill.containerQty ?? 0;
  if (bill.containerType === 'crate') {
    return qty === 1 ? t.billContainerCrate : t.billContainerCrates;
  }
  return qty === 1 ? t.billContainerGunnyBag : t.billContainerGunnyBags;
}

export function printHtmlOnWeb(html: string): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  try {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentWindow?.document;
    if (frameDoc) {
      frameDoc.open();
      frameDoc.write(html);
      frameDoc.close();
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          window.print();
        } finally {
          setTimeout(() => {
            if (iframe.parentNode) {
              iframe.parentNode.removeChild(iframe);
            }
          }, 1500);
        }
      }, 200);
      return;
    }
  } catch {
    // Fallback to printing current window
  }

  try {
    window.print();
  } catch {
    // Ignore print failures in restricted embedded webviews
  }
}

function resolveVaaniLangFromLocale(locale: string, fallback: Language = 'en'): VaaniLang {
  const lower = (locale || '').toLowerCase();
  if (lower.startsWith('kn')) return 'kn-IN';
  if (lower.startsWith('te')) return 'te-IN';
  if (lower.startsWith('ta')) return 'ta-IN';
  if (lower.startsWith('ml')) return 'ml-IN';
  if (lower.startsWith('hi')) return 'hi-IN';
  return languageToVaaniLang(fallback);
}

function resolveBillUpiPayAmount(bill: SharedCustomerBillPayload): number {
  if (bill.paymentMethod === 'split') {
    if (bill.upiPaidAmount != null && Number.isFinite(bill.upiPaidAmount)) {
      return Math.max(0, Math.round(bill.upiPaidAmount * 100) / 100);
    }
    const base =
      bill.paymentMode === 'partial' && (bill.paidAmount ?? 0) > 0
        ? bill.paidAmount ?? 0
        : bill.totalAmount;
    const cash = Math.max(0, bill.cashPaidAmount ?? 0);
    return Math.max(0, Math.round((base - cash) * 100) / 100);
  }
  if (bill.paymentMode === 'partial' && (bill.paidAmount ?? 0) > 0) {
    return bill.paidAmount ?? 0;
  }
  if (bill.paymentMode === 'udhaar' && (bill.balanceDue ?? 0) > 0) {
    return bill.balanceDue ?? 0;
  }
  return bill.totalAmount;
}

export function buildCustomerBillHtml(
  bill: SharedCustomerBillPayload,
  locale: string,
  t: Copy,
  language: Language = 'en',
  vaaniLang?: VaaniLang
): string {
  const activeVaaniLang = vaaniLang ?? languageToVaaniLang(language);
  const upiUi = getUpiUiStrings(activeVaaniLang);
  const upiPayAmount = resolveBillUpiPayAmount(bill);
  const upiPayUri =
    bill.upiId?.trim() && upiPayAmount > 0
      ? buildUpiPayUri({
          upiId: bill.upiId,
          payeeName: bill.shopName,
          amount: upiPayAmount,
          note: bill.billCode,
        })
      : '';
  const upiPaymentBoxHtml = upiPayUri
    ? `<div style="margin-top:14px;padding:12px 14px;border-radius:10px;background:#F0FDF4;border:1.5px solid #86EFAC;color:#14532D;">
         <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
           <span style="font-size:12px;font-weight:800;text-transform:uppercase;color:#15803D;">${escapeHtml(upiUi.payDirectHeading)}</span>
           <span style="display:inline-block;background:#DCFCE7;color:#15803D;border:1px solid #86EFAC;border-radius:999px;padding:2px 8px;font-size:10px;font-weight:800;">${escapeHtml(upiUi.zeroFeeBadge)}</span>
         </div>
         <div style="font-size:13px;font-weight:700;">${escapeHtml(upiUi.upiIdShortLabel)}: ${escapeHtml(bill.upiId)}</div>
         <div style="font-size:11px;color:#166534;margin-top:2px;">${escapeHtml(upiUi.zeroFeeNote)}</div>
         <div style="margin-top:8px;">
           <a href="${escapeHtml(upiPayUri)}" style="display:inline-block;background:#1B5E20;color:#FFFFFF;text-decoration:none;font-size:12px;font-weight:800;padding:7px 12px;border-radius:8px;">${escapeHtml(upiUi.payNowLinkLabel)} (${escapeHtml(formatINR(upiPayAmount))})</a>
         </div>
         <div style="font-size:10px;color:#475569;margin-top:5px;word-break:break-all;">${escapeHtml(upiPayUri)}</div>
       </div>`
    : '';
  const rowsHtml = bill.items
    .map(
      (it, idx) => `
      <tr>
        <td style="padding:8px 6px;border-bottom:1px solid #E5EFE7;">${idx + 1}. ${escapeHtml(it.name)}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #E5EFE7;text-align:center;">${it.qty}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #E5EFE7;text-align:right;font-weight:700;">${escapeHtml(formatINR(it.price))}</td>
      </tr>`
    )
    .join('');

  const hasDiscount = (bill.discountAmount ?? 0) > 0;
  const hasDeposit = (bill.containerQty ?? 0) > 0 && (bill.containerDepositTotal ?? 0) > 0;
  const hasWalletUsed = (bill.walletUsed ?? 0) > 0;
  const hasWalletCredited = (bill.walletCredited ?? 0) > 0;
  const hasPartialOrUdhaar =
    bill.paymentMode === 'partial' ||
    bill.paymentMode === 'udhaar' ||
    (bill.balanceDue ?? 0) > 0;

  const discountHtml = hasDiscount
    ? `<div style="display:flex;justify-content:space-between;margin-top:10px;font-size:13px;color:#5C6F62;">
         <span>${escapeHtml(t.billSubtotalLabel)}</span>
         <span style="text-decoration:line-through;">${escapeHtml(formatINR(bill.subtotalAmount ?? bill.totalAmount))}</span>
       </div>
       <div style="display:flex;justify-content:space-between;margin-top:4px;font-size:13px;font-weight:700;color:#15803D;">
         <span>${escapeHtml(t.billClearanceSavingsLabel)}</span>
         <span>-${escapeHtml(formatINR(bill.discountAmount ?? 0))}</span>
       </div>`
    : '';

  const walletUsedLineHtml = hasWalletUsed
    ? `<div style="display:flex;justify-content:space-between;margin-top:5px;font-size:13px;font-weight:700;color:#0F766E;">
         <span>${escapeHtml(t.walletUsedLabel)}</span>
         <span>-${escapeHtml(formatINR(bill.walletUsed ?? 0))}</span>
       </div>`
    : '';

  const walletSummaryHtml =
    hasWalletUsed || hasWalletCredited
      ? `<div style="margin-top:12px;padding:10px 14px;border-radius:10px;background:#F0FDFA;border:1.5px solid #5EEAD4;color:#115E59;">
           <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#0F766E;margin-bottom:4px;">${escapeHtml(t.walletReceiptHeading)}</div>
           ${
             hasWalletUsed
               ? `<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;">
                    <span>${escapeHtml(t.walletUsedLabel)}</span>
                    <span>-${escapeHtml(formatINR(bill.walletUsed ?? 0))}</span>
                  </div>`
               : ''
           }
           ${
             hasWalletCredited
               ? `<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:800;color:#0F766E;margin-top:2px;">
                    <span>${escapeHtml(t.walletCreditedLabel)}</span>
                    <span>+${escapeHtml(formatINR(bill.walletCredited ?? 0))}</span>
                  </div>`
               : ''
           }
           ${
             bill.walletBalanceAfter != null
               ? `<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:800;margin-top:4px;padding-top:4px;border-top:1px solid #99F6E4;">
                    <span>${escapeHtml(t.walletUpdatedBalanceLabel)}</span>
                    <span>${escapeHtml(formatINR(bill.walletBalanceAfter))}</span>
                  </div>`
               : ''
           }
         </div>`
      : '';

  const depositContainerName = getContainerDisplayName(bill, t);
  const depositHtml = hasDeposit
    ? `<div style="margin-top:14px;padding:12px 14px;border-radius:10px;background:#EFF6FF;border:1.5px solid #93C5FD;color:#1E3A8A;">
         <div style="font-size:12px;font-weight:800;text-transform:uppercase;color:#1D4ED8;margin-bottom:4px;">${escapeHtml(t.billDepositTokenTitle)}</div>
         <div style="font-size:14px;font-weight:800;">
           ${bill.containerQty} ${escapeHtml(depositContainerName)} &times; ${escapeHtml(formatINR(bill.containerDepositPerUnit ?? 0))} = ${escapeHtml(formatINR(bill.containerDepositTotal ?? 0))}
         </div>
         ${
           bill.containerReturnBy
             ? `<div style="font-size:12px;margin-top:4px;"><strong>${escapeHtml(t.billDepositReturnByShort)}:</strong> ${escapeHtml(formatReturnDeadlineDisplay(bill.containerReturnBy, locale))}</div>`
             : ''
         }
         <div style="font-size:12px;font-weight:700;color:#1D4ED8;margin-top:4px;">
           ${escapeHtml(t.billDepositTokenRefundLine.replace('{amount}', formatINR(bill.containerDepositTotal ?? 0)))}
         </div>
       </div>`
    : '';

  const hasSplitBreakdown =
    bill.paymentMethod === 'split' && (bill.cashPaidAmount ?? 0) > 0;
  const splitCashVal = Math.max(0, bill.cashPaidAmount ?? 0);
  const splitUpiVal = resolveBillUpiPayAmount(bill);

  const splitBreakdownHtml = hasSplitBreakdown
    ? `<div style="margin-top:12px;padding:10px 14px;border-radius:10px;background:#EFF6FF;border:1.5px solid #93C5FD;color:#1E3A8A;">
         <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#1D4ED8;margin-bottom:6px;">${escapeHtml(upiUi.splitReceiptHeading)}</div>
         <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;">
           <span>${escapeHtml(upiUi.splitBillTotalLabel)}</span>
           <span>${escapeHtml(formatINR(bill.totalAmount))}</span>
         </div>
         <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:800;color:#15803D;margin-top:3px;">
           <span>${escapeHtml(upiUi.splitCashPaidLabel)}</span>
           <span>${escapeHtml(formatINR(splitCashVal))}</span>
         </div>
         <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:800;color:#1D4ED8;margin-top:3px;">
           <span>${escapeHtml(upiUi.splitUpiShortLabel)}</span>
           <span>${escapeHtml(formatINR(splitUpiVal))}</span>
         </div>
       </div>`
    : '';

  const paymentSummaryHtml = hasPartialOrUdhaar
    ? `<div style="margin-top:12px;padding:10px 14px;border-radius:10px;background:#FFFBEB;border:1.5px solid #FCD34D;">
         <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#92400E;margin-bottom:6px;">${escapeHtml(t.billPaymentSummaryTitle)}</div>
         <div style="display:flex;justify-content:space-between;font-size:14px;font-weight:800;">
           <span style="color:#15803D;">${escapeHtml(t.billPaidShort)}: ${escapeHtml(formatINR(bill.paidAmount ?? 0))}</span>
           <span style="color:#B45309;">${escapeHtml(t.billDueShort)}: ${escapeHtml(formatINR(bill.balanceDue ?? 0))}</span>
         </div>
       </div>`
    : `<div style="margin-top:12px;padding:8px 14px;border-radius:10px;background:#F0FDF4;border:1px solid #BBF7D0;display:flex;justify-content:space-between;font-size:13px;font-weight:700;color:#15803D;">
         <span>${escapeHtml(t.billPaidShort)}: ${escapeHtml(formatINR(bill.paidAmount ?? bill.totalAmount))}</span>
         <span>${escapeHtml(t.billDueShort)}: ${escapeHtml(formatINR(0))}</span>
       </div>`;

  const ownerParts = [
    bill.ownerName ? `${escapeHtml(t.billOwnerLabel)}: ${escapeHtml(bill.ownerName)}` : '',
    bill.shopPhone ? `${escapeHtml(t.billPhoneLabel)}: ${escapeHtml(bill.shopPhone)}` : '',
  ].filter(Boolean);

  return `<!DOCTYPE html>
<html lang="${escapeHtml(language)}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(bill.billCode)} - ${escapeHtml(bill.shopName)}</title>
  <style>
    @page { size: auto; margin: 14mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #16241B; margin: 0; padding: 0; }
    .wrap { max-width: 560px; margin: 0 auto; border: 1.5px solid #CBE0CF; border-radius: 14px; overflow: hidden; }
    .hdr { background: #1B5E20; color: #FFFFFF; padding: 18px 20px; }
    .hdr .shop { margin: 0; font-size: 22px; font-weight: 800; }
    .hdr .owner { margin: 4px 0 0; font-size: 13px; font-weight: 600; color: #E8F5E9; }
    .hdr .sub { margin: 6px 0 0; font-size: 11px; color: #C8E6C9; }
    .meta { padding: 14px 20px; background: #F4FAF5; border-bottom: 1px solid #DCECE0; font-size: 13px; line-height: 1.7; }
    .tbl { width: 100%; border-collapse: collapse; font-size: 13px; }
    .tbl th { text-align: left; padding: 10px 6px; background: #F8FBF8; border-bottom: 1.5px solid #CBE0CF; color: #2E7D32; }
    .body { padding: 14px 20px; }
    .total { display: flex; justify-content: space-between; align-items: center; margin-top: 14px; padding-top: 12px; border-top: 2px solid #1B5E20; font-size: 18px; font-weight: 800; color: #1B5E20; }
    .ftr { padding: 12px 20px; text-align: center; font-size: 11px; color: #5C6F62; background: #F9FCF9; border-top: 1px solid #E5EFE7; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hdr">
      <div class="shop">${escapeHtml(bill.shopName)}</div>
      ${ownerParts.length > 0 ? `<div class="owner">${ownerParts.join(' &middot; ')}</div>` : ''}
      <div class="sub">${escapeHtml(t.webReceiptTitle)} &middot; ${escapeHtml(t.billNumberLabel)}: ${escapeHtml(bill.billCode)}</div>
    </div>
    <div class="meta">
      ${bill.customerName ? `<div><strong>${escapeHtml(t.webReceiptCustomerLabel)}:</strong> ${escapeHtml(bill.customerName)}</div>` : ''}
      <div><strong>${escapeHtml(t.webReceiptDateLabel)}:</strong> ${escapeHtml(formatReceiptDateTime(bill.date, locale))}</div>
      ${bill.upiId ? `<div><strong>UPI:</strong> ${escapeHtml(bill.upiId)}</div>` : ''}
    </div>
    <div class="body">
      <table class="tbl">
        <thead>
          <tr>
            <th>${escapeHtml(t.webReceiptItemCol)}</th>
            <th style="text-align:center;">${escapeHtml(t.webReceiptQtyCol)}</th>
            <th style="text-align:right;">${escapeHtml(t.webReceiptPriceCol)}</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      ${discountHtml}
      ${walletUsedLineHtml}
      ${depositHtml}
      <div class="total">
        <span>${escapeHtml(t.webReceiptGrandTotal)}</span>
        <span>${escapeHtml(formatINR(bill.totalAmount))}</span>
      </div>
      ${paymentSummaryHtml}
      ${splitBreakdownHtml}
      ${walletSummaryHtml}
      ${upiPaymentBoxHtml}
    </div>
    <div class="ftr">${escapeHtml(t.webReceiptPoweredBy)}</div>
  </div>
</body>
</html>`;
}

export async function shareCustomerBillPdf(
  bill: SharedCustomerBillPayload,
  locale: string,
  t: Copy,
  language: Language = 'en',
  vaaniLang?: VaaniLang
): Promise<void> {
  const html = buildCustomerBillHtml(bill, locale, t, language, vaaniLang);

  if (Platform.OS === 'web') {
    printHtmlOnWeb(html);
    return;
  }

  const { uri } = await Print.printToFileAsync({ html, base64: false });
  const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  let finalUri = uri;

  if (baseDir) {
    const safeCode = sanitizeFilenamePart(bill.billCode);
    const namedUri = `${baseDir}BhoomiShakti-Bill-${safeCode}.pdf`;
    try {
      await FileSystem.deleteAsync(namedUri, { idempotent: true });
      await FileSystem.moveAsync({ from: uri, to: namedUri });
      finalUri = namedUri;
    } catch {
      finalUri = uri;
    }
  }

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error(t.exportSharingUnavailable);
  }

  await Sharing.shareAsync(finalUri, {
    mimeType: 'application/pdf',
    dialogTitle: t.billSharePdfDialogTitle,
    UTI: 'com.adobe.pdf',
  });
}

export function normalizeWhatsAppPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

export function buildCustomerBillWhatsAppUrl(params: {
  phone?: string;
  bill: SharedCustomerBillPayload;
  billQrUrl: string;
  locale: string;
  t: Copy;
  vaaniLang?: VaaniLang;
}): string {
  const { phone, bill, billQrUrl, locale, t, vaaniLang } = params;
  const activeVaaniLang = vaaniLang ?? resolveVaaniLangFromLocale(locale);
  const lines: string[] = [
    bill.shopName,
    `${t.billNumberLabel}: ${bill.billCode}`,
  ];
  if (bill.ownerName) {
    lines.push(`${t.billOwnerLabel}: ${bill.ownerName}`);
  }
  if (bill.shopPhone) {
    lines.push(`${t.billPhoneLabel}: ${bill.shopPhone}`);
  }
  if (bill.customerName) {
    lines.push(`${t.webReceiptCustomerLabel}: ${bill.customerName}`);
  }
  lines.push(`${t.webReceiptDateLabel}: ${formatShortDate(bill.date, locale)}`);
  lines.push('');

  bill.items.forEach((item, idx) => {
    lines.push(`${idx + 1}. ${item.name} - ${formatINR(item.price)}`);
  });

  if ((bill.discountAmount ?? 0) > 0) {
    lines.push(`${t.billClearanceSavingsLabel}: -${formatINR(bill.discountAmount ?? 0)}`);
  }

  if ((bill.walletUsed ?? 0) > 0) {
    lines.push(`${t.walletUsedLabel}: -${formatINR(bill.walletUsed ?? 0)}`);
  }

  if ((bill.containerQty ?? 0) > 0 && (bill.containerDepositTotal ?? 0) > 0) {
    const containerName = getContainerDisplayName(bill, t);
    lines.push(
      `${t.billDepositTokenTitle}: ${bill.containerQty} ${containerName} (${formatINR(bill.containerDepositTotal ?? 0)})`
    );
  }

  lines.push('');
  lines.push(`${t.webReceiptGrandTotal}: ${formatINR(bill.totalAmount)}`);

  if (
    bill.paymentMode === 'partial' ||
    bill.paymentMode === 'udhaar' ||
    (bill.balanceDue ?? 0) > 0
  ) {
    lines.push(
      `${t.billPaidShort}: ${formatINR(bill.paidAmount ?? 0)} | ${t.billDueShort}: ${formatINR(bill.balanceDue ?? 0)}`
    );
  }

  if ((bill.walletCredited ?? 0) > 0) {
    lines.push(`${t.walletCreditedLabel}: +${formatINR(bill.walletCredited ?? 0)}`);
  }
  if (
    bill.walletBalanceAfter != null &&
    ((bill.walletUsed ?? 0) > 0 || (bill.walletCredited ?? 0) > 0)
  ) {
    lines.push(`${t.walletUpdatedBalanceLabel}: ${formatINR(bill.walletBalanceAfter)}`);
  }

  const upiUi = getUpiUiStrings(activeVaaniLang);
  if (bill.paymentMethod === 'split' && (bill.cashPaidAmount ?? 0) > 0) {
    const splitUpiRem = resolveBillUpiPayAmount(bill);
    lines.push(
      `${upiUi.splitReceiptHeading}: ${upiUi.splitCashPaidLabel} ${formatINR(bill.cashPaidAmount ?? 0)} | ${upiUi.splitUpiShortLabel} ${formatINR(splitUpiRem)}`
    );
  }

  const upiPayAmount = resolveBillUpiPayAmount(bill);
  if (bill.upiId?.trim() && upiPayAmount > 0) {
    const upiSection = formatUpiPaymentSection(
      {
        upiId: bill.upiId,
        payeeName: bill.shopName,
        amount: upiPayAmount,
        note: bill.billCode,
      },
      activeVaaniLang
    );
    if (upiSection) {
      lines.push('');
      lines.push(upiSection);
    }
  }

  if (billQrUrl) {
    lines.push('');
    lines.push(`${t.billWhatsappLinkLabel}: ${billQrUrl}`);
  }

  lines.push(t.webReceiptPoweredBy);

  const normalizedPhone = phone ? normalizeWhatsAppPhone(phone) : '';
  const encodedText = encodeURIComponent(lines.join('\n'));
  return normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}

export type FreshStockPdfItem = {
  name: string;
  rate: number | null;
  unitLabel: string;
};

export function buildFreshStockHtml(params: {
  shopIdentity: ResolvedShopIdentity;
  locationLabel?: string;
  dateFormatted: string;
  items: FreshStockPdfItem[];
  pickupNote?: string;
  t: Copy;
  language: Language;
}): string {
  const { shopIdentity, locationLabel, dateFormatted, items, pickupNote, t, language } = params;

  const rowsHtml = items
    .map((item, idx) => {
      const rateDisplay =
        item.rate !== null && item.rate > 0
          ? `${escapeHtml(formatINR(item.rate))} / ${escapeHtml(item.unitLabel)}`
          : `<span style="color:#5C6F62;font-weight:600;">${escapeHtml(t.freshStockRateOnRequest)}</span>`;
      return `
      <tr>
        <td style="padding:10px 8px;border-bottom:1px solid #E5EFE7;text-align:center;color:#2E7D32;font-weight:700;width:36px;">${idx + 1}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #E5EFE7;font-weight:700;color:#16241B;">${escapeHtml(item.name)}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #E5EFE7;text-align:right;font-weight:800;color:#1B5E20;white-space:nowrap;">${rateDisplay}</td>
      </tr>`;
    })
    .join('');

  const ownerLineParts = [
    shopIdentity.ownerName ? `${escapeHtml(t.billOwnerLabel)}: ${escapeHtml(shopIdentity.ownerName)}` : '',
    shopIdentity.shopPhone ? `${escapeHtml(t.billPhoneLabel)}: ${escapeHtml(shopIdentity.shopPhone)}` : '',
  ].filter(Boolean);

  return `<!DOCTYPE html>
<html lang="${escapeHtml(language)}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(t.freshStockTitle)} - ${escapeHtml(shopIdentity.shopName)}</title>
  <style>
    @page { size: auto; margin: 14mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #16241B; margin: 0; padding: 0; }
    .wrap { max-width: 580px; margin: 0 auto; border: 1.5px solid #CBE0CF; border-radius: 16px; overflow: hidden; }
    .hdr { background: #1B5E20; color: #FFFFFF; padding: 20px 22px; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .badge { display: inline-block; background: rgba(255,255,255,0.16); border: 1px solid rgba(255,255,255,0.3); border-radius: 8px; padding: 4px 10px; font-size: 11px; font-weight: 800; letter-spacing: 0.4px; margin-bottom: 6px; }
    .shop { margin: 0; font-size: 22px; font-weight: 800; line-height: 1.25; }
    .owner { margin: 5px 0 0; font-size: 13px; font-weight: 600; color: #E8F5E9; }
    .date-pill { background: rgba(255,255,255,0.16); border: 1px solid rgba(255,255,255,0.3); border-radius: 10px; padding: 7px 11px; font-size: 12px; font-weight: 800; white-space: nowrap; text-align: right; }
    .meta { padding: 12px 22px; background: #F4FAF5; border-bottom: 1px solid #DCECE0; font-size: 13px; color: #183326; }
    .body { padding: 16px 22px; }
    .tbl { width: 100%; border-collapse: collapse; font-size: 14px; }
    .tbl th { text-align: left; padding: 10px 8px; background: #F0F8F1; border-bottom: 2px solid #CBE0CF; color: #1B5E20; font-size: 12px; text-transform: uppercase; letter-spacing: 0.3px; }
    .note-box { margin-top: 16px; padding: 12px 14px; border-radius: 10px; background: #F4FAF5; border: 1px solid #CBE0CF; font-size: 13px; line-height: 1.5; }
    .note-title { font-size: 11px; font-weight: 800; text-transform: uppercase; color: #1B5E20; margin-bottom: 4px; }
    .cta-box { margin-top: 14px; padding: 11px 14px; border-radius: 10px; background: #FFFBEB; border: 1px solid #FDE68A; color: #92400E; font-size: 12px; font-weight: 700; text-align: center; }
    .ftr { padding: 12px 20px; text-align: center; font-size: 11px; color: #5C6F62; background: #F9FCF9; border-top: 1px solid #E5EFE7; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hdr">
      <div>
        <div class="badge">${escapeHtml(t.freshStockMsgHeader)}</div>
        <div class="shop">${escapeHtml(shopIdentity.shopName)}</div>
        ${ownerLineParts.length > 0 ? `<div class="owner">${ownerLineParts.join(' &middot; ')}</div>` : ''}
      </div>
      <div class="date-pill">${escapeHtml(dateFormatted)}</div>
    </div>
    ${
      locationLabel
        ? `<div class="meta"><strong>${escapeHtml(t.freshStockMsgLocation)}:</strong> ${escapeHtml(locationLabel)}</div>`
        : ''
    }
    <div class="body">
      <table class="tbl">
        <thead>
          <tr>
            <th style="text-align:center;width:36px;">#</th>
            <th>${escapeHtml(t.freshStockItemCol)}</th>
            <th style="text-align:right;">${escapeHtml(t.freshStockRateCol)}</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      ${
        pickupNote?.trim()
          ? `<div class="note-box">
               <div class="note-title">${escapeHtml(t.freshStockNoteLabel)}</div>
               <div>${escapeHtml(pickupNote.trim())}</div>
             </div>`
          : ''
      }
      <div class="cta-box">${escapeHtml(t.freshStockMsgFooter)}</div>
    </div>
    <div class="ftr">${escapeHtml(t.webReceiptPoweredBy)}</div>
  </div>
</body>
</html>`;
}

export async function shareFreshStockPdf(params: {
  shopIdentity: ResolvedShopIdentity;
  locationLabel?: string;
  dateFormatted: string;
  items: FreshStockPdfItem[];
  pickupNote?: string;
  t: Copy;
  language: Language;
}): Promise<void> {
  const html = buildFreshStockHtml(params);

  if (Platform.OS === 'web') {
    printHtmlOnWeb(html);
    return;
  }

  const { uri } = await Print.printToFileAsync({ html, base64: false });
  const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  let finalUri = uri;

  if (baseDir) {
    const safeShop = sanitizeFilenamePart(params.shopIdentity.shopName);
    const namedUri = `${baseDir}BhoomiShakti-Fresh-Stock-${safeShop}-${todayDateString()}.pdf`;
    try {
      await FileSystem.deleteAsync(namedUri, { idempotent: true });
      await FileSystem.moveAsync({ from: uri, to: namedUri });
      finalUri = namedUri;
    } catch {
      finalUri = uri;
    }
  }

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error(params.t.exportSharingUnavailable);
  }

  await Sharing.shareAsync(finalUri, {
    mimeType: 'application/pdf',
    dialogTitle: params.t.freshStockPdfDialogTitle,
    UTI: 'com.adobe.pdf',
  });
}


export type FreshClearancePdfItem = {
  name: string;
  originalRate: number;
  clearanceRate: number;
  discountPct: number;
  unitLabel: string;
  availableQty?: string;
};

export function buildFreshClearanceHtml(params: {
  shopIdentity: ResolvedShopIdentity;
  locationLabel?: string;
  dateFormatted: string;
  validUntil: string;
  items: FreshClearancePdfItem[];
  pickupNote?: string;
  t: Copy;
  language: Language;
}): string {
  const {
    shopIdentity,
    locationLabel,
    dateFormatted,
    validUntil,
    items,
    pickupNote,
    t,
    language,
  } = params;

  const rowsHtml = items
    .map((item, idx) => {
      const hasDiscount = item.discountPct > 0 && item.originalRate > item.clearanceRate;
      const origDisplay =
        item.originalRate > 0
          ? `<span style="text-decoration:line-through;color:#64748B;">${escapeHtml(formatINR(item.originalRate))}${escapeHtml(item.unitLabel)}</span>`
          : '<span style="color:#94A3B8;">-</span>';
      const dealDisplay = `${escapeHtml(formatINR(item.clearanceRate))}${escapeHtml(item.unitLabel)}`;
      const discountBadge = hasDiscount
        ? `<span style="display:inline-block;background:#FEF3C7;color:#92400E;border:1px solid #F59E0B;border-radius:6px;padding:2px 7px;font-size:11px;font-weight:800;white-space:nowrap;">-${item.discountPct}%</span>`
        : '<span style="color:#64748B;">-</span>';
      const qtyDisplay = item.availableQty?.trim()
        ? escapeHtml(item.availableQty.trim())
        : '<span style="color:#94A3B8;">-</span>';

      return `
      <tr>
        <td style="padding:10px 7px;border-bottom:1px solid #E5EFE7;text-align:center;color:#1B5E20;font-weight:800;width:30px;">${idx + 1}</td>
        <td style="padding:10px 7px;border-bottom:1px solid #E5EFE7;font-weight:800;color:#16241B;">${escapeHtml(item.name)}</td>
        <td style="padding:10px 7px;border-bottom:1px solid #E5EFE7;text-align:right;font-size:12px;white-space:nowrap;">${origDisplay}</td>
        <td style="padding:10px 7px;border-bottom:1px solid #E5EFE7;text-align:right;font-weight:900;font-size:15px;color:#1B5E20;white-space:nowrap;">${dealDisplay}</td>
        <td style="padding:10px 7px;border-bottom:1px solid #E5EFE7;text-align:center;">${discountBadge}</td>
        <td style="padding:10px 7px;border-bottom:1px solid #E5EFE7;text-align:right;font-size:12px;font-weight:700;color:#334155;white-space:nowrap;">${qtyDisplay}</td>
      </tr>`;
    })
    .join('');

  const ownerLineParts = [
    shopIdentity.ownerName
      ? `${escapeHtml(t.billOwnerLabel)}: ${escapeHtml(shopIdentity.ownerName)}`
      : '',
    shopIdentity.shopPhone
      ? `${escapeHtml(t.billPhoneLabel)}: ${escapeHtml(shopIdentity.shopPhone)}`
      : '',
  ].filter(Boolean);

  return `<!DOCTYPE html>
<html lang="${escapeHtml(language)}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(t.clearanceTitle)} - ${escapeHtml(shopIdentity.shopName)}</title>
  <style>
    @page { size: auto; margin: 12mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #16241B; margin: 0; padding: 0; }
    .wrap { max-width: 620px; margin: 0 auto; border: 2px solid #1B5E20; border-radius: 16px; overflow: hidden; }
    .hdr { background: linear-gradient(135deg, #14532D 0%, #1B5E20 100%); color: #FFFFFF; padding: 20px 22px; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .badge { display: inline-block; background: #F59E0B; color: #16241B; border-radius: 8px; padding: 4px 10px; font-size: 11px; font-weight: 900; letter-spacing: 0.6px; text-transform: uppercase; margin-bottom: 7px; }
    .shop { margin: 0; font-size: 23px; font-weight: 900; line-height: 1.2; }
    .owner { margin: 5px 0 0; font-size: 13px; font-weight: 600; color: #E8F5E9; }
    .date-pill { background: rgba(255,255,255,0.16); border: 1px solid rgba(255,255,255,0.32); border-radius: 10px; padding: 7px 11px; font-size: 12px; font-weight: 800; white-space: nowrap; text-align: right; }
    .meta { padding: 11px 22px; background: #F4FAF5; border-bottom: 1px solid #DCECE0; font-size: 13px; color: #183326; }
    .body { padding: 16px 20px; }
    .tbl { width: 100%; border-collapse: collapse; font-size: 13px; }
    .tbl th { text-align: left; padding: 9px 7px; background: #EDF7EE; border-bottom: 2px solid #A5D6A7; color: #1B5E20; font-size: 11px; text-transform: uppercase; letter-spacing: 0.3px; }
    .note-box { margin-top: 14px; padding: 11px 14px; border-radius: 10px; background: #F4FAF5; border: 1px solid #CBE0CF; font-size: 13px; line-height: 1.5; }
    .note-title { font-size: 11px; font-weight: 800; text-transform: uppercase; color: #1B5E20; margin-bottom: 3px; }
    .valid-box { margin-top: 14px; padding: 11px 14px; border-radius: 10px; background: #FFFBEB; border: 1.5px solid #F59E0B; color: #92400E; font-size: 13px; font-weight: 800; text-align: center; }
    .ftr { padding: 11px 20px; text-align: center; font-size: 11px; color: #5C6F62; background: #F9FCF9; border-top: 1px solid #E5EFE7; font-weight: 600; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hdr">
      <div>
        <div class="badge">${escapeHtml(t.clearanceBannerBadge)}</div>
        <div class="shop">${escapeHtml(shopIdentity.shopName)}</div>
        ${ownerLineParts.length > 0 ? `<div class="owner">${ownerLineParts.join(' &middot; ')}</div>` : ''}
      </div>
      <div class="date-pill">${escapeHtml(dateFormatted)}</div>
    </div>
    ${
      locationLabel
        ? `<div class="meta"><strong>${escapeHtml(t.freshStockMsgLocation)}:</strong> ${escapeHtml(locationLabel)}</div>`
        : ''
    }
    <div class="body">
      <table class="tbl">
        <thead>
          <tr>
            <th style="text-align:center;width:30px;">#</th>
            <th>${escapeHtml(t.freshStockItemCol)}</th>
            <th style="text-align:right;">${escapeHtml(t.clearanceOrigRateCol)}</th>
            <th style="text-align:right;">${escapeHtml(t.clearanceDealRateCol)}</th>
            <th style="text-align:center;">${escapeHtml(t.clearanceDiscountCol)}</th>
            <th style="text-align:right;">${escapeHtml(t.clearanceAvailQtyCol)}</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      ${
        pickupNote?.trim()
          ? `<div class="note-box">
               <div class="note-title">${escapeHtml(t.clearanceNoteLabel)}</div>
               <div>${escapeHtml(pickupNote.trim())}</div>
             </div>`
          : ''
      }
      <div class="valid-box">${escapeHtml(t.clearanceValidPrefix)} ${escapeHtml(validUntil)}</div>
    </div>
    <div class="ftr">${escapeHtml(t.webReceiptPoweredBy)}</div>
  </div>
</body>
</html>`;
}

export async function shareFreshClearancePdf(params: {
  shopIdentity: ResolvedShopIdentity;
  locationLabel?: string;
  dateFormatted: string;
  validUntil: string;
  items: FreshClearancePdfItem[];
  pickupNote?: string;
  t: Copy;
  language: Language;
}): Promise<void> {
  const html = buildFreshClearanceHtml(params);

  if (Platform.OS === 'web') {
    printHtmlOnWeb(html);
    return;
  }

  const { uri } = await Print.printToFileAsync({ html, base64: false });
  const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  let finalUri = uri;

  if (baseDir) {
    const safeShop = sanitizeFilenamePart(params.shopIdentity.shopName);
    const namedUri = `${baseDir}BhoomiShakti-Evening-Clearance-${safeShop}-${todayDateString()}.pdf`;
    try {
      await FileSystem.deleteAsync(namedUri, { idempotent: true });
      await FileSystem.moveAsync({ from: uri, to: namedUri });
      finalUri = namedUri;
    } catch {
      finalUri = uri;
    }
  }

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error(params.t.exportSharingUnavailable);
  }

  await Sharing.shareAsync(finalUri, {
    mimeType: 'application/pdf',
    dialogTitle: params.t.clearancePdfDialogTitle,
    UTI: 'com.adobe.pdf',
  });
}


export function buildDailyGallaHtml(params: {
  summary: DailyGallaSummary;
  shopIdentity: ResolvedShopIdentity;
  dateFormatted: string;
  t: Copy;
  language: Language;
}): string {
  const { summary, shopIdentity, dateFormatted, t, language } = params;

  const ownerLineParts = [
    shopIdentity.ownerName ? `${escapeHtml(t.billOwnerLabel)}: ${escapeHtml(shopIdentity.ownerName)}` : '',
    shopIdentity.shopPhone ? `${escapeHtml(t.billPhoneLabel)}: ${escapeHtml(shopIdentity.shopPhone)}` : '',
  ].filter(Boolean);

  const containersText = t.gallaContainersLine
    .replace('{out}', String(summary.containersOut))
    .replace('{returned}', String(summary.containersReturned));

  const cashBillsText = t.gallaBillsCountLine.replace('{count}', String(summary.cashBillsCount));
  const upiBillsText = t.gallaBillsCountLine.replace('{count}', String(summary.upiBillsCount));
  const totalBillsText = t.gallaBillsCountLine.replace('{count}', String(summary.billsCount));

  return `<!DOCTYPE html>
<html lang="${escapeHtml(language)}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(t.gallaTitle)} - ${escapeHtml(shopIdentity.shopName)} - ${escapeHtml(summary.dateYmd)}</title>
  <style>
    @page { size: auto; margin: 14mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #16241B; margin: 0; padding: 0; }
    .wrap { max-width: 600px; margin: 0 auto; border: 1.5px solid #CBE0CF; border-radius: 16px; overflow: hidden; }
    .hdr { background: #1B5E20; color: #FFFFFF; padding: 20px 22px; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .badge { display: inline-block; background: rgba(255,255,255,0.16); border: 1px solid rgba(255,255,255,0.3); border-radius: 8px; padding: 4px 10px; font-size: 11px; font-weight: 800; letter-spacing: 0.4px; margin-bottom: 6px; }
    .shop { margin: 0; font-size: 22px; font-weight: 800; line-height: 1.25; }
    .owner { margin: 5px 0 0; font-size: 13px; font-weight: 600; color: #E8F5E9; }
    .date-pill { background: rgba(255,255,255,0.16); border: 1px solid rgba(255,255,255,0.3); border-radius: 10px; padding: 7px 11px; font-size: 12px; font-weight: 800; white-space: nowrap; text-align: right; }
    .body { padding: 18px 22px; }
    .hero { background: #EDF7EE; border: 2px solid #246B3B; border-radius: 14px; padding: 16px 18px; margin-bottom: 16px; }
    .hero-label { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; color: #1B5E20; }
    .hero-val { font-size: 28px; font-weight: 900; color: #16241B; margin: 6px 0 4px; }
    .hero-sub { font-size: 11px; color: #5C6F62; font-weight: 600; }
    .sec-title { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; color: #246B3B; margin: 16px 0 8px; }
    .grid2 { display: flex; gap: 10px; margin-bottom: 10px; }
    .card { flex: 1; border: 1px solid #DCE8DE; border-radius: 12px; padding: 12px 14px; background: #FAFDFB; }
    .card-lbl { font-size: 12px; color: #5C6F62; font-weight: 700; }
    .card-val { font-size: 18px; font-weight: 800; color: #16241B; margin-top: 4px; }
    .card-meta { font-size: 11px; color: #66756B; margin-top: 3px; }
    .tbl { width: 100%; border-collapse: collapse; font-size: 13px; border: 1px solid #DCE8DE; border-radius: 10px; overflow: hidden; }
    .tbl td { padding: 9px 12px; border-bottom: 1px solid #E5EFE7; }
    .tbl tr:last-child td { border-bottom: none; }
    .tbl .val { text-align: right; font-weight: 800; color: #16241B; white-space: nowrap; }
    .tbl .warn { color: #B45309; }
    .tbl .green { color: #15803D; }
    .tbl .blue { color: #1D4ED8; }
    .ftr { padding: 12px 20px; text-align: center; font-size: 11px; color: #5C6F62; background: #F9FCF9; border-top: 1px solid #E5EFE7; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hdr">
      <div>
        <div class="badge">${escapeHtml(t.gallaTitle)}</div>
        <div class="shop">${escapeHtml(shopIdentity.shopName)}</div>
        ${ownerLineParts.length > 0 ? `<div class="owner">${ownerLineParts.join(' &middot; ')}</div>` : ''}
      </div>
      <div class="date-pill">
        <div>${escapeHtml(t.gallaDateLabel)}: ${escapeHtml(dateFormatted)}</div>
        <div style="font-size:11px;font-weight:600;margin-top:3px;color:#E8F5E9;">${escapeHtml(totalBillsText)}</div>
      </div>
    </div>
    <div class="body">
      <div class="hero">
        <div class="hero-label">${escapeHtml(t.gallaExpectedCash)}</div>
        <div class="hero-val">${escapeHtml(formatINR(summary.expectedCashInDrawer))}</div>
        <div class="hero-sub">${escapeHtml(t.gallaExpectedCashFormula)}</div>
      </div>

      <div class="sec-title">${escapeHtml(t.gallaPaymentsSection)}</div>
      <div class="grid2">
        <div class="card">
          <div class="card-lbl">${escapeHtml(t.gallaCashCollected)}</div>
          <div class="card-val" style="color:#15803D;">${escapeHtml(formatINR(summary.cashCollected))}</div>
          <div class="card-meta">${escapeHtml(cashBillsText)}</div>
        </div>
        <div class="card">
          <div class="card-lbl">${escapeHtml(t.gallaUpiCollected)}</div>
          <div class="card-val" style="color:#1D4ED8;">${escapeHtml(formatINR(summary.upiCollected))}</div>
          <div class="card-meta">${escapeHtml(upiBillsText)}</div>
        </div>
      </div>

      <div class="sec-title">${escapeHtml(t.gallaSalesSection)}</div>
      <table class="tbl">
        <tbody>
          <tr>
            <td>${escapeHtml(t.gallaTotalSales)}</td>
            <td class="val">${escapeHtml(formatINR(summary.grossProduceSales))}</td>
          </tr>
          <tr>
            <td>${escapeHtml(t.gallaDiscounts)}</td>
            <td class="val green">-${escapeHtml(formatINR(summary.discountsGiven))}</td>
          </tr>
          <tr>
            <td>${escapeHtml(t.gallaNetSales)}</td>
            <td class="val">${escapeHtml(formatINR(summary.netProduceSales))}</td>
          </tr>
          <tr>
            <td>${escapeHtml(t.gallaNewUdhaar)}</td>
            <td class="val warn">${escapeHtml(formatINR(summary.newUdhaarGiven))}</td>
          </tr>
        </tbody>
      </table>

      ${
        summary.trackedItemsCount > 0
          ? `<div class="sec-title">${escapeHtml(t.gallaProfitSection)}</div>
      <table class="tbl">
        <tbody>
          <tr>
            <td>${escapeHtml(t.gallaProfitRevenueLabel)}</td>
            <td class="val">${escapeHtml(formatINR(summary.netProduceSales))}</td>
          </tr>
          <tr>
            <td>${escapeHtml(t.gallaProfitCogsLabel)}</td>
            <td class="val">${escapeHtml(formatINR(summary.trackedCostOfGoods))}</td>
          </tr>
          <tr>
            <td>${escapeHtml(t.gallaEstimatedNetProfit)}</td>
            <td class="val green">${escapeHtml(formatINR(summary.estimatedNetProfit))}</td>
          </tr>
          <tr>
            <td>${escapeHtml(t.gallaAverageMargin)}</td>
            <td class="val green">${escapeHtml(summary.averageMarginPct.toFixed(1))}%</td>
          </tr>
          ${
            summary.topProfitableItemName
              ? `<tr>
            <td>${escapeHtml(t.gallaTopProfitableItem)}</td>
            <td class="val">${escapeHtml(summary.topProfitableItemName)} (${escapeHtml(formatINR(summary.topProfitableItemProfit))})</td>
          </tr>`
              : ''
          }
        </tbody>
      </table>`
          : ''
      }

      <div class="sec-title">${escapeHtml(t.gallaDepositsSection)}</div>
      <table class="tbl">
        <tbody>
          <tr>
            <td>${escapeHtml(t.gallaDepositsHeld)}</td>
            <td class="val blue">${escapeHtml(formatINR(summary.depositsHeld))}</td>
          </tr>
          <tr>
            <td>${escapeHtml(t.gallaDepositsRefunded)}</td>
            <td class="val">${escapeHtml(formatINR(summary.depositsRefunded))}</td>
          </tr>
          <tr>
            <td>${escapeHtml(containersText)}</td>
            <td class="val">${summary.containersOut} / ${summary.containersReturned}</td>
          </tr>
        </tbody>
      </table>

      <div class="sec-title">${escapeHtml(t.gallaTierBreakdown)}</div>
      <div class="grid2">
        <div class="card">
          <div class="card-lbl">${escapeHtml(t.gallaRetailBills)}</div>
          <div class="card-val">${summary.retailBillsCount}</div>
        </div>
        <div class="card">
          <div class="card-lbl">${escapeHtml(t.gallaWholesaleBills)}</div>
          <div class="card-val">${summary.wholesaleBillsCount}</div>
        </div>
      </div>
    </div>
    <div class="ftr">${escapeHtml(t.webReceiptPoweredBy)}</div>
  </div>
</body>
</html>`;
}

export async function shareDailyGallaPdf(params: {
  summary: DailyGallaSummary;
  shopIdentity: ResolvedShopIdentity;
  dateFormatted: string;
  t: Copy;
  language: Language;
}): Promise<void> {
  const html = buildDailyGallaHtml(params);

  if (Platform.OS === 'web') {
    printHtmlOnWeb(html);
    return;
  }

  const { uri } = await Print.printToFileAsync({ html, base64: false });
  const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  let finalUri = uri;

  if (baseDir) {
    const safeShop = sanitizeFilenamePart(params.shopIdentity.shopName);
    const safeDate = sanitizeFilenamePart(params.summary.dateYmd);
    const namedUri = `${baseDir}BhoomiShakti-Galla-${safeShop}-${safeDate}.pdf`;
    try {
      await FileSystem.deleteAsync(namedUri, { idempotent: true });
      await FileSystem.moveAsync({ from: uri, to: namedUri });
      finalUri = namedUri;
    } catch {
      finalUri = uri;
    }
  }

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error(params.t.exportSharingUnavailable);
  }

  await Sharing.shareAsync(finalUri, {
    mimeType: 'application/pdf',
    dialogTitle: params.t.gallaPdfDialogTitle,
    UTI: 'com.adobe.pdf',
  });
}


export function buildKhataWhatsAppReminderUrl(params: {
  phone?: string | null;
  summary: CustomerKhataSummary;
  shopIdentity: ResolvedShopIdentity;
  upiId?: string | null;
  t: Copy;
}): string {
  const { phone, summary, shopIdentity, upiId, t } = params;
  const lines: string[] = [
    t.khataWaGreeting.replace('{customer}', summary.customerName),
    t.khataWaBodyLine.replace('{shop}', shopIdentity.shopName),
  ];

  if (shopIdentity.ownerName) {
    lines.push(`${t.billOwnerLabel}: ${shopIdentity.ownerName}`);
  }
  if (shopIdentity.shopPhone) {
    lines.push(`${t.billPhoneLabel}: ${shopIdentity.shopPhone}`);
  }

  lines.push('');
  lines.push(
    t.khataWaPendingBalanceLine.replace('{amount}', formatINR(summary.totalBalanceDue))
  );

  if (summary.pendingBagsCount > 0) {
    lines.push(
      t.khataWaPendingBagsLine
        .replace('{count}', String(summary.pendingBagsCount))
        .replace('{deposit}', formatINR(summary.pendingDepositHeld))
    );
  }

  const cleanUpi = upiId?.trim();
  if (cleanUpi) {
    lines.push('');
    lines.push(t.khataWaPayUpiLine.replace('{upi}', cleanUpi));
  }

  lines.push('');
  lines.push(t.khataWaClosingLine);
  lines.push(t.webReceiptPoweredBy);

  const normalizedPhone = normalizeWhatsAppPhone(phone ?? summary.customerPhone ?? '');
  const encodedText = encodeURIComponent(lines.join('\n'));
  return normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}

export function buildCustomerKhataHtml(params: {
  summary: CustomerKhataSummary;
  bills: CustomerBill[];
  shopIdentity: ResolvedShopIdentity;
  upiId?: string | null;
  dateFormatted: string;
  locale: string;
  t: Copy;
  language: Language;
}): string {
  const { summary, bills, shopIdentity, upiId, dateFormatted, locale, t, language } = params;

  const ownerLineParts = [
    shopIdentity.ownerName
      ? `${escapeHtml(t.billOwnerLabel)}: ${escapeHtml(shopIdentity.ownerName)}`
      : '',
    shopIdentity.shopPhone
      ? `${escapeHtml(t.billPhoneLabel)}: ${escapeHtml(shopIdentity.shopPhone)}`
      : '',
  ].filter(Boolean);

  const rowsHtml = bills
    .map(bill => {
      const itemsText =
        bill.items.map(i => (i.qty > 1 ? `${i.name} (${i.qty})` : i.name)).join(', ') || '-';
      const dueColor = bill.balanceDue > 0 ? '#B45309' : '#15803D';
      return `
      <tr>
        <td style="padding:8px 6px;border-bottom:1px solid #E5EFE7;font-weight:700;white-space:nowrap;">${escapeHtml(bill.billCode)}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #E5EFE7;white-space:nowrap;color:#5C6F62;">${escapeHtml(formatShortDate(bill.createdAt, locale))}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #E5EFE7;color:#16241B;">${escapeHtml(itemsText)}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #E5EFE7;text-align:right;white-space:nowrap;">${escapeHtml(formatINR(bill.totalAmount))}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #E5EFE7;text-align:right;white-space:nowrap;color:#15803D;font-weight:700;">${escapeHtml(formatINR(bill.paidAmount))}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #E5EFE7;text-align:right;white-space:nowrap;color:${dueColor};font-weight:800;">${escapeHtml(formatINR(bill.balanceDue))}</td>
      </tr>`;
    })
    .join('');

  const cleanUpi = upiId?.trim() || '';

  return `<!DOCTYPE html>
<html lang="${escapeHtml(language)}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(t.khataStatementTitle)} - ${escapeHtml(summary.customerName)}</title>
  <style>
    @page { size: auto; margin: 12mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #16241B; margin: 0; padding: 0; }
    .wrap { max-width: 680px; margin: 0 auto; border: 1.5px solid #CBE0CF; border-radius: 16px; overflow: hidden; }
    .hdr { background: #1B5E20; color: #FFFFFF; padding: 18px 22px; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .badge { display: inline-block; background: rgba(255,255,255,0.16); border: 1px solid rgba(255,255,255,0.3); border-radius: 8px; padding: 4px 10px; font-size: 11px; font-weight: 800; letter-spacing: 0.4px; margin-bottom: 6px; }
    .shop { margin: 0; font-size: 22px; font-weight: 800; line-height: 1.25; }
    .owner { margin: 5px 0 0; font-size: 13px; font-weight: 600; color: #E8F5E9; }
    .date-pill { background: rgba(255,255,255,0.16); border: 1px solid rgba(255,255,255,0.3); border-radius: 10px; padding: 7px 11px; font-size: 12px; font-weight: 800; white-space: nowrap; text-align: right; }
    .meta { padding: 14px 22px; background: #F4FAF5; border-bottom: 1px solid #DCECE0; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
    .cust-name { font-size: 16px; font-weight: 800; color: #16241B; }
    .cust-phone { font-size: 13px; color: #5C6F62; margin-top: 2px; font-weight: 600; }
    .body { padding: 16px 22px; }
    .kpis { display: flex; gap: 10px; margin-bottom: 14px; }
    .kpi { flex: 1; border: 1px solid #DCE8DE; border-radius: 12px; padding: 10px 12px; background: #FAFDFB; }
    .kpi-due { background: #FFFBEB; border-color: #FCD34D; }
    .kpi-lbl { font-size: 11px; font-weight: 700; color: #5C6F62; text-transform: uppercase; }
    .kpi-val { font-size: 16px; font-weight: 900; color: #16241B; margin-top: 4px; }
    .bags-box { margin-bottom: 14px; padding: 10px 14px; border-radius: 10px; background: #EFF6FF; border: 1px solid #93C5FD; color: #1E3A8A; font-size: 13px; font-weight: 700; }
    .tbl { width: 100%; border-collapse: collapse; font-size: 12px; }
    .tbl th { text-align: left; padding: 9px 6px; background: #F0F8F1; border-bottom: 2px solid #CBE0CF; color: #1B5E20; font-size: 11px; text-transform: uppercase; }
    .total-box { margin-top: 16px; padding: 14px 16px; border-radius: 12px; background: #EDF7EE; border: 2px solid #246B3B; display: flex; justify-content: space-between; align-items: center; font-size: 18px; font-weight: 900; color: #1B5E20; }
    .upi-box { margin-top: 12px; padding: 11px 14px; border-radius: 10px; background: #F4FAF5; border: 1px solid #CBE0CF; font-size: 13px; font-weight: 700; color: #16241B; }
    .ftr { padding: 12px 20px; text-align: center; font-size: 11px; color: #5C6F62; background: #F9FCF9; border-top: 1px solid #E5EFE7; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hdr">
      <div>
        <div class="badge">${escapeHtml(t.khataStatementTitle)}</div>
        <div class="shop">${escapeHtml(shopIdentity.shopName)}</div>
        ${ownerLineParts.length > 0 ? `<div class="owner">${ownerLineParts.join(' &middot; ')}</div>` : ''}
      </div>
      <div class="date-pill">${escapeHtml(t.gallaDateLabel)}: ${escapeHtml(dateFormatted)}</div>
    </div>

    <div class="meta">
      <div>
        <div class="cust-name">${escapeHtml(t.webReceiptCustomerLabel)}: ${escapeHtml(summary.customerName)}</div>
        ${summary.customerPhone ? `<div class="cust-phone">${escapeHtml(t.billPhoneLabel)}: ${escapeHtml(summary.customerPhone)}</div>` : ''}
      </div>
      <div style="font-size:12px;font-weight:700;color:#246B3B;">
        ${escapeHtml(t.gallaBillsCountLine.replace('{count}', String(summary.totalBillsCount)))}
      </div>
    </div>

    <div class="body">
      <div class="kpis">
        <div class="kpi">
          <div class="kpi-lbl">${escapeHtml(t.khataTotalBilledLabel)}</div>
          <div class="kpi-val">${escapeHtml(formatINR(summary.totalBilled))}</div>
        </div>
        <div class="kpi">
          <div class="kpi-lbl">${escapeHtml(t.khataTotalPaidLabel)}</div>
          <div class="kpi-val" style="color:#15803D;">${escapeHtml(formatINR(summary.totalPaid))}</div>
        </div>
        <div class="kpi kpi-due">
          <div class="kpi-lbl">${escapeHtml(t.khataTotalDueLabel)}</div>
          <div class="kpi-val" style="color:${summary.totalBalanceDue > 0 ? '#B45309' : '#15803D'};">${escapeHtml(formatINR(summary.totalBalanceDue))}</div>
        </div>
      </div>

      ${
        summary.pendingBagsCount > 0
          ? `<div class="bags-box">${escapeHtml(
              t.khataWaPendingBagsLine
                .replace('{count}', String(summary.pendingBagsCount))
                .replace('{deposit}', formatINR(summary.pendingDepositHeld))
            )}</div>`
          : ''
      }

      <table class="tbl">
        <thead>
          <tr>
            <th>${escapeHtml(t.khataColBill)}</th>
            <th>${escapeHtml(t.khataColDate)}</th>
            <th>${escapeHtml(t.khataColItems)}</th>
            <th style="text-align:right;">${escapeHtml(t.khataColTotal)}</th>
            <th style="text-align:right;">${escapeHtml(t.khataColPaid)}</th>
            <th style="text-align:right;">${escapeHtml(t.khataColBalance)}</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div class="total-box">
        <span>${escapeHtml(t.khataTotalDueLabel)}</span>
        <span style="color:${summary.totalBalanceDue > 0 ? '#B45309' : '#15803D'};">${escapeHtml(formatINR(summary.totalBalanceDue))}</span>
      </div>

      ${
        cleanUpi
          ? `<div class="upi-box">${escapeHtml(t.khataUpiPayLabel)}: <span style="color:#1B5E20;">${escapeHtml(cleanUpi)}</span></div>`
          : ''
      }
    </div>
    <div class="ftr">${escapeHtml(t.webReceiptPoweredBy)}</div>
  </div>
</body>
</html>`;
}

export async function shareCustomerKhataPdf(params: {
  summary: CustomerKhataSummary;
  bills: CustomerBill[];
  shopIdentity: ResolvedShopIdentity;
  upiId?: string | null;
  dateFormatted: string;
  locale: string;
  t: Copy;
  language: Language;
}): Promise<void> {
  const html = buildCustomerKhataHtml(params);

  if (Platform.OS === 'web') {
    printHtmlOnWeb(html);
    return;
  }

  const { uri } = await Print.printToFileAsync({ html, base64: false });
  const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  let finalUri = uri;

  if (baseDir) {
    const safeCust = sanitizeFilenamePart(params.summary.customerName);
    const namedUri = `${baseDir}BhoomiShakti-Khata-${safeCust}-${todayDateString()}.pdf`;
    try {
      await FileSystem.deleteAsync(namedUri, { idempotent: true });
      await FileSystem.moveAsync({ from: uri, to: namedUri });
      finalUri = namedUri;
    } catch {
      finalUri = uri;
    }
  }

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error(params.t.exportSharingUnavailable);
  }

  await Sharing.shareAsync(finalUri, {
    mimeType: 'application/pdf',
    dialogTitle: params.t.khataPdfDialogTitle,
    UTI: 'com.adobe.pdf',
  });
}

// ==================== HARVEST TOMORROW PRE-BOOK CARD ====================

function prebookUnitLabel(unit: MandiUnit, t: Copy): string {
  if (unit === 'crates') return t.pattiUnitCrates;
  if (unit === 'bags') return t.pattiUnitBags;
  return t.pattiUnitKg;
}

function prebookGradeLabel(grade: HarvestGrade, t: Copy): string {
  if (grade === 'B') return t.prebookGradeB;
  if (grade === 'Mix') return t.prebookGradeMix;
  return t.prebookGradeA;
}

export function buildHarvestPrebookWhatsAppText(params: {
  prebook: HarvestPrebook;
  farmName: string;
  locale: string;
  t: Copy;
}): string {
  const { prebook, farmName, locale, t } = params;
  const uLabel = prebookUnitLabel(prebook.unit, t);
  const gLabel = prebookGradeLabel(prebook.grade, t);
  const lines: string[] = [
    `*${t.prebookCardBadge}*`,
    farmName ? `${t.prebookFromFarm}: ${farmName}` : '',
    '',
    `${t.cropOpCropNameLabel}: ${prebook.cropName} (${gLabel})`,
    `${t.prebookAvailQtyLabel}: ${prebook.quantity} ${uLabel}`,
    `${t.prebookFarmGateRateLabel}: ${formatINR(prebook.farmGateRate)} / ${uLabel}`,
    `${t.prebookHarvestDateLabel}: ${formatShortDate(prebook.harvestDate, locale)} (${prebook.harvestDate})`,
    `${t.prebookPickupWindowLabel}: ${prebook.pickupWindow}`,
  ];

  if (prebook.farmLocation) {
    lines.push(`${t.prebookLocationLabel}: ${prebook.farmLocation}`);
  }
  if (prebook.contactPhone) {
    lines.push(`${t.prebookContactLabel}: ${prebook.contactPhone}`);
  }
  if (prebook.note) {
    lines.push(`${t.notes}: ${prebook.note}`);
  }

  lines.push('');
  lines.push(t.prebookWaCallToAction);
  lines.push(t.webReceiptPoweredBy);
  return lines.filter((line, idx) => line !== '' || idx === 2 || idx === lines.length - 3).join('\n');
}

export function buildHarvestPrebookCardHtml(params: {
  prebook: HarvestPrebook;
  farmName: string;
  farmerName?: string;
  locale: string;
  t: Copy;
  language: Language;
}): string {
  const { prebook, farmName, farmerName, locale, t, language } = params;
  const uLabel = prebookUnitLabel(prebook.unit, t);
  const gLabel = prebookGradeLabel(prebook.grade, t);
  const formattedDate = formatShortDate(prebook.harvestDate, locale);
  const estimatedValue = Math.round(prebook.quantity * prebook.farmGateRate * 100) / 100;

  return `<!DOCTYPE html>
<html lang="${escapeHtml(language)}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(t.prebookCardBadge)} - ${escapeHtml(prebook.cropName)}</title>
  <style>
    @page { size: auto; margin: 12mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #16241B; margin: 0; padding: 0; background: #F5FBF6; }
    .card { max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 2px solid #1B5E20; border-radius: 18px; overflow: hidden; }
    .hdr { background: linear-gradient(135deg, #1B5E20 0%, #2E7D32 100%); color: #FFFFFF; padding: 20px 22px; }
    .pill { display: inline-block; background: #FEF3C7; color: #92400E; font-size: 11px; font-weight: 900; letter-spacing: 0.8px; text-transform: uppercase; padding: 5px 11px; border-radius: 999px; margin-bottom: 10px; }
    .crop { margin: 0; font-size: 28px; font-weight: 900; line-height: 1.2; }
    .farm { margin: 6px 0 0; font-size: 14px; font-weight: 600; color: #DCFCE7; }
    .body { padding: 20px 22px; }
    .hero-grid { display: flex; gap: 12px; margin-bottom: 16px; }
    .hero-box { flex: 1; background: #F0FDF4; border: 1.5px solid #BBF7D0; border-radius: 14px; padding: 13px 14px; }
    .hero-box-rate { background: #FFFBEB; border-color: #FCD34D; }
    .hero-lbl { font-size: 11px; font-weight: 700; color: #5C6F62; text-transform: uppercase; }
    .hero-val { font-size: 22px; font-weight: 900; color: #1B5E20; margin-top: 4px; }
    .hero-box-rate .hero-val { color: #92400E; }
    .grade-tag { display: inline-block; margin-top: 6px; padding: 3px 9px; border-radius: 999px; background: #1B5E20; color: #FFFFFF; font-size: 11px; font-weight: 800; }
    .details { border: 1px solid #E2ECE4; border-radius: 14px; padding: 14px 16px; background: #FAFDFB; }
    .row { display: flex; justify-content: space-between; align-items: baseline; padding: 7px 0; border-bottom: 1px solid #E8F1EA; gap: 12px; }
    .row:last-child { border-bottom: none; }
    .row-lbl { font-size: 12px; font-weight: 700; color: #5C6F62; }
    .row-val { font-size: 14px; font-weight: 800; color: #16241B; text-align: right; }
    .note-box { margin-top: 14px; padding: 11px 14px; border-radius: 10px; background: #F8FAFC; border: 1px solid #E2E8F0; font-size: 13px; color: #334155; }
    .cta { margin-top: 16px; padding: 13px 16px; border-radius: 12px; background: #1B5E20; color: #FFFFFF; text-align: center; font-size: 14px; font-weight: 800; }
    .ftr { padding: 11px 20px; text-align: center; font-size: 11px; color: #5C6F62; background: #F4FAF5; border-top: 1px solid #E5EFE7; }
  </style>
</head>
<body>
  <div class="card">
    <div class="hdr">
      <div class="pill">${escapeHtml(t.prebookCardBadge)}</div>
      <h1 class="crop">${escapeHtml(prebook.cropName)}</h1>
      <div class="farm">${escapeHtml(farmName)}${farmerName ? ` &middot; ${escapeHtml(farmerName)}` : ''}</div>
    </div>
    <div class="body">
      <div class="hero-grid">
        <div class="hero-box">
          <div class="hero-lbl">${escapeHtml(t.prebookAvailQtyLabel)}</div>
          <div class="hero-val">${escapeHtml(prebook.quantity)} ${escapeHtml(uLabel)}</div>
          <div class="grade-tag">${escapeHtml(gLabel)}</div>
        </div>
        <div class="hero-box hero-box-rate">
          <div class="hero-lbl">${escapeHtml(t.prebookFarmGateRateLabel)}</div>
          <div class="hero-val">${escapeHtml(formatINR(prebook.farmGateRate))}/${escapeHtml(uLabel)}</div>
          ${estimatedValue > 0 ? `<div style="font-size:11px;font-weight:700;color:#78350F;margin-top:6px;">${escapeHtml(t.prebookEstLotValue)}: ${escapeHtml(formatINR(estimatedValue))}</div>` : ''}
        </div>
      </div>

      <div class="details">
        <div class="row">
          <span class="row-lbl">${escapeHtml(t.prebookHarvestDateLabel)}</span>
          <span class="row-val">${escapeHtml(formattedDate)} (${escapeHtml(prebook.harvestDate)})</span>
        </div>
        <div class="row">
          <span class="row-lbl">${escapeHtml(t.prebookPickupWindowLabel)}</span>
          <span class="row-val">${escapeHtml(prebook.pickupWindow)}</span>
        </div>
        ${
          prebook.farmLocation
            ? `<div class="row">
          <span class="row-lbl">${escapeHtml(t.prebookLocationLabel)}</span>
          <span class="row-val">${escapeHtml(prebook.farmLocation)}</span>
        </div>`
            : ''
        }
        ${
          prebook.contactPhone
            ? `<div class="row">
          <span class="row-lbl">${escapeHtml(t.prebookContactLabel)}</span>
          <span class="row-val">${escapeHtml(prebook.contactPhone)}</span>
        </div>`
            : ''
        }
      </div>

      ${prebook.note ? `<div class="note-box"><strong>${escapeHtml(t.notes)}:</strong> ${escapeHtml(prebook.note)}</div>` : ''}

      <div class="cta">${escapeHtml(t.prebookWaCallToAction)}${prebook.contactPhone ? ` &middot; ${escapeHtml(prebook.contactPhone)}` : ''}</div>
    </div>
    <div class="ftr">${escapeHtml(t.webReceiptPoweredBy)}</div>
  </div>
</body>
</html>`;
}

export async function shareHarvestPrebookCardPdf(params: {
  prebook: HarvestPrebook;
  farmName: string;
  farmerName?: string;
  locale: string;
  t: Copy;
  language: Language;
}): Promise<void> {
  const html = buildHarvestPrebookCardHtml(params);

  if (Platform.OS === 'web') {
    printHtmlOnWeb(html);
    return;
  }

  const { uri } = await Print.printToFileAsync({ html, base64: false });
  const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  let finalUri = uri;

  if (baseDir) {
    const safeCrop = sanitizeFilenamePart(params.prebook.cropName);
    const safeDate = sanitizeFilenamePart(params.prebook.harvestDate);
    const namedUri = `${baseDir}BhoomiShakti-HarvestPrebook-${safeCrop}-${safeDate}.pdf`;
    try {
      await FileSystem.deleteAsync(namedUri, { idempotent: true });
      await FileSystem.moveAsync({ from: uri, to: namedUri });
      finalUri = namedUri;
    } catch {
      finalUri = uri;
    }
  }

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error(params.t.exportSharingUnavailable);
  }

  await Sharing.shareAsync(finalUri, {
    mimeType: 'application/pdf',
    dialogTitle: params.t.prebookPdfDialogTitle,
    UTI: 'com.adobe.pdf',
  });
}

// ==================== SAFE-HARVEST PASSPORT QR CARD / CRATE STICKER ====================

function passportUnitLabel(unit: PassportUnit, t: Copy): string {
  if (unit === 'crates') return t.pattiUnitCrates;
  if (unit === 'bags') return t.pattiUnitBags;
  return t.pattiUnitKg;
}

function passportGradeLabel(grade: PassportGrade, t: Copy): string {
  if (grade === 'B') return t.prebookGradeB;
  if (grade === 'Natural') return t.passportGradeNatural;
  return t.prebookGradeA;
}

function buildInlineQrSvg(value: string, sizePx: number = 164): string {
  try {
    // `qrcode` is bundled as a dependency of `react-native-qrcode-svg`
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const qrLib = require('qrcode') as {
      create?: (
        text: string,
        opts?: { errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' }
      ) => { modules: { size: number; data: Uint8Array | number[] } };
    };
    if (!qrLib || typeof qrLib.create !== 'function') return '';
    const qr = qrLib.create(value, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const data = qr.modules.data;
    const quiet = 2;
    const dim = count + quiet * 2;
    let pathParts = '';
    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (data[r * count + c]) {
          pathParts += `M${c + quiet},${r + quiet}h1v1h-1z`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="#FFFFFF"/><path d="${pathParts}" fill="#111827"/></svg>`;
  } catch {
    return '';
  }
}

export function buildSafeHarvestPassportWhatsAppText(params: {
  passport: SafeHarvestPassport;
  farmName?: string;
  locale: string;
  t: Copy;
}): string {
  const { passport, farmName, locale, t } = params;
  const uLabel = passportUnitLabel(passport.unit, t);
  const gLabel = passportGradeLabel(passport.grade, t);
  const phiBadgeText =
    passport.phiStatus === 'passed'
      ? t.passportPhiPassedTitle
      : passport.phiStatus === 'active_wait'
        ? t.passportPhiActiveTitle
        : t.passportPhiNoSprayTitle;

  const lines: string[] = [
    `*${t.passportCardHeader}*`,
    `${t.passportCodeLabel}: ${passport.passportCode}`,
    farmName ? `${t.prebookFromFarm}: ${farmName}` : '',
    '',
    `${t.cropOpCropNameLabel}: ${passport.cropName} (${gLabel})`,
    `${t.passportQtyLabel}: ${passport.quantity} ${uLabel}`,
    `${t.passportHarvestDateLabel}: ${formatShortDate(passport.harvestDate, locale)} (${passport.harvestDate})`,
    `${t.passportFarmerLabel}: ${passport.farmerName}`,
    `${t.passportVillageLabel}: ${passport.villageLocation}`,
  ];

  if (passport.contactPhone) {
    lines.push(`${t.prebookContactLabel}: ${passport.contactPhone}`);
  }

  lines.push('');
  lines.push(`${t.passportPhiStatusLabel}: ${phiBadgeText}`);

  if (passport.lastSprayChemical && passport.lastSprayDate) {
    const sprayDetail =
      passport.phiDays != null
        ? `${passport.lastSprayChemical} (${formatShortDate(passport.lastSprayDate, locale)} · PHI ${passport.phiDays} ${t.sprayDaysUnit})`
        : `${passport.lastSprayChemical} (${formatShortDate(passport.lastSprayDate, locale)})`;
    lines.push(`${t.passportLastSprayLabel}: ${sprayDetail}`);
  }

  if (passport.note) {
    lines.push(`${t.notes}: ${passport.note}`);
  }

  lines.push('');
  lines.push(t.webReceiptPoweredBy);
  return lines.filter((line, idx) => line !== '' || idx === 3 || idx === lines.length - 2).join('\n');
}

export function buildSafeHarvestPassportWhatsAppUrl(params: {
  passport: SafeHarvestPassport;
  farmName?: string;
  locale: string;
  t: Copy;
  recipientPhone?: string;
}): string {
  const text = buildSafeHarvestPassportWhatsAppText(params);
  const normalizedPhone = normalizeWhatsAppPhone(params.recipientPhone ?? '');
  const encoded = encodeURIComponent(text);
  return normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function buildSafeHarvestPassportCardHtml(params: {
  passport: SafeHarvestPassport;
  farmName?: string;
  locale: string;
  t: Copy;
  language: Language;
}): string {
  const { passport, farmName, locale, t, language } = params;
  const uLabel = passportUnitLabel(passport.unit, t);
  const gLabel = passportGradeLabel(passport.grade, t);
  const formattedHarvest = formatShortDate(passport.harvestDate, locale);
  const qrPayload = buildPassportQrPayload(passport);
  const qrSvg = buildInlineQrSvg(qrPayload, 168);

  const phiTheme =
    passport.phiStatus === 'passed'
      ? {
          bg: '#ECFDF5',
          border: '#6EE7B7',
          text: '#065F46',
          pillBg: '#15803D',
          title: t.passportPhiPassedTitle,
        }
      : passport.phiStatus === 'active_wait'
        ? {
            bg: '#FEF2F2',
            border: '#FCA5A5',
            text: '#991B1B',
            pillBg: '#DC2626',
            title: t.passportPhiActiveTitle,
          }
        : {
            bg: '#F0FDFA',
            border: '#5EEAD4',
            text: '#115E59',
            pillBg: '#0F766E',
            title: t.passportPhiNoSprayTitle,
          };

  const sprayInfoLine =
    passport.lastSprayChemical && passport.lastSprayDate
      ? `${escapeHtml(passport.lastSprayChemical)} &middot; ${escapeHtml(formatShortDate(passport.lastSprayDate, locale))}${passport.phiDays != null ? ` (PHI ${passport.phiDays} ${escapeHtml(t.sprayDaysUnit)})` : ''}`
      : '';

  return `<!DOCTYPE html>
<html lang="${escapeHtml(language)}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(t.passportCardHeader)} - ${escapeHtml(passport.passportCode)}</title>
  <style>
    @page { size: auto; margin: 12mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #16241B; margin: 0; padding: 0; background: #F5FBF6; }
    .card { max-width: 600px; margin: 0 auto; background: #FFFFFF; border: 2px solid #1B5E20; border-radius: 18px; overflow: hidden; }
    .hdr { background: linear-gradient(135deg, #14532D 0%, #1B5E20 60%, #2E7D32 100%); color: #FFFFFF; padding: 18px 22px; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .badge { display: inline-block; background: rgba(255,255,255,0.18); border: 1px solid rgba(255,255,255,0.35); color: #ECFDF5; font-size: 11px; font-weight: 800; letter-spacing: 0.7px; text-transform: uppercase; padding: 4px 10px; border-radius: 999px; margin-bottom: 8px; }
    .crop { margin: 0; font-size: 26px; font-weight: 900; line-height: 1.2; }
    .farm { margin: 5px 0 0; font-size: 13px; font-weight: 600; color: #DCFCE7; }
    .code-box { background: rgba(255,255,255,0.16); border: 1px solid rgba(255,255,255,0.32); border-radius: 12px; padding: 8px 12px; text-align: right; white-space: nowrap; }
    .code-lbl { font-size: 10px; font-weight: 700; color: #DCFCE7; text-transform: uppercase; letter-spacing: 0.5px; }
    .code-val { font-size: 13px; font-weight: 900; color: #FFFFFF; margin-top: 2px; font-family: monospace; }
    .body { padding: 18px 22px; }
    .phi-banner { background: ${phiTheme.bg}; border: 1.5px solid ${phiTheme.border}; border-radius: 14px; padding: 12px 14px; margin-bottom: 16px; }
    .phi-pill { display: inline-block; background: ${phiTheme.pillBg}; color: #FFFFFF; font-size: 11px; font-weight: 900; letter-spacing: 0.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 999px; }
    .phi-detail { margin-top: 7px; font-size: 12px; font-weight: 700; color: ${phiTheme.text}; }
    .grid { display: flex; gap: 16px; align-items: stretch; }
    .details { flex: 1; border: 1px solid #DCE8DE; border-radius: 14px; padding: 12px 15px; background: #FAFDFB; }
    .row { display: flex; justify-content: space-between; align-items: baseline; padding: 6px 0; border-bottom: 1px solid #E8F1EA; gap: 10px; }
    .row:last-child { border-bottom: none; }
    .row-lbl { font-size: 11px; font-weight: 700; color: #5C6F62; }
    .row-val { font-size: 13px; font-weight: 800; color: #16241B; text-align: right; }
    .qr-panel { width: 196px; flex-shrink: 0; border: 1.5px dashed #86EFAC; border-radius: 14px; padding: 12px; background: #FFFFFF; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
    .qr-caption { font-size: 10px; font-weight: 800; color: #1B5E20; text-transform: uppercase; letter-spacing: 0.4px; margin-top: 8px; }
    .qr-sub { font-size: 10px; color: #5C6F62; margin-top: 2px; }
    .note-box { margin-top: 14px; padding: 10px 14px; border-radius: 10px; background: #F8FAFC; border: 1px solid #E2E8F0; font-size: 12px; color: #334155; }
    .ftr { padding: 11px 20px; text-align: center; font-size: 11px; color: #5C6F62; background: #F4FAF5; border-top: 1px solid #E5EFE7; }
  </style>
</head>
<body>
  <div class="card">
    <div class="hdr">
      <div>
        <div class="badge">${escapeHtml(t.passportCardHeader)}</div>
        <h1 class="crop">${escapeHtml(passport.cropName)}</h1>
        ${farmName ? `<div class="farm">${escapeHtml(farmName)}</div>` : ''}
      </div>
      <div class="code-box">
        <div class="code-lbl">${escapeHtml(t.passportCodeLabel)}</div>
        <div class="code-val">${escapeHtml(passport.passportCode)}</div>
      </div>
    </div>

    <div class="body">
      <div class="phi-banner">
        <div class="phi-pill">${escapeHtml(phiTheme.title)}</div>
        ${sprayInfoLine ? `<div class="phi-detail">${escapeHtml(t.passportLastSprayLabel)}: ${sprayInfoLine}</div>` : `<div class="phi-detail">${escapeHtml(t.passportPhiNoSpraySub)}</div>`}
      </div>

      <div class="grid">
        <div class="details">
          <div class="row">
            <span class="row-lbl">${escapeHtml(t.prebookGradeLabel)}</span>
            <span class="row-val">${escapeHtml(gLabel)}</span>
          </div>
          <div class="row">
            <span class="row-lbl">${escapeHtml(t.passportQtyLabel)}</span>
            <span class="row-val">${escapeHtml(passport.quantity)} ${escapeHtml(uLabel)}</span>
          </div>
          <div class="row">
            <span class="row-lbl">${escapeHtml(t.passportHarvestDateLabel)}</span>
            <span class="row-val">${escapeHtml(formattedHarvest)}</span>
          </div>
          <div class="row">
            <span class="row-lbl">${escapeHtml(t.passportFarmerLabel)}</span>
            <span class="row-val">${escapeHtml(passport.farmerName)}</span>
          </div>
          <div class="row">
            <span class="row-lbl">${escapeHtml(t.passportVillageLabel)}</span>
            <span class="row-val">${escapeHtml(passport.villageLocation)}</span>
          </div>
          ${
            passport.contactPhone
              ? `<div class="row">
            <span class="row-lbl">${escapeHtml(t.prebookContactLabel)}</span>
            <span class="row-val">${escapeHtml(passport.contactPhone)}</span>
          </div>`
              : ''
          }
        </div>

        <div class="qr-panel">
          ${qrSvg || `<div style="font-family:monospace;font-size:12px;font-weight:800;padding:12px;border:1px solid #CBE0CF;border-radius:8px;">${escapeHtml(passport.passportCode)}</div>`}
          <div class="qr-caption">${escapeHtml(t.passportScanToVerify)}</div>
          <div class="qr-sub">${escapeHtml(passport.passportCode)}</div>
        </div>
      </div>

      ${passport.note ? `<div class="note-box"><strong>${escapeHtml(t.notes)}:</strong> ${escapeHtml(passport.note)}</div>` : ''}
    </div>

    <div class="ftr">${escapeHtml(t.webReceiptPoweredBy)} &middot; ${escapeHtml(t.passportCrateStickerHint)}</div>
  </div>
</body>
</html>`;
}

export async function shareSafeHarvestPassportPdf(params: {
  passport: SafeHarvestPassport;
  farmName?: string;
  locale: string;
  t: Copy;
  language: Language;
}): Promise<void> {
  const html = buildSafeHarvestPassportCardHtml(params);

  if (Platform.OS === 'web') {
    printHtmlOnWeb(html);
    return;
  }

  const { uri } = await Print.printToFileAsync({ html, base64: false });
  const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  let finalUri = uri;

  if (baseDir) {
    const safeCrop = sanitizeFilenamePart(params.passport.cropName);
    const safeCode = sanitizeFilenamePart(params.passport.passportCode);
    const namedUri = `${baseDir}BhoomiShakti-Passport-${safeCrop}-${safeCode}.pdf`;
    try {
      await FileSystem.deleteAsync(namedUri, { idempotent: true });
      await FileSystem.moveAsync({ from: uri, to: namedUri });
      finalUri = namedUri;
    } catch {
      finalUri = uri;
    }
  }

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error(params.t.exportSharingUnavailable);
  }

  await Sharing.shareAsync(finalUri, {
    mimeType: 'application/pdf',
    dialogTitle: params.t.passportPdfDialogTitle,
    UTI: 'com.adobe.pdf',
  });
}
