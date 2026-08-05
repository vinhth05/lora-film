import { describe, expect, it } from 'vitest';
import {
  getErrorMessage,
  getFieldErrors,
  normalizeApiError
} from './apiErrorHandler';

describe('api error handler', () => {
  it('does not expose an English backend message', () => {
    expect(getErrorMessage(
      { response: { status: 500, data: { message: 'Database connection failed' } } },
      'Không thể tải dữ liệu.'
    )).toBe('Hệ thống đang bận. Vui lòng thử lại sau.');
  });

  it('does not expose enum names or technical validation messages', () => {
    const error = {
      response: {
        status: 400,
        data: {
          errorCode: 'INVALID_ENUM_VALUE',
          data: { allowedValues: ['ACTIVE', 'INACTIVE'] },
          fieldErrors: [{ field: 'status', message: 'must be a valid enum constant' }]
        }
      }
    };

    expect(normalizeApiError(error).message)
      .toBe('Giá trị đã chọn không hợp lệ. Vui lòng chọn lại.');
    expect(getFieldErrors(error).status).toBe('Giá trị này chưa hợp lệ.');
  });
});
