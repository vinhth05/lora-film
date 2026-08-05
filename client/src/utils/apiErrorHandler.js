import {
  getCustomerErrorMessage,
  isUserSafeVietnameseMessage
} from './customerErrorMessages';

const DEFAULT_ERROR_MESSAGE = 'Đã xảy ra lỗi. Vui lòng thử lại.';

export const normalizeApiError = (err, fallback = DEFAULT_ERROR_MESSAGE) => {
  const responseData = err?.response?.data || err?.data || err;
  const status = err?.response?.status || responseData?.status || 500;
  
  const normalized = {
    status,
    code: responseData?.errorCode || responseData?.code || 'UNKNOWN_ERROR',
    message: getCustomerErrorMessage(err, fallback),
    fieldErrors: {},
    raw: err
  };

  // Handle Spring Boot validation fieldErrors if present
  const rawFieldErrors = responseData?.data?.fieldErrors || responseData?.fieldErrors || [];
  if (Array.isArray(rawFieldErrors)) {
    rawFieldErrors.forEach(e => {
      if (e.field && e.message) {
        normalized.fieldErrors[e.field] = isUserSafeVietnameseMessage(e.message)
          ? e.message
          : 'Giá trị này chưa hợp lệ.';
      }
    });
  }

  // Handle INVALID_ENUM_VALUE specifically if returned by backend
  if (normalized.code === 'INVALID_ENUM_VALUE') {
    normalized.message = 'Giá trị đã chọn không hợp lệ. Vui lòng chọn lại.';
  }

  // Handle Axios Network Error
  if (err?.code === 'ERR_NETWORK') {
    normalized.message = 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra mạng.';
  }

  return normalized;
};

export const getErrorMessage = (err, fallback = DEFAULT_ERROR_MESSAGE) => {
  const normalized = normalizeApiError(err, fallback);
  return normalized.message || fallback;
};

export const getFieldErrors = (err) => {
  const normalized = normalizeApiError(err);
  return normalized.fieldErrors;
};

export const isConflictError = (err) => {
  const normalized = normalizeApiError(err);
  return normalized.status === 409 || normalized.code === 'CONFLICT';
};

// Keep old parseApiError for backward compatibility during transition
export const parseApiError = (err) => {
  return getErrorMessage(err);
};
