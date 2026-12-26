const test = require('node:test');
const assert = require('node:assert/strict');
const { getCollectedByLabel, getPpgConfig } = require('../controllers/paymentController');

test('exam payments are attributed to the student app', () => {
  assert.equal(getCollectedByLabel('EXAM'), 'paid through student app');
  assert.equal(getCollectedByLabel(' exam '), 'paid through student app');
});

test('other online payments retain their existing collector label', () => {
  assert.equal(getCollectedByLabel('TUITION'), 'Paid through UPI');
});

test('getPpgConfig selects dedicated Exam PPG credentials when paymentPurpose is EXAM', () => {
  const prevEnv = {
    PPG_BASE_URL: process.env.PPG_BASE_URL,
    PPG_APP_KEY: process.env.PPG_APP_KEY,
    PPG_APP_SECRET: process.env.PPG_APP_SECRET,
    PPG_EXAM_APP_KEY: process.env.PPG_EXAM_APP_KEY,
    PPG_EXAM_APP_SECRET: process.env.PPG_EXAM_APP_SECRET,
  };

  try {
    process.env.PPG_BASE_URL = 'https://ppg.example.com/api/v1/';
    process.env.PPG_APP_KEY = 'sdms_key';
    process.env.PPG_APP_SECRET = 'sdms_secret';
    process.env.PPG_EXAM_APP_KEY = 'exam_key';
    process.env.PPG_EXAM_APP_SECRET = 'exam_secret';

    const examCfg = getPpgConfig('EXAM');
    assert.equal(examCfg.baseUrl, 'https://ppg.example.com/api/v1');
    assert.equal(examCfg.appKey, 'exam_key');
    assert.equal(examCfg.appSecret, 'exam_secret');
    assert.equal(examCfg.isExamApp, true);

    const defaultCfg = getPpgConfig('TUITION');
    assert.equal(defaultCfg.appKey, 'sdms_key');
    assert.equal(defaultCfg.appSecret, 'sdms_secret');
    assert.equal(defaultCfg.isExamApp, false);

    delete process.env.PPG_EXAM_APP_KEY;
    delete process.env.PPG_EXAM_APP_SECRET;
    const fallbackCfg = getPpgConfig('EXAM');
    assert.equal(fallbackCfg.appKey, 'sdms_key');
    assert.equal(fallbackCfg.isExamApp, false);
  } finally {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
