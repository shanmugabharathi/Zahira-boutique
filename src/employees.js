import './style.css';
import { supabase } from './supabaseClient.js';
import { requireStaffPage } from './admin-common.js';

const access = await requireStaffPage({ ownerOnly: true });
if (!access) throw new Error('Owner access required');

const form = document.querySelector('#employee-access-form');
const emailInput = document.querySelector('#employee-email');
const message = document.querySelector('#employee-message');
const list = document.querySelector('#employee-list');

async function loadEmployees() {
  list.textContent = 'Loading employees...';
  const { data, error } = await supabase.rpc('list_staff_accounts');
  if (error) { list.textContent = `Could not load employees: ${error.message}`; return; }
  list.replaceChildren();
  if (!data?.length) { list.textContent = 'No employees have been assigned Staff access yet.'; return; }
  data.forEach((employee) => {
    const card = document.createElement('article'); card.className = 'product-card admin-record-card';
    const body = document.createElement('div'); body.className = 'product-info';
    const name = document.createElement('h3'); name.textContent = employee.full_name || 'Employee';
    const email = document.createElement('p'); email.textContent = employee.email;
    const role = document.createElement('p'); role.textContent = 'Role: STAFF';
    const assigned = document.createElement('p'); assigned.textContent = `Assigned: ${new Date(employee.assigned_at).toLocaleString('en-LK')}`;
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'danger-button'; remove.textContent = 'Remove Staff Access';
    remove.addEventListener('click', async () => {
      if (!window.confirm(`Remove Staff access for ${employee.email}?`)) return;
      remove.disabled = true;
      const { data: result, error: actionError } = await supabase.rpc('set_staff_access', { p_email: employee.email, p_enabled: false });
      if (actionError) { message.textContent = actionError.message; remove.disabled = false; return; }
      message.textContent = result;
      await loadEmployees();
    });
    body.append(name, email, role, assigned, remove); card.appendChild(body); list.appendChild(card);
  });
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  message.textContent = 'Updating permissions...';
  const { data, error } = await supabase.rpc('set_staff_access', {
    p_email: emailInput.value.trim(), p_enabled: true,
  });
  if (error) message.textContent = error.message;
  else { message.textContent = data; form.reset(); await loadEmployees(); }
  button.disabled = false;
});

document.querySelector('#refresh-employees').addEventListener('click', loadEmployees);
await loadEmployees();
