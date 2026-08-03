import apiClient from '@/services/apiClient';

const unwrap = response => response?.data?.data ?? response?.data;

export const normalizeTicketReference = value => {
  const raw = String(value || '').trim();
  if (!raw) return '';

  if (raw.startsWith('{')) {
    try {
      const payload = JSON.parse(raw);
      const nested = payload.ticketCode
        || payload.qrCode
        || payload.barcode
        || payload.ticketPublicId
        || payload.publicId;
      if (nested) return String(nested).trim();
    } catch {
      // A non-JSON scanner payload is handled as plain text below.
    }
  }

  try {
    const url = new URL(raw);
    const queryReference = url.searchParams.get('ticketCode')
      || url.searchParams.get('code')
      || url.searchParams.get('ticket')
      || url.searchParams.get('reference');
    if (queryReference) return queryReference.trim();
    const lastPathPart = url.pathname.split('/').filter(Boolean).at(-1);
    if (lastPathPart) return decodeURIComponent(lastPathPart).trim();
  } catch {
    // Plain ticket codes, UUIDs and barcodes are already valid references.
  }

  return raw;
};

export const verifyEmployeeTicket = async reference => unwrap(await apiClient.post(
  '/api/employee/tickets/verify',
  { reference: normalizeTicketReference(reference) },
));

export const checkInEmployeeTicket = async reference => unwrap(await apiClient.post(
  '/api/employee/tickets/check-in',
  { reference: normalizeTicketReference(reference) },
));

export const employeeTicketErrorMessage = error => {
  const code = error?.response?.data?.errorCode || error?.errorCode || error?.code;
  const messages = {
    TICKET_NOT_FOUND: 'Không tìm thấy vé. Hãy kiểm tra lại mã hoặc yêu cầu khách mở đúng vé.',
    TICKET_ALREADY_USED: 'Vé này đã được sử dụng trước đó.',
    TICKET_CANCELLED: 'Vé đã bị hủy và không còn hiệu lực.',
    TICKET_REFUNDED: 'Vé đã được hoàn tiền và không còn hiệu lực.',
    TICKET_TOO_EARLY: 'Chưa đến thời gian nhận khách của suất chiếu này.',
    TICKET_SHOWTIME_ENDED: 'Suất chiếu của vé này đã kết thúc.',
    TICKET_SHOWTIME_MISSING: 'Vé chưa có đủ dữ liệu suất chiếu để soát.',
    TICKET_REFERENCE_REQUIRED: 'Vui lòng nhập hoặc quét mã vé.',
  };
  return messages[code]
    || error?.response?.data?.message
    || 'Không thể kết nối hệ thống soát vé. Vui lòng thử lại.';
};
