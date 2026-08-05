const CUSTOMER_ROLES = new Set(['CUSTOMER']);
const GENDERS = new Set(['MALE', 'FEMALE', 'OTHER']);

export const PROFILE_COMPLETION_PATH = '/profile?complete=1';

export const normalizeRole = role => String(role || '').replace(/^ROLE_/, '');

export const isCustomerRole = role => CUSTOMER_ROLES.has(normalizeRole(role));

export const isValidFullName = value => {
  const fullName = String(value || '').trim();
  return fullName.length >= 2
    && fullName.length <= 150
    && /^[\p{L}\p{M}]+(?:[ '\-.][\p{L}\p{M}]+)+$/u.test(fullName);
};

export const isValidPhoneNumber = value => /^\d{10,15}$/.test(String(value || '').trim());

export const isAtLeastThirteen = value => {
  if (!value) return false;
  const birthday = new Date(`${String(value).substring(0, 10)}T00:00:00`);
  if (Number.isNaN(birthday.getTime())) return false;

  const today = new Date();
  const latestAllowedBirthday = new Date(
    today.getFullYear() - 13,
    today.getMonth(),
    today.getDate()
  );
  return birthday <= latestAllowedBirthday;
};

export const getMissingProfileFields = profile => {
  if (!profile) return ['fullName', 'phoneNumber', 'birthday', 'gender'];

  return [
    !isValidFullName(profile.fullName) && 'fullName',
    !isValidPhoneNumber(profile.phoneNumber) && 'phoneNumber',
    !isAtLeastThirteen(profile.birthday) && 'birthday',
    !GENDERS.has(String(profile.gender || '').toUpperCase()) && 'gender'
  ].filter(Boolean);
};

export const isProfileComplete = profile => getMissingProfileFields(profile).length === 0;

export const requiresProfileCompletion = (role, profile) => (
  isCustomerRole(role) && !isProfileComplete(profile)
);
