import { getCustomerErrorCode } from '@/utils/customerErrorMessages';

export const validateProfilePhone = value => {
  const phone = String(value || '').trim();
  if (!phone) return 'Vui lòng nhập số điện thoại.';
  if (!/^\d+$/.test(phone)) return 'Số điện thoại chỉ được chứa chữ số.';
  if (phone.length < 10 || phone.length > 15) {
    return 'Số điện thoại phải gồm từ 10 đến 15 chữ số.';
  }
  return null;
};

const validationErrorsOf = error => [
  error?.technicalData?.errors,
  error?.technicalData?.fieldErrors,
  error?.response?.data?.errors,
  error?.response?.data?.fieldErrors,
  error?.response?.data?.data?.fieldErrors
].filter(Array.isArray).flat();

export const getProfilePhoneError = error => {
  const code = getCustomerErrorCode(error);
  if (code === 'USER_PHONE_ALREADY_EXISTS' || code === 'USER_PHONE_DUPLICATE') {
    return 'Số điện thoại này đã được tài khoản khác sử dụng. Vui lòng nhập số điện thoại khác.';
  }

  const hasPhoneValidationError = validationErrorsOf(error).some(item => (
    item?.field === 'phoneNumber' || item?.fieldName === 'phoneNumber'
  ));
  if (hasPhoneValidationError) {
    return 'Số điện thoại không hợp lệ. Vui lòng nhập từ 10 đến 15 chữ số.';
  }

  return null;
};
