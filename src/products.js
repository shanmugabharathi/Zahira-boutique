import './style.css';
import { supabase } from './supabaseClient.js';
import { requireStaffPage, formatLkr } from './admin-common.js';

const access = await requireStaffPage();
if (!access) throw new Error('Staff access required');

const productForm = document.querySelector('#admin-product-form');
const productMessage = document.querySelector('#product-message');
const productList = document.querySelector('#product-list');
const productSearch = document.querySelector('#product-search');
const editSection = document.querySelector('#edit-product-section');
const editForm = document.querySelector('#edit-product-form');
const editMessage = document.querySelector('#edit-product-message');
let allProducts = [];

async function uploadImage(file) {
  if (!file) return null;
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) throw new Error('Choose a JPG, PNG or WebP image.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Image must be smaller than 5 MB.');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `products/${crypto.randomUUID()}-${safeName}`;
  const { error } = await supabase.storage.from('product-images').upload(path, file, {
    cacheControl: '3600', upsert: false, contentType: file.type,
  });
  if (error) throw error;
  const { data } = supabase.storage.from('product-images').getPublicUrl(path);
  return data.publicUrl;
}

async function loadProducts() {
  productList.textContent = 'Loading products...';
  const { data, error } = await supabase.from('products')
    .select('id,name,category,description,price_lkr,stock_quantity,image_url,is_active,created_at')
    .order('created_at', { ascending: false });
  if (error) {
    productList.textContent = `Could not load products: ${error.message}`;
    return;
  }
  allProducts = data || [];
  renderProducts();
}

function renderProducts() {
  const query = productSearch.value.trim().toLowerCase();
  const filtered = allProducts.filter((p) =>
    p.name.toLowerCase().includes(query) || (p.category || '').toLowerCase().includes(query));
  productList.replaceChildren();
  if (!filtered.length) {
    productList.textContent = 'No matching products found.';
    return;
  }
  for (const product of filtered) {
    const card = document.createElement('article');
    card.className = 'product-card admin-record-card';
    if (product.image_url) {
      const image = document.createElement('img');
      image.className = 'admin-product-thumb';
      image.src = product.image_url;
      image.alt = product.name;
      card.appendChild(image);
    }
    const body = document.createElement('div');
    body.className = 'product-info';
    const name = document.createElement('h3'); name.textContent = product.name;
    const category = document.createElement('p'); category.textContent = `Category: ${product.category}`;
    const price = document.createElement('p'); price.textContent = `Price: ${formatLkr(product.price_lkr)}`;
    const stock = document.createElement('p'); stock.textContent = `Stock: ${product.stock_quantity}`;
    const state = document.createElement('p'); state.textContent = product.is_active ? 'Active' : 'Inactive';
    const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = '✏️ Edit Product';
    edit.addEventListener('click', () => openEdit(product.id));
    body.append(name, category, price, stock, state, edit);
    card.appendChild(body);
    productList.appendChild(card);
  }
}

productSearch.addEventListener('input', renderProducts);

productForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = document.querySelector('#product-name').value.trim();
  const category = document.querySelector('#product-category').value.trim();
  const description = document.querySelector('#product-description').value.trim();
  const price = Number(document.querySelector('#product-price').value);
  const stock = Number(document.querySelector('#product-stock').value);
  if (!name || !category || !Number.isSafeInteger(price) || price < 0 || !Number.isSafeInteger(stock) || stock < 0) {
    productMessage.textContent = 'Enter a product name, category, whole-number price and valid stock.';
    return;
  }
  const submit = productForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  productMessage.textContent = 'Saving product...';
  try {
    const chosenFile = document.querySelector('#product-image-file').files[0];
    let imageUrl = document.querySelector('#product-image').value.trim() || null;
    if (chosenFile) imageUrl = await uploadImage(chosenFile);
    const { error } = await supabase.from('products').insert({
      name, category, description: description || null, price_lkr: price,
      stock_quantity: stock, image_url: imageUrl, is_active: true,
    });
    if (error) throw error;
    productMessage.textContent = 'Product added successfully.';
    productForm.reset();
    await loadProducts();
  } catch (error) {
    productMessage.textContent = `Could not save product: ${error.message}`;
    console.error(error);
  } finally {
    submit.disabled = false;
  }
});

function openEdit(id) {
  const p = allProducts.find((item) => item.id === id);
  if (!p) return;
  document.querySelector('#edit-product-id').value = p.id;
  document.querySelector('#edit-product-name').value = p.name;
  document.querySelector('#edit-product-category').value = p.category;
  document.querySelector('#edit-product-description').value = p.description || '';
  document.querySelector('#edit-product-price').value = p.price_lkr;
  document.querySelector('#edit-product-stock').value = p.stock_quantity;
  document.querySelector('#edit-product-image').value = p.image_url || '';
  document.querySelector('#edit-product-image-file').value = '';
  document.querySelector('#edit-product-active').checked = p.is_active;
  editMessage.textContent = '';
  editSection.hidden = false;
  editSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

editForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = document.querySelector('#edit-product-id').value;
  const name = document.querySelector('#edit-product-name').value.trim();
  const category = document.querySelector('#edit-product-category').value.trim();
  const description = document.querySelector('#edit-product-description').value.trim();
  const price = Number(document.querySelector('#edit-product-price').value);
  const stock = Number(document.querySelector('#edit-product-stock').value);
  const isActive = document.querySelector('#edit-product-active').checked;
  if (!name || !category || !Number.isSafeInteger(price) || price < 0 || !Number.isSafeInteger(stock) || stock < 0) {
    editMessage.textContent = 'Enter valid product details.';
    return;
  }
  const submit = editForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  editMessage.textContent = 'Saving changes...';
  try {
    const file = document.querySelector('#edit-product-image-file').files[0];
    let imageUrl = document.querySelector('#edit-product-image').value.trim() || null;
    if (file) imageUrl = await uploadImage(file);
    const { data, error } = await supabase.from('products').update({
      name, category, description: description || null, price_lkr: price,
      stock_quantity: stock, image_url: imageUrl, is_active: isActive,
    }).eq('id', id).select('id').maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('No product was updated. Check account permissions.');
    editMessage.textContent = 'Product updated successfully.';
    await loadProducts();
    setTimeout(() => { editSection.hidden = true; }, 700);
  } catch (error) {
    editMessage.textContent = `Update failed: ${error.message}`;
    console.error(error);
  } finally {
    submit.disabled = false;
  }
});

document.querySelector('#cancel-edit-product').addEventListener('click', () => {
  editForm.reset();
  editSection.hidden = true;
  editMessage.textContent = '';
});

await loadProducts();
