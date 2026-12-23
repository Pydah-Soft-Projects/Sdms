const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateExamEligibilityOverride } = require('../controllers/examinationController');

test('current fee status overrides a stale eligibility snapshot', () => {
  const result = evaluateExamEligibilityOverride(
    { eligibility_status: 'eligible' },
    { student_data: JSON.stringify({ fee_status: 'due' }) },
  );

  assert.equal(result.isEligible, false);
  assert.equal(result.eligibilityStatus, 'BLOCKED');
});

test('expired permits are blocked using the current student record', () => {
  const result = evaluateExamEligibilityOverride(
    { eligibility_status: 'eligible' },
    {
      fee_status: 'permitted',
      student_data: JSON.stringify({ permit_ending_date: '2000-01-01' }),
    },
  );

  assert.equal(result.isEligible, false);
  assert.equal(result.permitEndingDate, '2000-01-01');
  assert.match(result.blockedReason, /permit expired/i);
});

test('no-due status takes precedence over a stale blocked snapshot', () => {
  const result = evaluateExamEligibilityOverride(
    { eligibility_status: 'blocked' },
    { fee_status: 'no due' },
  );

  assert.equal(result.isEligible, true);
  assert.equal(result.eligibilityStatus, 'ELIGIBLE');
});

test('unpaid condonation blocks eligibility even when fee status is no due', () => {
  const result = evaluateExamEligibilityOverride(
    {
      eligibility_status: 'eligible',
      condonationEnabled: 1,
      condonationAmount: 500,
      condonationPaid: 0,
    },
    { fee_status: 'no due' },
  );

  assert.equal(result.isEligible, false);
  assert.match(result.blockedReason, /condonation fee/i);
});
