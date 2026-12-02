const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;
const PASSWORD_POLICY_MESSAGE = 'Use 8 to 128 characters with at least one lowercase letter, one uppercase letter, one number, and one special character.';

function getPasswordPolicyError(value) {
  if (typeof value !== 'string') return PASSWORD_POLICY_MESSAGE;
  const missing = [];
  if (value.length < PASSWORD_MIN_LENGTH || value.length > PASSWORD_MAX_LENGTH) {
    missing.push('8 to 128 characters');
  }
  if (!/\p{Ll}/u.test(value)) missing.push('a lowercase letter');
  if (!/\p{Lu}/u.test(value)) missing.push('an uppercase letter');
  if (!/\p{N}/u.test(value)) missing.push('a number');
  if (!/[^\p{L}\p{N}\s]/u.test(value)) missing.push('a special character');
  return missing.length ? `Password needs ${missing.join(', ')}.` : '';
}

function meetsPasswordPolicy(value) {
  return getPasswordPolicyError(value) === '';
}

module.exports = {
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_POLICY_MESSAGE,
  getPasswordPolicyError,
  meetsPasswordPolicy,
};
