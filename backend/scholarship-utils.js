function validateScholarshipPayload(payload = {}) {
  const errors = [];
  const title = String(payload.title || '').trim();
  const requirements = String(payload.requirements || '').trim();
  const country = String(payload.country || '').trim();
  const applicationLink = String(payload.application_link || '').trim();

  if (!title) {
    errors.push('Title is required');
  }

  if (!requirements) {
    errors.push('Requirements are required');
  }

  if (!country) {
    errors.push('Country is required');
  }

  if (!applicationLink || !/^https?:\/\//i.test(applicationLink)) {
    errors.push('Application link must be a valid URL');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

module.exports = {
  validateScholarshipPayload,
};
