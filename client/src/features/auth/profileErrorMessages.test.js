import { describe, expect, it } from 'vitest';
import { getProfilePhoneError, validateProfilePhone } from './profileErrorMessages';

describe('profile phone error messages', () => {
  it('explains each local phone validation problem', () => {
    expect(validateProfilePhone('')).toBe('Vui lòng nhập số điện thoại.');
    expect(validateProfilePhone('09A1234567')).toBe('Số điện thoại chỉ được chứa chữ số.');
    expect(validateProfilePhone('09123')).toBe('Số điện thoại phải gồm từ 10 đến 15 chữ số.');
    expect(validateProfilePhone('0912345678')).toBeNull();
  });

  it('explains a duplicate phone returned by user-service', () => {
    expect(getProfilePhoneError({
      response: { data: { errorCode: 'USER_PHONE_ALREADY_EXISTS' } }
    })).toBe(
      'Số điện thoại này đã được tài khoản khác sử dụng. Vui lòng nhập số điện thoại khác.'
    );
  });

  it('recognizes backend field validation for phoneNumber', () => {
    expect(getProfilePhoneError({
      technicalData: {
        errorCode: 'VALIDATION_ERROR',
        errors: [{ field: 'phoneNumber', code: 'Pattern' }]
      }
    })).toBe('Số điện thoại không hợp lệ. Vui lòng nhập từ 10 đến 15 chữ số.');
  });

  it('does not label an unrelated error as a phone error', () => {
    expect(getProfilePhoneError({
      response: { data: { errorCode: 'INTERNAL_SERVER_ERROR' } }
    })).toBeNull();
  });
});
