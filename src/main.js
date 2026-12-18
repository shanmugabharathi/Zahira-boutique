import './style.css';
import { supabase } from './supabaseClient.js';

document.querySelector('#year').textContent = new Date().getFullYear();

const productsEl = document.querySelector('#products');
if (supabase) {
  loadProducts();
} else {
  productsEl.innerHTML = '<div class="empty-state">Your website is ready. Add your Supabase URL and publishable key in <code>src/supabaseClient.js</code> to connect it.</div>';
}

async function loadProducts() {
  const { data, error } = await supabase
    .from('products')
    .select('id, name, description, category, price_lkr, image_url')
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  if (error) {
    productsEl.innerHTML = '<div class="empty-state">Could not load products yet. Check the products table permissions and try again.</div>';
    console.error(error);
    return;
  }
  if (!data?.length) {
    productsEl.innerHTML = '<div class="empty-state">No products have been added yet. Add products in Supabase Table Editor.</div>';
    return;
  }
  productsEl.innerHTML = data.map(product => `
    <article class="product-card">
      <div class="product-image">${product.image_url ? `<img src="${escapeHtml(product.image_url)}" alt="${escapeHtml(product.name)}">` : '<span>👗</span>'}</div>
      <div class="product-info"><small>${escapeHtml(product.category || 'Boutique collection')}</small>
      <h3>${escapeHtml(product.name)}</h3><p>${escapeHtml(product.description || '')}</p>
<strong>LKR ${Number(product.price_lkr).toLocaleString('en-LK')}</strong>
<button class="add-to-cart" data-id="${escapeHtml(product.id)}" type="button">
  Add to Cart 🛍️
</button>
</div>    </article>`).join('');
}

document.querySelector('#auth-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!supabase) return showAuthMessage('Add your Supabase settings in src/supabaseClient.js first.');
  const email = document.querySelector('#email').value.trim();
  const password = document.querySelector('#password').value;
  const { error } = await supabase.auth.signUp({ email, password });
  showAuthMessage(error ? error.message : 'Sign-up request sent. Check your email if confirmation is enabled.');
});


document.querySelector('#login').addEventListener('click', async () => {
  if (!supabase) {
    return showAuthMessage('Supabase is not connected.');
  }

  const email = document.querySelector('#email').value.trim();
  const password = document.querySelector('#password').value;

  if (!email || !password) {
    return showAuthMessage('Enter your email and password.');
  }

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    return showAuthMessage(error.message);
  }

  // Check the account's assigned role in Supabase
  const { data: role, error: roleError } =
    await supabase.rpc('get_my_role');

  if (roleError) {
    await supabase.auth.signOut();
    return showAuthMessage(
      'Could not verify your permissions. Please contact the administrator.'
    );
  }

  if (role === 'owner' || role === 'staff') {
    window.location.href = 'admin.html';
  } else {
    window.location.href = 'index.html';
  }
});


function showAuthMessage(message) {
  document.querySelector('#auth-message').textContent = message;
}
function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
// Shopping cart
const cart = [];

productsEl.addEventListener('click', (event) => {
  const button = event.target.closest('.add-to-cart');
  if (!button) return;

  const productId = button.dataset.id;
  const productCard = button.closest('.product-card');

  const productName = productCard.querySelector('h3').textContent;
  const priceText = productCard.querySelector('strong').textContent;
  const price = Number(priceText.replace(/[^\d.]/g, ''));

  const existing = cart.find(item => item.id === productId);

  if (existing) {
    existing.quantity++;
  } else {
    cart.push({
      id: productId,
      name: productName,
      price,
      quantity: 1
    });
  }

  renderCart();
});


const cartItemsEl = document.querySelector('#cart-items');

cartItemsEl.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const item = cart.find(item => item.id === button.dataset.id);
  if (!item) return;

  if (button.dataset.action === 'increase') {
    item.quantity++;
  } else if (button.dataset.action === 'decrease') {
    item.quantity--;
    if (item.quantity <= 0) {
      cart.splice(cart.indexOf(item), 1);
    }
  } else if (button.dataset.action === 'remove') {
    cart.splice(cart.indexOf(item), 1);
  }

  renderCart();
});

function renderCart() {
  const cartCount = document.querySelector('#cart-count');
  const cartTotal = document.querySelector('#cart-total');

  cartItemsEl.innerHTML = '';

  let total = 0;
  let count = 0;

  if (cart.length === 0) {
    cartItemsEl.innerHTML =
      '<div class="empty-state">Your shopping cart is empty.</div>';
  }

  cart.forEach(item => {
    total += item.price * item.quantity;
    count += item.quantity;

    const row = document.createElement('div');
    row.className = 'cart-row';

    const name = document.createElement('span');
    name.textContent = `${item.name} — LKR ${(item.price * item.quantity).toLocaleString('en-LK')}`;

    const decrease = document.createElement('button');
    decrease.textContent = '−';
    decrease.dataset.action = 'decrease';
    decrease.dataset.id = item.id;

    const quantity = document.createElement('span');
    quantity.textContent = item.quantity;

    const increase = document.createElement('button');
    increase.textContent = '+';
    increase.dataset.action = 'increase';
    increase.dataset.id = item.id;

    const remove = document.createElement('button');
    remove.textContent = 'Remove';
    remove.dataset.action = 'remove';
    remove.dataset.id = item.id;

    row.append(name, decrease, quantity, increase, remove);
    cartItemsEl.appendChild(row);
  });

  cartCount.textContent = count;
  cartTotal.textContent =
    `Total: LKR ${total.toLocaleString('en-LK')}`;
}
