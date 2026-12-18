import './style.css';
import { supabase } from './supabaseClient.js';
import { requireStaffPage, formatLkr } from './admin-common.js';

const access = await requireStaffPage();
if (!access) throw new Error('Staff access required');

const search = document.querySelector('#sale-product-search');
const results = document.querySelector('#sale-product-results');
const cartEl = document.querySelector('#sale-cart');
const totalEl = document.querySelector('#sale-total');
const message = document.querySelector('#sale-message');
const continueButton = document.querySelector('#continue-to-payment');
const clearButton = document.querySelector('#clear-sale');
let products = [];
let cart = [];

async function loadProducts() {
  results.textContent = 'Loading products...';
  const { data, error } = await supabase.from('products')
    .select('id,name,category,price_lkr,stock_quantity,image_url')
    .eq('is_active', true).gt('stock_quantity', 0).order('name');
  if (error) {
    results.textContent = `Could not load products: ${error.message}`;
    return;
  }
  products = data || [];
  renderProducts();
}

function renderProducts() {
  const q = search.value.trim().toLowerCase();
  const filtered = products.filter((p) => p.name.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q));
  results.replaceChildren();
  if (!filtered.length) {
    results.textContent = 'No matching products in stock.';
    return;
  }
  filtered.forEach((p) => {
    const card = document.createElement('article'); card.className = 'product-card admin-record-card';
    if (p.image_url) { const img = document.createElement('img'); img.className = 'admin-product-thumb'; img.src = p.image_url; img.alt = p.name; card.appendChild(img); }
    const info = document.createElement('div'); info.className = 'product-info';
    const name = document.createElement('h3'); name.textContent = p.name;
    const category = document.createElement('p'); category.textContent = p.category;
    const price = document.createElement('p'); price.textContent = formatLkr(p.price_lkr);
    const stock = document.createElement('p'); stock.textContent = `Available stock: ${p.stock_quantity}`;
    const add = document.createElement('button'); add.type = 'button'; add.textContent = 'Add Item'; add.addEventListener('click', () => addItem(p));
    info.append(name, category, price, stock, add); card.appendChild(info); results.appendChild(card);
  });
}

function addItem(product) {
  const existing = cart.find((item) => item.id === product.id);
  if (existing) {
    if (existing.quantity >= product.stock_quantity) {
      message.textContent = 'The selected quantity cannot exceed available stock.';
      return;
    }
    existing.quantity += 1;
  } else {
    cart.push({ id: product.id, name: product.name, price: product.price_lkr, stock: product.stock_quantity, quantity: 1 });
  }
  message.textContent = '';
  renderCart();
}

function renderCart() {
  cartEl.replaceChildren();
  let total = 0;
  if (!cart.length) cartEl.textContent = 'No products selected yet.';
  cart.forEach((item) => {
    const row = document.createElement('div'); row.className = 'cart-row';
    const label = document.createElement('span'); label.textContent = `${item.name} — ${formatLkr(item.price * item.quantity)}`;
    const minus = document.createElement('button'); minus.type = 'button'; minus.textContent = '−'; minus.addEventListener('click', () => changeQuantity(item.id, -1));
    const qty = document.createElement('span'); qty.textContent = String(item.quantity);
    const plus = document.createElement('button'); plus.type = 'button'; plus.textContent = '+'; plus.disabled = item.quantity >= item.stock; plus.addEventListener('click', () => changeQuantity(item.id, 1));
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'secondary-button'; remove.textContent = 'Remove'; remove.addEventListener('click', () => { cart = cart.filter((x) => x.id !== item.id); renderCart(); });
    row.append(label, minus, qty, plus, remove); cartEl.appendChild(row);
    total += item.price * item.quantity;
  });
  totalEl.textContent = `Total: ${formatLkr(total)}`;
  continueButton.disabled = cart.length === 0;
}

function changeQuantity(id, delta) {
  const item = cart.find((x) => x.id === id);
  if (!item) return;
  item.quantity += delta;
  if (item.quantity <= 0) cart = cart.filter((x) => x.id !== id);
  renderCart();
}

search.addEventListener('input', renderProducts);
clearButton.addEventListener('click', () => { cart = []; message.textContent = ''; renderCart(); });
continueButton.addEventListener('click', () => {
  if (!cart.length) return;
  // Only IDs and quantities are carried forward; the database function re-reads current prices and stock.
  sessionStorage.setItem('zahira_pos_cart', JSON.stringify(cart.map(({ id, quantity }) => ({ product_id: id, quantity }))));
  sessionStorage.removeItem('zahira_pos_pending_sale');
  window.location.href = 'payments.html';
});

await loadProducts();
renderCart();
