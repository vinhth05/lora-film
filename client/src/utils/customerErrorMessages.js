const DEFAULT_MESSAGE = 'Đã có lỗi xảy ra. Vui lòng thử lại.';

const COMMON_ERROR_MESSAGES = {
  ERR_NETWORK: 'Không thể kết nối đến hệ thống. Vui lòng kiểm tra mạng và thử lại.',
  ECONNABORTED: 'Kết nối mất quá nhiều thời gian. Vui lòng thử lại.',
  NETWORK_ERROR: 'Không thể kết nối đến hệ thống. Vui lòng kiểm tra mạng và thử lại.',
  BAD_REQUEST: 'Thông tin gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.',
  VALIDATION_ERROR: 'Một số thông tin chưa hợp lệ. Vui lòng kiểm tra lại.',
  INVALID_ARGUMENT: 'Thông tin đã nhập chưa hợp lệ. Vui lòng kiểm tra lại.',
  INVALID_ENUM_VALUE: 'Giá trị đã chọn không hợp lệ. Vui lòng chọn lại.',
  UNAUTHORIZED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  NOT_FOUND: 'Không tìm thấy thông tin được yêu cầu.',
  CONFLICT: 'Dữ liệu vừa thay đổi hoặc đang được xử lý. Vui lòng tải lại và thử lại.',
  TOO_MANY_REQUESTS: 'Bạn thao tác quá nhanh. Vui lòng chờ một chút rồi thử lại.',
  SERVICE_UNAVAILABLE: 'Hệ thống đang tạm thời gián đoạn. Vui lòng thử lại sau.',
  GATEWAY_TIMEOUT: 'Hệ thống phản hồi quá chậm. Vui lòng thử lại sau.',
  INTERNAL_SERVER_ERROR: 'Hệ thống đang bận. Vui lòng thử lại sau.'
};

const VIETNAMESE_CHARACTER_PATTERN =
  /[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i;

const TECHNICAL_MESSAGE_PATTERN =
  /(?:axios|exception|stack\s*trace|java\.|org\.spring|hibernate|jdbc|sql|database|constraint|foreign\s+key|duplicate\s+entry|internal\s+server|service\s+unavailable|gateway|upstream|econn|network\s+error|timeout|undefined|null\s+pointer|cannot\s+read|failed\s+to\s+fetch|\bat\s+[\w$.]+\(|https?:\/\/|\/api\/|\{\s*"|\[object\s+object\])/i;

const getPayload = error => error?.response?.data || error?.data || error || {};

export const getCustomerErrorCode = error => {
  const payload = getPayload(error);
  return payload?.errorCode || payload?.code || error?.code || null;
};

const getHttpStatusMessage = error => {
  const status = error?.response?.status || error?.status;
  if (status === 400 || status === 422) return COMMON_ERROR_MESSAGES.BAD_REQUEST;
  if (status === 401) return COMMON_ERROR_MESSAGES.UNAUTHORIZED;
  if (status === 403) return COMMON_ERROR_MESSAGES.FORBIDDEN;
  if (status === 404) return COMMON_ERROR_MESSAGES.NOT_FOUND;
  if (status === 409) return COMMON_ERROR_MESSAGES.CONFLICT;
  if (status === 429) return COMMON_ERROR_MESSAGES.TOO_MANY_REQUESTS;
  if (status === 503) return COMMON_ERROR_MESSAGES.SERVICE_UNAVAILABLE;
  if (status === 504) return COMMON_ERROR_MESSAGES.GATEWAY_TIMEOUT;
  if (status >= 500) return COMMON_ERROR_MESSAGES.INTERNAL_SERVER_ERROR;
  return null;
};

export const isUserSafeVietnameseMessage = value =>
  typeof value === 'string'
  && value.trim().length > 0
  && value.length <= 300
  && VIETNAMESE_CHARACTER_PATTERN.test(value)
  && !TECHNICAL_MESSAGE_PATTERN.test(value);

const getLocalizedRawMessage = error => {
  const payload = getPayload(error);
  const candidates = [payload?.message, payload?.detail, error?.message];
  return candidates.find(isUserSafeVietnameseMessage);
};

/**
 * Resolve a customer-safe Vietnamese message without exposing raw backend,
 * Axios, database, or service messages written in English.
 */
export const getCustomerErrorMessage = (
  error,
  fallback = DEFAULT_MESSAGE,
  domainMessages = {}
) => {
  const code = getCustomerErrorCode(error);
  return domainMessages[code]
    || COMMON_ERROR_MESSAGES[code]
    || getHttpStatusMessage(error)
    || getLocalizedRawMessage(error)
    || fallback;
};
