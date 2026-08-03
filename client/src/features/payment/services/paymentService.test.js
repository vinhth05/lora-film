import { beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '@/services/apiClient';
import {
  createCounterQrPayment,
  paymentErrorCode,
  paymentErrorMessage,
} from './paymentService';

vi.mock('@/services/apiClient', () => ({
  default: { post: vi.fn() },
}));

beforeEach(() => vi.clearAllMocks());

describe('paymentErrorMessage', () => {
  it('maps known backend error codes to clear Vietnamese guidance', () => {
    expect(paymentErrorMessage({
      response: { data: { errorCode: 'IDEMPOTENCY_KEY_REUSED' } }
    })).toBe('Yêu cầu này đã được dùng cho một thao tác khác. Vui lòng thử lại.');

    expect(paymentErrorMessage({
      errorCode: 'PAYMENT_PROVIDER_SESSION_ACTIVE'
    })).toContain('Phiên thanh toán đang hoạt động');

    const cancelled = {
      response: { data: { errorCode: 'BOOKING_CANCELLED' } }
    };
    expect(paymentErrorCode(cancelled)).toBe('BOOKING_CANCELLED');
    expect(paymentErrorMessage(cancelled)).toContain('ghế đã được trả lại');

    expect(paymentErrorMessage({
      response: { data: { errorCode: 'TICKET_REFUND_NOT_SUPPORTED' } }
    })).toContain('chưa hỗ trợ hoàn riêng từng vé');

    expect(paymentErrorMessage({
      response: { data: { errorCode: 'REFUND_AMOUNT_EXCEEDS_AVAILABLE' } }
    })).toContain('vượt quá số tiền còn có thể hoàn');
  });

  it('never exposes an unknown English backend message to customers', () => {
    expect(paymentErrorMessage({
      message: 'The idempotency key was reused with a different request payload',
      response: { data: { message: 'Internal provider failure' } }
    })).toBe('Không thể xử lý thanh toán lúc này. Vui lòng thử lại sau.');
  });
});

describe('counter QR payments', () => {
  it('creates a VNPay attempt without accepting a client-controlled amount', async () => {
    apiClient.post.mockResolvedValue({
      data: { data: { paymentPublicId: 'payment-qr-1', status: 'PROCESSING' } },
    });

    await expect(createCounterQrPayment('booking-1', 'counter-qr-key')).resolves.toEqual({
      paymentPublicId: 'payment-qr-1',
      status: 'PROCESSING',
    });
    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/payments',
      { bookingPublicId: 'booking-1', paymentMethod: 'VNPAY' },
      { headers: { 'Idempotency-Key': 'counter-qr-key' } },
    );
  });
});
