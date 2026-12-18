import './style.css';
import { supabase } from './supabaseClient.js';
import { requireStaffPage } from './admin-common.js';

const access = await requireStaffPage();
if (access) {
  if (access.role === 'owner') {
    await loadOwnerCashAlerts();
    const employeeCard = document.querySelector('#employee-management-card');
    const employeeNav = document.querySelector('#employee-nav-link');
    if (employeeCard) employeeCard.hidden = false;
    if (employeeNav) employeeNav.hidden = false;
    const reportsCard = document.querySelector('#sales-reports-card');
    const reportsNav = document.querySelector('#reports-nav-link');
    if (reportsCard) reportsCard.hidden = false;
    if (reportsNav) reportsNav.hidden = false;
  }
}


async function loadOwnerCashAlerts() {
  const panel = document.querySelector('#cash-alerts-panel');
  const summary = document.querySelector('#cash-alerts-summary');
  const list = document.querySelector('#cash-alerts-list');

  if (!panel || !summary || !list || !supabase) return;

  const { data, error } = await supabase.rpc(
    'get_unacknowledged_shared_cash_alerts'
  );

  if (error) {
    console.error('Could not load shared cash alerts:', error);
    summary.textContent = 'Could not load cash alerts.';
    return;
  }

  list.replaceChildren();

  if (!data || data.length === 0) {
    panel.hidden = true;
    return;
  }

  panel.hidden = false;

  summary.textContent =
    `${data.length} shared drawer discrepancy alert(s) need review.`;

  data.forEach(alert => {
    const item = document.createElement('div');
    item.className = 'cash-alert-item';

    const heading = document.createElement('h3');
    heading.textContent =
      alert.reconciliation_status.toUpperCase();

    const date = document.createElement('p');
    date.textContent =
      'Business date: ' + alert.business_date;

    const employee = document.createElement('p');
    employee.textContent =
      'Submitted by: ' + (alert.submitted_by_email || 'Employee');

    const expected = document.createElement('p');
    expected.textContent =
      'Expected cash: LKR ' +
      Number(alert.expected_cash_lkr).toLocaleString('en-LK');

    const counted = document.createElement('p');
    counted.textContent =
      'Physical cash: LKR ' +
      Number(alert.cash_counted_lkr).toLocaleString('en-LK');

    const difference = document.createElement('p');

    const amount = Math.abs(Number(alert.difference_lkr));

    difference.textContent =
      alert.reconciliation_status.toUpperCase() +
      ': LKR ' + amount.toLocaleString('en-LK');

    item.append(
      heading,
      date,
      employee,
      expected,
      counted,
      difference
    );

    list.appendChild(item);
  });
}
