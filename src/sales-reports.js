import './style.css';
import { supabase } from './supabaseClient.js';
import { requireStaffPage, formatLkr, makeAdminCard } from './admin-common.js';

const access = await requireStaffPage({ ownerOnly: true });
if (!access) throw new Error('Owner access required');

const form = document.querySelector('#report-filter-form');
const startInput = document.querySelector('#report-start-date');
const endInput = document.querySelector('#report-end-date');
const message = document.querySelector('#report-message');
const summaryCards = document.querySelector('#report-summary-cards');
const breakdown = document.querySelector('#report-payment-breakdown');
const loadButton = document.querySelector('#load-report-button');
const exportButton = document.querySelector('#export-report-csv');

let currentReport = null;
let currentPeriod = null;

function dateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function startOfLocalDayIso(dateValue) {
  return new Date(`${dateValue}T00:00:00`).toISOString();
}

function endExclusiveIso(dateValue) {
  const date = new Date(`${dateValue}T00:00:00`);
  date.setDate(date.getDate() + 1);
  return date.toISOString();
}

function addMetric(label, value, note = '') {
  const card = makeAdminCard();
  card.classList.add('report-metric-card');
  const body = document.createElement('div');
  body.className = 'product-info';
  const title = document.createElement('p');
  title.className = 'report-metric-label';
  title.textContent = label;
  const figure = document.createElement('h2');
  figure.className = 'report-metric-value';
  figure.textContent = value;
  body.append(title, figure);
  if (note) {
    const foot = document.createElement('small');
    foot.className = 'muted-note';
    foot.textContent = note;
    body.appendChild(foot);
  }
  card.appendChild(body);
  summaryCards.appendChild(card);
}

function renderReport(report) {
  summaryCards.replaceChildren();
  breakdown.replaceChildren();

  addMetric('Paid revenue', formatLkr(report.paid_revenue_lkr));
  addMetric('Completed sales', String(report.paid_sales_count ?? 0));
  addMetric('Pending sales', String(report.pending_sales_count ?? 0), `Pending value: ${formatLkr(report.pending_total_lkr)}`);
  addMetric('Cancelled sales', String(report.cancelled_sales_count ?? 0));

  const rows = [
    ['Cash', report.cash_revenue_lkr],
    ['Bank transfer', report.bank_transfer_revenue_lkr],
    ['Card', report.card_revenue_lkr],
  ];

  const table = document.createElement('table');
  table.className = 'report-breakdown-table';
  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');
  ['Payment method', 'Paid revenue'].forEach((label) => {
    const th = document.createElement('th');
    th.textContent = label;
    headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);
  const tbody = document.createElement('tbody');
  rows.forEach(([label, amount]) => {
    const tr = document.createElement('tr');
    const methodCell = document.createElement('td');
    methodCell.textContent = label;
    const amountCell = document.createElement('td');
    amountCell.textContent = formatLkr(amount);
    tr.append(methodCell, amountCell);
    tbody.appendChild(tr);
  });
  table.append(thead, tbody);
  breakdown.appendChild(table);
}

async function loadReport(startDate, endDate) {
  if (!startDate || !endDate) {
    message.textContent = 'Choose both a start date and an end date.';
    return;
  }
  if (startDate > endDate) {
    message.textContent = 'The start date must be on or before the end date.';
    return;
  }

  loadButton.disabled = true;
  exportButton.disabled = true;
  message.textContent = 'Generating report...';
  summaryCards.replaceChildren();
  breakdown.replaceChildren();

  try {
    const { data, error } = await supabase.rpc('get_owner_sales_summary', {
      p_start: startOfLocalDayIso(startDate),
      p_end: endExclusiveIso(endDate),
    });
    if (error) throw error;
    if (!data || typeof data !== 'object') {
      throw new Error('The report returned an unexpected response.');
    }

    currentReport = data;
    currentPeriod = { startDate, endDate };
    renderReport(data);
    message.textContent = `Report generated for ${startDate} through ${endDate}.`;
    exportButton.disabled = false;
  } catch (error) {
    console.error('Sales report error:', error);
    message.textContent = `Could not generate report: ${error.message}`;
    summaryCards.textContent = 'No report data available.';
  } finally {
    loadButton.disabled = false;
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  loadReport(startInput.value, endInput.value);
});

document.querySelectorAll('[data-report-days]').forEach((button) => {
  button.addEventListener('click', () => {
    const days = Number(button.dataset.reportDays);
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - (days - 1));
    startInput.value = dateInputValue(start);
    endInput.value = dateInputValue(end);
    loadReport(startInput.value, endInput.value);
  });
});

exportButton.addEventListener('click', () => {
  if (!currentReport || !currentPeriod) return;
  const rows = [
    ['Report start', currentPeriod.startDate],
    ['Report end', currentPeriod.endDate],
    ['Paid revenue LKR', currentReport.paid_revenue_lkr ?? 0],
    ['Completed sales', currentReport.paid_sales_count ?? 0],
    ['Cash revenue LKR', currentReport.cash_revenue_lkr ?? 0],
    ['Bank transfer revenue LKR', currentReport.bank_transfer_revenue_lkr ?? 0],
    ['Card revenue LKR', currentReport.card_revenue_lkr ?? 0],
    ['Pending sales', currentReport.pending_sales_count ?? 0],
    ['Pending value LKR', currentReport.pending_total_lkr ?? 0],
    ['Cancelled sales', currentReport.cancelled_sales_count ?? 0],
  ];
  const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `zahira-sales-report-${currentPeriod.startDate}-to-${currentPeriod.endDate}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});

// Default to the last 30 calendar days, inclusive.
const today = new Date();
const firstDay = new Date(today);
firstDay.setDate(firstDay.getDate() - 29);
startInput.value = dateInputValue(firstDay);
endInput.value = dateInputValue(today);
await loadReport(startInput.value, endInput.value);
