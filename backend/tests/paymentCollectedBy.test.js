const test = require('node:test');
const assert = require('node:assert/strict');
const { getCollectedByLabel } = require('../controllers/paymentController');

test('exam payments are attributed to the student app', () => {
  assert.equal(getCollectedByLabel('EXAM'), 'paid through student app');
  assert.equal(getCollectedByLabel(' exam '), 'paid through student app');
});

test('other online payments retain their existing collector label', () => {
  assert.equal(getCollectedByLabel('TUITION'), 'Paid through UPI');
});
