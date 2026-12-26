import { Platform } from 'react-native';
import * as Print from 'expo-print';
import { Directory, File, Paths } from 'expo-file-system';
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  brand,
  formatDateTime,
  type OrderWithRelations,
} from '@agriconnect/shared';

/** Invoice number mirrors the order number (ORD-1001 -> INV-1001). */
export function invoiceNumber(orderNo: string): string {
  return orderNo.replace(/^ORD/i, 'INV');
}

function esc(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function rs(value: number): string {
  return `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Simple A4 order invoice HTML, following the shared invoice sample format.
 * All colors come from packages/shared/src/brand.json (single color source).
 */
export function buildInvoiceHtml(order: OrderWithRelations): string {
  const c = brand.colors;
  const inv = invoiceNumber(order.order_no);
  const subtotal = order.subtotal || order.items.reduce((s, i) => s + i.unit_price * i.qty, 0);
  const discount = order.discount || 0;
  const charges = Math.max(0, Number((order.total - subtotal + discount).toFixed(2)));
  const grand = Number((subtotal - discount + charges).toFixed(2));

  // Distribute the order-level discount across lines so the table reconciles with totals.
  let allocated = 0;
  const lines = order.items.map((item, idx) => {
    const gross = item.line_total || item.unit_price * item.qty;
    const itemDiscount =
      idx === order.items.length - 1
        ? Number((discount - allocated).toFixed(2))
        : Number(((subtotal > 0 ? (gross / subtotal) * discount : 0)).toFixed(2));
    allocated += itemDiscount;
    return { ...item, gross, itemDiscount, amount: Number((gross - itemDiscount).toFixed(2)) };
  });

  const lastHistory = order.history.length > 0 ? order.history[order.history.length - 1] : null;
  const updated = lastHistory ? formatDateTime(lastHistory.created_at) : formatDateTime(order.created_at);
  const paid = order.payment_status === 'collected';
  const paymentTime = lastHistory ? formatDateTime(lastHistory.created_at) : updated;
  const address = [order.delivery_address, order.village_name].filter(Boolean).join(', ') || '—';

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Order Invoice ${esc(inv)}</title>
<style>
@page{size:A4;margin:12mm}
body{margin:0;background:white;color:${c.text};font:14px/1.5 system-ui,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{background:white;max-width:760px;margin:20px auto;padding:32px;border-top:8px solid ${c.primaryButton}}
.top,.cols{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap}
h1{margin:0;font-size:24px}h2{font-size:15px;margin:22px 0 6px;color:${c.primaryDark}}p{margin:0}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;margin-top:20px}
th,td{padding:8px;border-bottom:1px solid ${c.border};text-align:right}
th{background:${c.primaryLight}}
th:first-child,td:first-child{text-align:left}
.totals{margin-left:auto;width:280px}.totals div{display:flex;justify-content:space-between}
.grand{font-weight:700;font-size:18px;border-top:2px solid ${c.text};margin-top:6px;padding-top:6px}
.box{background:${c.primaryLight};padding:12px 16px;margin-top:16px;border-radius:8px}
@media print{.page{margin:0;padding:0;max-width:none}}
</style></head><body>
<div class="page">
<div class="top"><div><h1>${esc(brand.name)}</h1><p>${esc(brand.tagline)}</p></div>
<div><h1>Order Invoice</h1><p>Invoice no: ${esc(inv)}<br>Order no: ${esc(order.order_no)}<br>Order date: ${esc(formatDateTime(order.created_at))}</p></div></div>
<div class="cols"><div><h2>Billed to</h2><p>${esc(order.farmer_name)}<br>+91 ${esc(order.farmer_phone)}<br>${esc(address)}</p></div>
<div><h2>Order status</h2><p><b>${esc(ORDER_STATUS_LABELS[order.status] ?? order.status)}</b> · ${esc(PAYMENT_STATUS_LABELS[order.payment_status] ?? order.payment_status)}<br>Updated ${esc(updated)}</p></div></div>
<div class="scroll"><table><tr><th>Product</th><th>Pack</th><th>Qty</th><th>Price</th><th>Discount</th><th>Amount</th></tr>
${lines.map((i) => `<tr><td>${esc(i.product_name)}</td><td>${esc(i.pack_size)}</td><td>${i.qty}</td><td>${rs(i.unit_price)}</td><td>${rs(i.itemDiscount)}</td><td>${rs(i.amount)}</td></tr>`).join('')}
</table></div>
<div class="totals"><div><span>Subtotal</span><span>${rs(subtotal)}</span></div><div><span>Discount</span><span>− ${rs(discount)}</span></div><div><span>Other charges</span><span>${rs(charges)}</span></div><div class="grand"><span>Grand total</span><span>${rs(grand)}</span></div></div>
${paid ? `<div class="box"><h2 style="margin-top:0">Payment received</h2><p>Amount paid: <b>${rs(grand)}</b><br>Method: Cash on delivery<br>Paid on: ${esc(paymentTime)}</p></div>` : ''}
<p style="margin-top:24px">Order receipt generated by ${esc(brand.name)}. This is not a GST tax invoice.</p>
</div></body></html>`;
}

/**
 * Generates an A4 PDF and saves it directly into the app's Invoices folder
 * (visible in the device Files app) — no share sheet.
 */
export async function generateAndSaveInvoice(order: OrderWithRelations): Promise<string> {
  if (Platform.OS === 'web') {
    await printInvoice(order);
    return 'print dialog';
  }
  const html = buildInvoiceHtml(order);
  const { uri } = await Print.printToFileAsync({
    html,
    width: 595.28,
    height: 841.89,
  });
  const folder = new Directory(Paths.document, 'Invoices');
  if (!folder.exists) folder.create();
  const fileName = `Invoice_${invoiceNumber(order.order_no)}.pdf`;
  const destination = new File(folder, fileName);
  if (destination.exists) destination.delete();
  await new File(uri).copy(destination);
  return `Invoices/${fileName}`;
}

/** Opens the native print dialog directly with the invoice HTML. */
export async function printInvoice(order: OrderWithRelations): Promise<void> {
  await Print.printAsync({
    html: buildInvoiceHtml(order),
    width: 595.28,
    height: 841.89,
  });
}
