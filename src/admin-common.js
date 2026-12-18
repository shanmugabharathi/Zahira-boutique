import { supabase } from './supabaseClient.js';

/** Verify the shared Supabase session and assigned database role on every admin page. */
export async function requireStaffPage({ ownerOnly = false } = {}) {
  const status = document.querySelector('#access-status');
  const content = document.querySelector('#page-content');
  const emailEl = document.querySelector('#admin-user-email');
  const roleEl = document.querySelector('#admin-user-role');

  const showError = (message) => {
    if (status) status.textContent = message;
    console.error(message);
  };

  if (!supabase) {
    showError('Supabase is not configured. Add the Project URL and publishable key in src/supabaseClient.js.');
    return null;
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData?.session) {
    window.location.replace('index.html#account');
    return null;
  }

  const { data: role, error: roleError } = await supabase.rpc('get_my_role');
  if (roleError) {
    showError('Could not verify your account permissions. Please try again.');
    return null;
  }

  if (!['owner', 'staff'].includes(role)) {
    window.location.replace('index.html');
    return null;
  }

  if (ownerOnly && role !== 'owner') {
    window.location.replace('admin.html');
    return null;
  }

  if (emailEl) emailEl.textContent = sessionData.session.user.email || 'Signed-in account';
  if (roleEl) roleEl.textContent = role.toUpperCase();

  if (role === 'owner') {
    const reportsLink = document.querySelector('#reports-nav-link');
    if (reportsLink) reportsLink.hidden = false;
  }

  if (status) status.hidden = true;
  if (content) content.hidden = false;

  const logoutButton = document.querySelector('#admin-logout');
  if (logoutButton) {
    logoutButton.addEventListener('click', async () => {
      logoutButton.disabled = true;
      const { error } = await supabase.auth.signOut();
      if (error) {
        logoutButton.disabled = false;
        showError(`Could not log out: ${error.message}`);
        return;
      }
      sessionStorage.removeItem('zahira_pos_cart');
      sessionStorage.removeItem('zahira_pos_pending_sale');
      window.location.replace('index.html');
    });
  }

  return { user: sessionData.session.user, role };
}

export function formatLkr(value) {
  return `LKR ${Number(value || 0).toLocaleString('en-LK')}`;
}

export function makeAdminCard() {
  const card = document.createElement('article');
  card.className = 'product-card admin-record-card';
  return card;
}
