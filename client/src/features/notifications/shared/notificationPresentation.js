const DEFAULT_ERROR_MESSAGE = 'Không thể hoàn tất thao tác. Vui lòng thử lại sau.';

const ERROR_MESSAGES = {
    UNAUTHORIZED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.',
    FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
    VALIDATION_FAILED: 'Thông tin nhập vào chưa hợp lệ. Vui lòng kiểm tra lại các trường bắt buộc.',
    CONFLICT: 'Dữ liệu vừa được người khác cập nhật. Vui lòng tải lại trang rồi thử lại.',
    IN_APP_NOTIFICATION_NOT_FOUND: 'Không tìm thấy thông báo này hoặc thông báo không thuộc tài khoản của bạn.',
    NOTIFICATION_NOT_FOUND: 'Không tìm thấy yêu cầu gửi thông báo cần xem.',
    DELIVERY_NOT_RETRYABLE: 'Lần gửi này không thể xử lý lại. Chỉ các lần gửi thất bại hoặc đã vào hàng đợi lỗi mới được phép thử lại.',
    NOTIFICATION_ALREADY_COMPLETED: 'Thông báo đã hoàn tất nên không thể thay đổi trạng thái.',
    NOTIFICATION_EXPIRED: 'Thông báo đã hết thời hạn gửi. Hãy tạo một yêu cầu mới.',
    RECIPIENT_REQUIRED: 'Chưa có thông tin người nhận. Vui lòng bổ sung người nhận trước khi gửi.',
    INVALID_EMAIL: 'Địa chỉ email người nhận không đúng định dạng.',
    INVALID_PHONE: 'Số điện thoại người nhận không đúng định dạng.',
    PUSH_SUBSCRIPTION_REQUIRED: 'Người nhận chưa đăng ký nhận thông báo đẩy trên trình duyệt.',
    USER_PUBLIC_ID_REQUIRED: 'Không xác định được tài khoản nhận thông báo trong ứng dụng.',
    USER_RECIPIENT_LOOKUP_FAILED: 'Không lấy được thông tin người nhận. Vui lòng kiểm tra tài khoản và thử lại.',
    TICKET_EVENT_RECIPIENT_MISSING: 'Sự kiện vé chưa có thông tin người nhận. Vui lòng kiểm tra dữ liệu đặt vé nguồn.',
    EVENT_CONTRACT_INVALID: 'Dữ liệu sự kiện nguồn thiếu trường bắt buộc hoặc không đúng định dạng.',
    RECIPIENT_ENCRYPTION_FAILED: 'Không thể bảo vệ thông tin người nhận trước khi lưu. Vui lòng thử lại sau.',
    RECIPIENT_DECRYPTION_FAILED: 'Không thể đọc thông tin người nhận đã lưu. Vui lòng kiểm tra cấu hình khóa bảo mật.',
    RECIPIENT_KEY_NOT_CONFIGURED: 'Hệ thống chưa cấu hình khóa bảo vệ thông tin người nhận. Vui lòng liên hệ quản trị hệ thống.',
    CHANNEL_NOT_CONFIGURED: 'Kênh gửi này chưa được cấu hình. Vui lòng chọn kênh khác hoặc liên hệ quản trị hệ thống.',
    SMTP_AUTHENTICATION_FAILED: 'Máy chủ email chưa xác thực được tài khoản gửi. Vui lòng kiểm tra cấu hình email.',
    SMTP_SEND_FAILED: 'Nhà cung cấp email đang tạm thời gián đoạn. Bạn có thể thử gửi lại sau.',
    SMTP_REJECTED: 'Nhà cung cấp email đã từ chối nội dung gửi. Vui lòng kiểm tra địa chỉ nhận và nội dung mẫu.',
    DELIVERY_PREPARATION_FAILED: 'Không thể chuẩn bị dữ liệu để gửi. Vui lòng kiểm tra mẫu và dữ liệu đầu vào.',
    PAYLOAD_SERIALIZATION_FAILED: 'Dữ liệu thông báo không đúng cấu trúc. Vui lòng kiểm tra dữ liệu đầu vào.',
    TEMPLATE_NOT_FOUND: 'Không tìm thấy mẫu thông báo phù hợp với kênh và ngôn ngữ đã chọn.',
    TEMPLATE_NOT_PUBLISHED: 'Mẫu thông báo này chưa được xuất bản nên chưa thể dùng để gửi.',
    TEMPLATE_VERSION_NOT_FOUND: 'Không tìm thấy phiên bản mẫu đã chọn.',
    TEMPLATE_DRAFT_NOT_FOUND: 'Không tìm thấy bản nháp. Bản nháp có thể đã bị xóa hoặc đường dẫn đã cũ.',
    TEMPLATE_FILE_NOT_FOUND: 'Mẫu thông báo đang thiếu tệp nội dung bắt buộc.',
    TEMPLATE_REGISTRY_EMPTY: 'Kho mẫu thông báo chưa có dữ liệu. Vui lòng khởi tạo kho mẫu trước.',
    TEMPLATE_REGISTRY_UNAVAILABLE: 'Kho mẫu thông báo đang gián đoạn. Vui lòng kiểm tra kết nối Git rồi thử lại.',
    TEMPLATE_REGISTRY_FAILURE: 'Không thể đọc hoặc ghi kho mẫu thông báo. Vui lòng kiểm tra kết nối và quyền truy cập Git.',
    TEMPLATE_CONFLICT: 'Bản nháp đã được người khác cập nhật. Hãy tải lại trang để lấy phiên bản mới nhất trước khi lưu.',
    EXPECTED_COMMIT_REQUIRED: 'Thiếu phiên bản đối chiếu của bản nháp. Vui lòng tải lại trang rồi lưu lại.',
    INVALID_TEMPLATE_KEY: 'Mã mẫu chỉ được dùng chữ in hoa, chữ số và dấu gạch dưới.',
    INVALID_TEMPLATE_LOCALE: 'Mã ngôn ngữ phải đúng định dạng, ví dụ vi-VN hoặc en-US.',
    INVALID_TEMPLATE_DRAFT: 'Dữ liệu bản nháp chưa hợp lệ. Vui lòng kiểm tra nội dung và cấu hình mẫu.',
    INVALID_TEMPLATE_VERSION: 'Phiên bản mẫu không đúng định dạng.',
    INVALID_GIT_REFERENCE: 'Phiên bản Git được yêu cầu không hợp lệ. Vui lòng tải lại trang.',
    GIT_PATH_REJECTED: 'Đường dẫn lưu mẫu không hợp lệ. Vui lòng kiểm tra mã mẫu và ngôn ngữ.',
    TEMPLATE_TOO_LARGE: 'Nội dung mẫu vượt quá dung lượng cho phép. Vui lòng rút gọn nội dung.',
    TEMPLATE_VALIDATION_FAILED: 'Mẫu còn lỗi kiểm tra. Vui lòng xem phần “Kết quả kiểm tra” và sửa trước khi xuất bản.',
    ROLLBACK_TEMPLATE_INVALID: 'Phiên bản được chọn không còn đáp ứng quy tắc hiện tại nên chưa thể khôi phục.',
    TEMPLATE_RENDER_FAILED: 'Không thể dựng nội dung xem trước. Vui lòng kiểm tra biến mẫu và dữ liệu mẫu.',
    SUBJECT_TOO_LONG: 'Tiêu đề sau khi dựng vượt quá độ dài cho phép. Vui lòng rút gọn tiêu đề.',
    RENDERED_CONTENT_TOO_LARGE: 'Nội dung sau khi dựng vượt quá dung lượng cho phép. Vui lòng rút gọn mẫu.',
    SMS_TOO_LONG: 'Nội dung SMS vượt quá số ký tự cho phép. Vui lòng rút gọn nội dung.',
};

const HTTP_STATUS_MESSAGES = {
    400: 'Dữ liệu gửi lên chưa hợp lệ. Vui lòng kiểm tra lại thông tin đã nhập.',
    401: ERROR_MESSAGES.UNAUTHORIZED,
    403: ERROR_MESSAGES.FORBIDDEN,
    404: 'Không tìm thấy dữ liệu được yêu cầu. Dữ liệu có thể đã bị xóa hoặc thay đổi.',
    409: ERROR_MESSAGES.CONFLICT,
    422: 'Dữ liệu chưa đáp ứng điều kiện xử lý. Vui lòng kiểm tra lại nội dung.',
    429: 'Bạn thao tác quá nhanh. Vui lòng chờ một chút rồi thử lại.',
    500: 'Hệ thống thông báo đang gặp sự cố. Vui lòng thử lại sau.',
    502: 'Dịch vụ thông báo chưa phản hồi. Vui lòng thử lại sau.',
    503: 'Dịch vụ thông báo đang tạm ngưng. Vui lòng thử lại sau.',
    504: 'Dịch vụ thông báo phản hồi quá chậm. Vui lòng thử lại sau.',
};

const STATUS_LABELS = {
    ACCEPTED: 'Đã tiếp nhận',
    AVAILABLE: 'Sẵn sàng',
    UNAVAILABLE: 'Gián đoạn',
    PENDING: 'Đang chờ',
    PROCESSING: 'Đang xử lý',
    RETRY_SCHEDULED: 'Chờ gửi lại',
    SENT: 'Đã gửi',
    DELIVERED: 'Đã nhận',
    COMPLETED: 'Hoàn tất',
    PARTIALLY_FAILED: 'Thất bại một phần',
    FAILED: 'Thất bại',
    DEAD_LETTERED: 'Chờ xử lý thủ công',
    CANCELLED: 'Đã hủy',
    SUPPRESSED: 'Đã chặn gửi',
    DRAFT: 'Bản nháp',
    PUBLISHED: 'Đã xuất bản',
    ARCHIVED: 'Đã lưu trữ',
    VALID: 'Hợp lệ',
    INVALID: 'Chưa hợp lệ',
    UNKNOWN: 'Chưa xác định',
};

const CHANNEL_LABELS = {
    EMAIL: 'Email',
    IN_APP: 'Trong ứng dụng',
    WEB_PUSH: 'Thông báo trình duyệt',
    SMS: 'SMS',
};

const CATEGORY_LABELS = {
    TRANSACTIONAL: 'Giao dịch',
    SECURITY: 'Bảo mật',
    MARKETING: 'Tiếp thị',
    OPERATIONAL: 'Vận hành',
};

const FAILURE_MESSAGES = {
    ...ERROR_MESSAGES,
    RETRY_EXHAUSTED: 'Đã hết số lần gửi lại tự động. Cần kiểm tra nguyên nhân trước khi xử lý lại.',
};

const FAILURE_CATEGORY_MESSAGES = {
    TRANSIENT: 'Nhà cung cấp đang gián đoạn tạm thời. Có thể thử gửi lại sau.',
    PERMANENT: 'Lỗi không thể tự khôi phục. Cần kiểm tra dữ liệu trước khi gửi lại.',
    RATE_LIMITED: 'Nhà cung cấp đang giới hạn tần suất. Vui lòng chờ rồi gửi lại.',
    INVALID_RECIPIENT: 'Thông tin người nhận không hợp lệ hoặc còn thiếu.',
    PROVIDER_REJECTED: 'Nhà cung cấp đã từ chối yêu cầu gửi.',
    TEMPLATE_ERROR: 'Mẫu thông báo chưa hợp lệ hoặc chưa sẵn sàng.',
    PAYLOAD_ERROR: 'Dữ liệu đầu vào không phù hợp với mẫu thông báo.',
    AUTHENTICATION_ERROR: 'Không xác thực được với nhà cung cấp dịch vụ gửi.',
};

const getPayload = error => error?.response?.data || error?.data || error || {};

export const getNotificationErrorCode = error => {
    const payload = getPayload(error);
    return payload?.errorCode || payload?.code || error?.errorCode || error?.code || null;
};

export const getNotificationErrorMessage = (error, fallback = DEFAULT_ERROR_MESSAGE) => {
    if (error instanceof SyntaxError) {
        return 'Dữ liệu JSON chưa đúng cú pháp. Vui lòng kiểm tra dấu ngoặc, dấu phẩy và dấu ngoặc kép.';
    }

    const code = getNotificationErrorCode(error);
    if (code === 'ERR_NETWORK' || code === 'NETWORK_ERROR') {
        return 'Không thể kết nối đến hệ thống thông báo. Vui lòng kiểm tra mạng và thử lại.';
    }
    if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') {
        return 'Kết nối đến hệ thống thông báo mất quá nhiều thời gian. Vui lòng thử lại.';
    }
    if (ERROR_MESSAGES[code]) return ERROR_MESSAGES[code];

    const status = Number(error?.response?.status || error?.status || getPayload(error)?.status);
    if (HTTP_STATUS_MESSAGES[status]) return HTTP_STATUS_MESSAGES[status];
    if (status >= 500) return HTTP_STATUS_MESSAGES[500];
    return fallback;
};

export const getNotificationStatusLabel = value => {
    const normalized = String(value || 'UNKNOWN').toUpperCase();
    return STATUS_LABELS[normalized] || normalized.replaceAll('_', ' ');
};

export const getNotificationChannelLabel = value => (
    CHANNEL_LABELS[String(value || '').toUpperCase()] || String(value || '—')
);

export const getNotificationCategoryLabel = value => (
    CATEGORY_LABELS[String(value || '').toUpperCase()] || String(value || '—')
);

export const getDeliveryFailureMessage = (code, category) => (
    FAILURE_MESSAGES[String(code || '').toUpperCase()]
    || FAILURE_CATEGORY_MESSAGES[String(category || '').toUpperCase()]
    || 'Không xác định được nguyên nhân gửi thất bại. Vui lòng kiểm tra cấu hình kênh gửi và dữ liệu người nhận.'
);

export const translateValidationMessage = message => {
    const value = String(message || '');
    let match;
    if (value === 'templateKey must contain only uppercase letters, digits, and underscores') {
        return ERROR_MESSAGES.INVALID_TEMPLATE_KEY;
    }
    if (value === 'locale must use language-REGION or ISO-639 format') {
        return ERROR_MESSAGES.INVALID_TEMPLATE_LOCALE;
    }
    if ((match = value.match(/^subject exceeds (\d+) characters$/))) {
        return `Tiêu đề vượt quá ${match[1]} ký tự cho phép.`;
    }
    if (value === 'unescaped triple-brace expressions are not allowed') {
        return 'Không được dùng biểu thức ba dấu ngoặc nhọn vì nội dung này không được mã hóa an toàn.';
    }
    if (value === 'email templates require both HTML and plain-text content') {
        return 'Mẫu email phải có cả nội dung HTML và nội dung văn bản thuần.';
    }
    if (value === 'SMS source may exceed the character limit after rendering') {
        return 'Nội dung SMS có thể vượt quá giới hạn ký tự sau khi điền dữ liệu.';
    }
    if ((match = value.match(/^missing required variable: (.+)$/))) {
        return `Dữ liệu mẫu đang thiếu biến bắt buộc “${match[1]}”.`;
    }
    if ((match = value.match(/^unknown variable: (.+)$/))) {
        return `Dữ liệu mẫu có biến “${match[1]}” chưa được khai báo trong lược đồ.`;
    }
    if ((match = value.match(/^comments are not allowed: (.+)$/))) {
        return `Không được dùng chú thích trong biểu thức mẫu: ${match[1]}.`;
    }
    if ((match = value.match(/^unsupported block helper: (.+)$/))) {
        return `Khối lệnh mẫu không được hỗ trợ: ${match[1]}.`;
    }
    if ((match = value.match(/^unsupported helper or variable: (.+)$/))) {
        return `Biến hoặc hàm mẫu “${match[1]}” chưa được khai báo hoặc không được hỗ trợ.`;
    }
    return 'Nội dung mẫu chưa đáp ứng quy tắc kiểm tra. Vui lòng rà soát cú pháp và dữ liệu mẫu.';
};
