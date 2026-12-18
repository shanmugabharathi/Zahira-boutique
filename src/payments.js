import './style.css';
import { supabase } from './supabaseClient.js';
import { requireStaffPage, formatLkr } from './admin-common.js';

const access = await requireStaffPage();
if (!access) throw new Error('Staff access required');

const draftPanel = document.querySelector('#payment-draft-panel');
const draftItems = document.querySelector('#payment-draft-items');
const draftTotal = document.querySelector('#payment-draft-total');
const pendingForm = document.querySelector('#pending-sale-form');
const paymentMessage = document.querySelector('#payment-message');
const pendingPanel = document.querySelector('#pending-payment-panel');
const pendingSummary = document.querySelector('#pending-payment-summary');
const confirmationMessage = document.querySelector('#confirmation-message');
const receiptPanel = document.querySelector('#sale-receipt');
const receiptContent = document.querySelector('#receipt-content');
const emptyMessage = document.querySelector('#payment-empty-message');
const pendingQueue = document.querySelector('#pending-sales-queue');
const pendingQueueMessage = document.querySelector('#pending-sales-message');
const pendingQueueList = document.querySelector('#pending-sales-list');
let currentSaleId = sessionStorage.getItem('zahira_pos_pending_sale');
let draftItemsData = [];

function line(parent, text, strong = false) {
  const p = document.createElement(strong ? 'strong' : 'p');
  p.textContent = text;
  parent.appendChild(p);
  return p;
}

async function loadDraft() {
  const raw = sessionStorage.getItem('zahira_pos_cart');
  if (!raw) {
    await loadPendingSales();
    return;
  }
  let selection;
  try { selection = JSON.parse(raw); } catch { selection = null; }
  if (!Array.isArray(selection) || !selection.length) {
    emptyMessage.textContent = 'The selected sale was empty or could not be read. Please start a new sale.';
    return;
  }
  if (selection.length > 100 || selection.some((x) => !x.product_id || !Number.isSafeInteger(x.quantity) || x.quantity <= 0)) {
    emptyMessage.textContent = 'The selected sale details are invalid. Please start a new sale.';
    return;
  }
  const ids = [...new Set(selection.map((x) => x.product_id))];
  const { data, error } = await supabase.from('products')
    .select('id,name,price_lkr,stock_quantity,is_active')
    .in('id', ids);
  if (error) { emptyMessage.textContent = `Could not verify selected products: ${error.message}`; return; }
  const byId = new Map((data || []).map((p) => [p.id, p]));
  draftItemsData = selection.map((item) => {
    const product = byId.get(item.product_id);
    if (!product || !product.is_active || product.stock_quantity < item.quantity) return null;
    return { product_id: product.id, product_name: product.name, unit_price_lkr: product.price_lkr, quantity: item.quantity, line_total_lkr: product.price_lkr * item.quantity };
  });
  if (draftItemsData.some((x) => !x)) {
    emptyMessage.textContent = 'A selected product is no longer available in the requested quantity. Return to New Sale and update the selection.';
    draftItemsData = [];
    return;
  }
  draftItems.replaceChildren();
  let total = 0;
  draftItemsData.forEach((item) => {
    line(draftItems, `${item.product_name} × ${item.quantity} — ${formatLkr(item.line_total_lkr)}`);
    total += item.line_total_lkr;
  });
  draftTotal.textContent = `Total: ${formatLkr(total)}`;
  pendingQueue.hidden = true;
  draftPanel.hidden = false;
}

async function loadPendingSales() {
  draftPanel.hidden = true;
  pendingQueue.hidden = false;
  pendingQueueMessage.textContent = 'Loading pending payments...';
  pendingQueueList.replaceChildren();
  const { data, error } = await supabase.from('pos_sales')
    .select('id,receipt_number,customer_name,payment_method,total_lkr,created_at')
    .eq('payment_status', 'pending')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) { pendingQueueMessage.textContent = `Could not load pending payments: ${error.message}`; return; }
  if (!data?.length) { pendingQueueMessage.textContent = 'There are no pending payments.'; return; }
  pendingQueueMessage.textContent = `${data.length} pending payment(s).`;
  data.forEach((sale) => {
    const card = document.createElement('article');
    card.className = 'product-card admin-record-card';
    const body = document.createElement('div'); body.className = 'product-info';
    const title = document.createElement('h3'); title.textContent = `Pending sale #${sale.receipt_number}`;
    const customer = document.createElement('p'); customer.textContent = `Customer: ${sale.customer_name || 'Walk-in customer'}`;
    const total = document.createElement('p'); total.textContent = `Total: ${formatLkr(sale.total_lkr)}`;
    const method = document.createElement('p'); method.textContent = `Method: ${sale.payment_method.replace('_', ' ')}`;
    const date = document.createElement('p'); date.textContent = new Date(sale.created_at).toLocaleString('en-LK');
    const open = document.createElement('button'); open.type = 'button'; open.textContent = 'Open Payment';
    open.addEventListener('click', async () => {
      currentSaleId = sale.id;
      sessionStorage.setItem('zahira_pos_pending_sale', currentSaleId);
      await showPendingSale(currentSaleId);
    });
    body.append(title, customer, total, method, date, open); card.appendChild(body); pendingQueueList.appendChild(card);
  });
}

async function showPendingSale(saleId) {
  const { data: sale, error } = await supabase.from('pos_sales').select('*').eq('id', saleId).single();
  if (error) { emptyMessage.textContent = `Could not load pending sale: ${error.message}`; return; }
  const { data: items, error: itemsError } = await supabase.from('pos_sale_items').select('*').eq('sale_id', saleId).order('created_at');
  if (itemsError) { emptyMessage.textContent = `Could not load sale items: ${itemsError.message}`; return; }
  if (sale.payment_status === 'paid') {
    await showReceipt(sale, items || []);
    sessionStorage.removeItem('zahira_pos_pending_sale');
    currentSaleId = null;
    return;
  }
  if (sale.payment_status !== 'pending') {
    emptyMessage.textContent = `This sale has status ${sale.payment_status}. It cannot be confirmed here.`;
    return;
  }
  draftPanel.hidden = true;
  pendingQueue.hidden = true;
  pendingPanel.hidden = false;
  pendingSummary.replaceChildren();
  line(pendingSummary, `Sale total: ${formatLkr(sale.total_lkr)}`, true);
  line(pendingSummary, `Payment method: ${sale.payment_method.replace('_', ' ')}`);
  line(pendingSummary, `Customer: ${sale.customer_name || 'Walk-in customer'}`);
  items.forEach((item) => line(pendingSummary, `${item.product_name} × ${item.quantity} — ${formatLkr(item.line_total_lkr)}`));
}

pendingForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!draftItemsData.length) return;
  const button = document.querySelector('#create-pending-sale');
  button.disabled = true;
  paymentMessage.textContent = 'Creating pending sale...';
  try {
    const items = draftItemsData.map((item) => ({ product_id: item.product_id, quantity: item.quantity }));
    const { data, error } = await supabase.rpc('create_pos_sale', {
      p_items: items,
      p_payment_method: document.querySelector('#payment-method').value,
      p_customer_name: document.querySelector('#payment-customer-name').value.trim() || null,
      p_customer_phone: document.querySelector('#payment-customer-phone').value.trim() || null,
    });
    if (error) throw error;
    currentSaleId = data;
    sessionStorage.setItem('zahira_pos_pending_sale', currentSaleId);
    sessionStorage.removeItem('zahira_pos_cart');
    await showPendingSale(currentSaleId);
  } catch (error) {
    paymentMessage.textContent = `Could not create pending sale: ${error.message}`;
    console.error(error);
  } finally {
    button.disabled = false;
  }
});

async function showReceipt(sale, items) {
  pendingPanel.hidden = true;
  draftPanel.hidden = true;
  pendingQueue.hidden = true;
  emptyMessage.textContent = '';
  receiptPanel.hidden = false;
  receiptContent.replaceChildren();
  const title = document.createElement('h2'); title.textContent = '🦕 Zahira Boutique'; title.className = 'receipt-title'; receiptContent.appendChild(title);
  line(receiptContent, 'PAYMENT RECEIPT', true);
  line(receiptContent, `Receipt Number: ${sale.receipt_number}`);
  line(receiptContent, `Date: ${new Date(sale.created_at).toLocaleString('en-LK')}`);
  line(receiptContent, `Customer: ${sale.customer_name || 'Walk-in customer'}`);
  if (sale.customer_phone) line(receiptContent, `Phone: ${sale.customer_phone}`);
  const divider = document.createElement('hr'); receiptContent.appendChild(divider);
  items.forEach((item) => line(receiptContent, `${item.product_name} | ${item.quantity} × ${formatLkr(item.unit_price_lkr)} = ${formatLkr(item.line_total_lkr)}`));
  const divider2 = document.createElement('hr'); receiptContent.appendChild(divider2);
  line(receiptContent, `Subtotal: ${formatLkr(sale.subtotal_lkr)}`);
  line(receiptContent, `TOTAL: ${formatLkr(sale.total_lkr)}`, true);
  line(receiptContent, `Payment Method: ${sale.payment_method.replace('_', ' ')}`);
  line(receiptContent, 'Payment Status: PAID', true);
  line(receiptContent, `Verified by: ${access.user.email || 'Authorized employee'}`);
  line(receiptContent, 'Thank you for shopping with us!');
}

async function confirmPayment() {
  if (!currentSaleId) return;
  const button = document.querySelector('#confirm-sale-payment');
  button.disabled = true;
  confirmationMessage.textContent = 'Recording payment confirmation...';
  try {
    const reference = document.querySelector('#payment-reference').value.trim();
    const { data: receiptNumber, error } = await supabase.rpc('confirm_pos_payment', {
      p_sale_id: currentSaleId,
      p_payment_reference: reference || null,
    });
    if (error) throw error;
    const { data: sale, error: saleError } = await supabase.from('pos_sales').select('*').eq('id', currentSaleId).single();
    if (saleError) throw saleError;
    if (sale.payment_status !== 'paid') throw new Error('The database has not recorded this sale as paid.');
    const { data: items, error: itemsError } = await supabase.from('pos_sale_items').select('*').eq('sale_id', currentSaleId).order('created_at');
    if (itemsError) throw itemsError;
    if (Number(sale.receipt_number) !== Number(receiptNumber)) console.warn('Receipt number differs from confirmation response.');
    await showReceipt(sale, items || []);
    sessionStorage.removeItem('zahira_pos_pending_sale');
    sessionStorage.removeItem('zahira_pos_cart');
    confirmationMessage.textContent = '';
  } catch (error) {
    confirmationMessage.textContent = `Payment confirmation failed: ${error.message}`;
    console.error(error);
  } finally {
    button.disabled = false;
  }
}

document.querySelector('#confirm-sale-payment').addEventListener('click', confirmPayment);
document.querySelector('#print-receipt').addEventListener('click', () => {
  const printWindow = window.open('', '_blank', 'width=420,height=650');
  if (!printWindow) { alert('Please allow pop-ups to print the receipt.'); return; }
  const printable = receiptContent.innerHTML;
  printWindow.document.open();
  printWindow.document.write(`<!doctype html><html><head><title>Zahira Boutique Receipt</title><style>@page{margin:4mm}body{width:72mm;margin:0 auto;padding:3mm;box-sizing:border-box;font:11px Arial,sans-serif;color:#000}h2{text-align:center;font-size:19px}p{margin:5px 0;line-height:1.5}strong{display:block;margin:5px 0}</style></head><body>${printable}</body></html>`);
  printWindow.document.close();
  setTimeout(() => { printWindow.focus(); printWindow.print(); }, 250);
});

document.querySelector('#refresh-pending-sales').addEventListener('click', loadPendingSales);

if (currentSaleId) await showPendingSale(currentSaleId);
else await loadDraft();
