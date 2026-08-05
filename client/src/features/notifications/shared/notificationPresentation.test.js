import { describe, expect, it } from 'vitest';
import {
    getDeliveryFailureMessage,
    getNotificationErrorMessage,
    getNotificationStatusLabel,
    translateValidationMessage,
} from './notificationPresentation';

describe('notification presentation', () => {
    it('translates known backend error codes without exposing technical messages', () => {
        const error = {
            response: {
                status: 503,
                data: {
                    errorCode: 'TEMPLATE_REGISTRY_UNAVAILABLE',
                    message: 'Cannot lock ref refs/heads/main',
                },
            },
        };

        expect(getNotificationErrorMessage(error)).toBe(
            'Kho mẫu thông báo đang gián đoạn. Vui lòng kiểm tra kết nối Git rồi thử lại.',
        );
    });

    it('uses clear Vietnamese messages for unknown network and server failures', () => {
        expect(getNotificationErrorMessage({ code: 'ERR_NETWORK' })).toContain('kiểm tra mạng');
        expect(getNotificationErrorMessage({ response: { status: 500 } })).toContain('đang gặp sự cố');
        expect(getNotificationErrorMessage(new SyntaxError('Unexpected token } in JSON')))
            .toContain('JSON chưa đúng cú pháp');
        expect(getNotificationErrorMessage(new Error('notification API unavailable'), 'Không tải được dữ liệu.'))
            .toBe('Không tải được dữ liệu.');
    });

    it('translates statuses, delivery failures, and validation details', () => {
        expect(getNotificationStatusLabel('RETRY_SCHEDULED')).toBe('Chờ gửi lại');
        expect(getDeliveryFailureMessage('INVALID_EMAIL')).toBe('Địa chỉ email người nhận không đúng định dạng.');
        expect(translateValidationMessage('missing required variable: bookingCode'))
            .toBe('Dữ liệu mẫu đang thiếu biến bắt buộc “bookingCode”.');
    });
});
