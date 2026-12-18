
import './style.css';
import { supabase } from './supabaseClient.js';
import {
  requireStaffPage,
  formatLkr,
  makeAdminCard
} from './admin-common.js';

// Verify Owner or Staff login
const access = await requireStaffPage();

if (!access) {
  throw new Error('Staff access required');
}

// Page elements
const dateInput = document.querySelector('#cash-business-date');
const expectedValue = document.querySelector('#expected-cash-value');
const countedPreview = document.querySelector('#cash-counted-preview');
const coinsInput = document.querySelector('#cash-other-coins');
const form = document.querySelector('#cash-reconciliation-form');
const submitButton = document.querySelector('#submit-cash-count');
const message = document.querySelector('#cash-count-message');
const resultPanel = document.querySelector('#cash-reconciliation-result');

const ownerReview = document.querySelector('#owner-cash-review');
const ownerReviewMessage = document.querySelector('#owner-cash-review-message');
const ownerReviewList = document.querySelector('#owner-cash-review-list');
const refreshOwnerReview = document.querySelector('#refresh-owner-cash-review');

const denominationInputs = [
  ...document.querySelectorAll('.cash-note-count')
];

// Get today's date in Sri Lanka timezone
function getColomboDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(part => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

// Read note quantities
function getCounts() {
  const counts = {};

  for (const input of denominationInputs) {
    const raw = input.value.trim();
    const count = raw === '' ? 0 : Number(raw);

    if (
      !Number.isSafeInteger(count) ||
      count < 0 ||
      count > 1000000
    ) {
      throw new Error(
        `Enter a valid quantity for LKR ${input.dataset.denomination}.`
      );
    }

    counts[input.dataset.denomination] = count;
  }

  const coinsRaw = coinsInput.value.trim();
  const coins = coinsRaw === '' ? 0 : Number(coinsRaw);

  if (
    !Number.isSafeInteger(coins) ||
    coins < 0 ||
    coins > 1000000000
  ) {
    throw new Error('Enter a valid total coin amount.');
  }

  return { counts, coins };
}

// Calculate all physical cash in the shared drawer
function calculatePhysicalCash() {
  const { counts, coins } = getCounts();

  const noteTotal = Object.entries(counts).reduce(
    (sum, [denomination, count]) =>
      sum + Number(denomination) * count,
    0
  );

  const total = noteTotal + coins;

  if (!Number.isSafeInteger(total)) {
    throw new Error('The cash total is too large.');
  }

  countedPreview.textContent = formatLkr(total);

  return total;
}

// Get expected cash from ALL employees' paid Cash sales
async function loadExpectedCash() {
  if (!dateInput.value) return;

  expectedValue.textContent = 'Loading...';
  resultPanel.hidden = true;

  const { data, error } = await supabase.rpc(
    'get_shared_cash_expected',
    {
      p_business_date: dateInput.value
    }
  );

  if (error) {
    expectedValue.textContent = 'Unavailable';
    message.textContent =
      'Could not calculate expected cash: ' + error.message;

    console.error(error);
    return;
  }

  expectedValue.textContent = formatLkr(data);
  message.textContent = '';
}

// Display the result of a submitted count
function renderSubmissionResult(result) {
  resultPanel.replaceChildren();
  resultPanel.hidden = false;

  const heading = document.createElement('h3');
  const detail = document.createElement('p');
  const expected = document.createElement('p');
  const counted = document.createElement('p');
  const difference = document.createElement('p');

  expected.textContent =
    'Expected cash: ' + formatLkr(result.expected_cash_lkr);

  counted.textContent =
    'Physical cash counted: ' + formatLkr(result.cash_counted_lkr);

  const amount = Math.abs(Number(result.difference_lkr));

  if (result.status === 'matched') {
    resultPanel.className =
      'cash-result-panel cash-result-matched';

    heading.textContent = 'Cash count matched!';
    detail.textContent =
      'The shared drawer matches the expected cash sales.';

    difference.textContent = 'Difference: LKR 0';

  } else if (result.status === 'shortage') {
    resultPanel.className =
      'cash-result-panel cash-result-shortage';

    heading.textContent = 'Cash shortage detected!';
    detail.textContent =
      'The shared drawer has less cash than expected. ' +
      'An alert is available on the Owner Dashboard.';

    difference.textContent =
      'Shortage: ' + formatLkr(amount);

  } else {
    resultPanel.className =
      'cash-result-panel cash-result-surplus';

    heading.textContent = 'Cash surplus detected!';
    detail.textContent =
      'The shared drawer contains more cash than expected. ' +
      'An alert is available on the Owner Dashboard.';

    difference.textContent =
      'Surplus: ' + formatLkr(amount);
  }

  resultPanel.append(
    heading,
    detail,
    expected,
    counted,
    difference
  );
}

// Owner reviews the single shared drawer submission
async function loadOwnerReview() {
  if (access.role !== 'owner') return;

  ownerReview.hidden = false;
  ownerReviewMessage.textContent = 'Loading shared drawer record...';
  ownerReviewList.replaceChildren();

  const { data, error } = await supabase.rpc(
    'list_shared_cash_reconciliations',
    {
      p_business_date: dateInput.value || null
    }
  );

  if (error) {
    ownerReviewMessage.textContent =
      'Could not load cash records: ' + error.message;

    console.error(error);
    return;
  }

  if (!data?.length) {
    ownerReviewMessage.textContent =
      'No shared drawer count has been submitted for this date.';
    return;
  }

  ownerReviewMessage.textContent =
    `${data.length} shared drawer record(s) found.`;

  data.forEach(record => {
    const card = makeAdminCard();
    const body = document.createElement('div');
    body.className = 'product-info';

    const heading = document.createElement('h3');
    heading.textContent =
      'Submitted by: ' +
      (record.submitted_by_email || 'Employee account');

    const status = document.createElement('p');
    status.className =
      record.reconciliation_status === 'matched'
        ? 'status-paid'
        : 'cash-discrepancy-status';

    status.textContent =
      record.reconciliation_status.toUpperCase();

    const date = document.createElement('p');
    date.textContent = 'Business date: ' + record.business_date;

    const expected = document.createElement('p');
    expected.textContent =
      'Expected cash: ' + formatLkr(record.expected_cash_lkr);

    const counted = document.createElement('p');
    counted.textContent =
      'Physical cash: ' + formatLkr(record.cash_counted_lkr);

    const difference = document.createElement('p');
    const amount = Math.abs(Number(record.difference_lkr));

    if (record.reconciliation_status === 'shortage') {
      difference.textContent = 'Shortage: ' + formatLkr(amount);
    } else if (record.reconciliation_status === 'surplus') {
      difference.textContent = 'Surplus: ' + formatLkr(amount);
    } else {
      difference.textContent = 'Difference: LKR 0';
    }

    const notes = document.createElement('p');

    const noteParts = Object.entries(
      record.denomination_counts || {}
    )
      .filter(([, count]) => Number(count) > 0)
      .map(([denomination, count]) =>
        `LKR ${denomination} × ${count}`
      );

    notes.textContent =
      'Notes: ' +
      (noteParts.length ? noteParts.join(', ') : 'None') +
      '; coins: ' + formatLkr(record.other_coins_lkr);

    const submitted = document.createElement('small');
    submitted.textContent =
      'Submitted: ' +
      new Date(record.submitted_at).toLocaleString('en-LK');

    body.append(
      heading,
      status,
      date,
      expected,
      counted,
      difference,
      notes,
      submitted
    );

    // Owner can acknowledge shortage or surplus alerts
    if (
      record.reconciliation_status !== 'matched' &&
      !record.owner_acknowledged_at
    ) {
      const acknowledge = document.createElement('button');
      acknowledge.type = 'button';
      acknowledge.textContent = 'Acknowledge Alert';

      acknowledge.addEventListener('click', async () => {
        acknowledge.disabled = true;

        const { data: acknowledged, error: ackError } =
          await supabase.rpc(
            'acknowledge_shared_cash_reconciliation',
            {
              p_reconciliation_id: record.reconciliation_id
            }
          );

        if (ackError || !acknowledged) {
          ownerReviewMessage.textContent =
            'Could not acknowledge alert: ' +
            (ackError?.message || 'No record was updated.');

          acknowledge.disabled = false;
          return;
        }

        ownerReviewMessage.textContent =
          'Alert acknowledged. The cash record remains saved.';

        await loadOwnerReview();
      });

      body.appendChild(acknowledge);

    } else if (record.owner_acknowledged_at) {
      const acknowledged = document.createElement('small');
      acknowledged.textContent = 'Owner acknowledged this alert.';
      body.appendChild(acknowledged);
    }

    card.appendChild(body);
    ownerReviewList.appendChild(card);
  });
}

// Update cash total whenever note quantities change
for (const input of [...denominationInputs, coinsInput]) {
  input.addEventListener('input', () => {
    try {
      calculatePhysicalCash();
      message.textContent = '';
    } catch (error) {
      countedPreview.textContent = 'Check quantities';
      message.textContent = error.message;
    }
  });
}

// Change selected business date
dateInput.addEventListener('change', async () => {
  await loadExpectedCash();
  await loadOwnerReview();
});

// Submit one shared drawer count
form.addEventListener('submit', async event => {
  event.preventDefault();

  message.textContent = '';
  resultPanel.hidden = true;

  if (!dateInput.value) {
    message.textContent = 'Choose a business date.';
    return;
  }

  let noteCounts;
  let coins;

  try {
    ({ counts: noteCounts, coins } = getCounts());
    calculatePhysicalCash();
  } catch (error) {
    message.textContent = error.message;
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = 'Submitting...';

  try {
    const { data, error } = await supabase.rpc(
      'submit_shared_cash_reconciliation',
      {
        p_business_date: dateInput.value,
        p_denomination_counts: noteCounts,
        p_other_coins_lkr: coins
      }
    );

    if (error) throw error;

    renderSubmissionResult(data);

    message.textContent =
      'The shared drawer cash count has been saved successfully.';

    await loadExpectedCash();
    await loadOwnerReview();

  } catch (error) {
    console.error('Shared cash reconciliation error:', error);

    message.textContent =
      'Could not submit cash count: ' + error.message;

  } finally {
    submitButton.disabled = false;
    submitButton.textContent = 'Submit Shared Drawer Count';
  }
});

// Owner refresh button
refreshOwnerReview?.addEventListener(
  'click',
  loadOwnerReview
);

// Initialize the page
dateInput.value = getColomboDate();
dateInput.max = getColomboDate();

calculatePhysicalCash();
await loadExpectedCash();

if (access.role === 'owner') {
  await loadOwnerReview();
}
