import './style.css';
import { supabase } from './supabaseClient.js';
import { requireStaffPage, formatLkr } from './admin-common.js';

const access = await requireStaffPage();
if (!access) throw new Error('Staff access required');

const list = document.querySelector('#sales-history-list');
const message = document.querySelector('#sales-history-message');
const details = document.querySelector('#sales-history-details');
const detailContent = document.querySelector('#sales-history-detail-content');
let sales = [];

async function loadSales() {
  message.textContent = 'Loading sales...';
  list.replaceChildren();
  details.hidden = true;
  const { data, error } = await supabase.from('pos_sales')
    .select('id,receipt_number,created_by,customer_name,customer_phone,payment_method,payment_status,subtotal_lkr,total_lkr,created_at')
    .order('created_at', { ascending: false }).limit(200);
  if (error) { message.textContent = `Could not load sales: ${error.message}`; return; }
  sales = data || [];
  message.textContent = sales.length ? `Showing ${sales.length} recent sales.` : 'No sales have been recorded yet.';
  sales.forEach((sale) => {
    const card = document.createElement('article'); card.className = 'product-card admin-record-card';
    const body = document.createElement('div'); body.className = 'product-info';
    const title = document.createElement('h3'); title.textContent = `Receipt #${sale.receipt_number}`;
    const customer = document.createElement('p'); customer.textContent = `Customer: ${sale.customer_name || 'Walk-in customer'}`;
    const total = document.createElement('p'); total.textContent = `Total: ${formatLkr(sale.total_lkr)}`;
    const payment = document.createElement('p'); payment.textContent = `Payment: ${sale.payment_method.replace('_', ' ')}`;
    const state = document.createElement('p'); state.className = `status-${sale.payment_status}`; state.textContent = `Status: ${sale.payment_status.toUpperCase()}`;
    const date = document.createElement('p'); date.textContent = new Date(sale.created_at).toLocaleString('en-LK');
    const employee = document.createElement('p'); employee.textContent = `Employee reference: ${sale.created_by.slice(0, 8)}`;
    const view = document.createElement('button'); view.type = 'button'; view.textContent = 'View Details'; view.addEventListener('click', () => showDetails(sale));
    body.append(title, customer, total, payment, state, date, employee, view); card.appendChild(body); list.appendChild(card);
  });
}

async function showDetails(sale) {
  details.hidden = false;
  detailContent.replaceChildren();
  const title = document.createElement('h3'); title.textContent = `Receipt #${sale.receipt_number}`; detailContent.appendChild(title);
  const { data: items, error } = await supabase.from('pos_sale_items').select('product_name,unit_price_lkr,quantity,line_total_lkr').eq('sale_id', sale.id).order('created_at');
  if (error) { const p = document.createElement('p'); p.textContent = `Could not load items: ${error.message}`; detailContent.appendChild(p); return; }
  (items || []).forEach((item) => {
    const p = document.createElement('p');
    p.textContent = `${item.product_name} × ${item.quantity} — ${formatLkr(item.line_total_lkr)}`;
    detailContent.appendChild(p);
  });
  const total = document.createElement('h3'); total.textContent = `Total: ${formatLkr(sale.total_lkr)}`; detailContent.appendChild(total);
  const method = document.createElement('p'); method.textContent = `Payment: ${sale.payment_method.replace('_', ' ')} (${sale.payment_status.toUpperCase()})`; detailContent.appendChild(method);
  details.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

document.querySelector('#refresh-sales-history').addEventListener('click', loadSales);
document.querySelector('#back-to-sales-history').addEventListener('click', () => { details.hidden = true; });
await loadSales();
