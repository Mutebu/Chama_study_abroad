const test = require('node:test');
const assert = require('node:assert/strict');
const { validateScholarshipPayload } = require('./scholarship-utils');

test('validates required scholarship fields', () => {
  const result = validateScholarshipPayload({
    title: '  ',
    requirements: '',
    country: '',
    application_link: 'not-a-url',
  });

  assert.equal(result.valid, false);
  assert.ok(result.errors.includes('Title is required'));
  assert.ok(result.errors.includes('Requirements are required'));
  assert.ok(result.errors.includes('Country is required'));
  assert.ok(result.errors.includes('Application link must be a valid URL'));
});

test('accepts a complete scholarship payload', () => {
  const result = validateScholarshipPayload({
    title: 'Master Scholarship',
    requirements: 'Bachelor degree and IELTS 6.5',
    country: 'Turkey',
    application_link: 'https://example.com/apply',
  });

  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});
