import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EmployeeQrPaymentPage from './EmployeeQrPaymentPage';
import {
  createCounterQrPayment,
  getPaymentStatus,
} from '../../services/paymentService';
import QRCode from 'qrcode';

vi.mock('qrcode', () => ({
  default: {
    toDataURL: vi.fn(() => Promise.resolve('data:image/png;base64,counter-qr')),
  },
}));

vi.mock('../../services/paymentService', () => ({
  createCounterQrPayment: vi.fn(),
  getPaymentStatus: vi.fn(),
  paymentErrorMessage: () => 'Không thể xử lý thanh toán QR.',
}));

vi.mock('@/features/booking/customer/services/paymentHandoffService', () => ({
  getOrCreatePaymentAttemptKey: vi.fn(() => 'counter-qr-key'),
  resetPaymentAttemptKey: vi.fn(),
}));

vi.mock('@/features/booking/customer/services/bookingService', () => ({
  BOOKING_CHANGED_EVENT: 'lorafilm:booking-changed',
}));

const bookingPublicId = '11111111-1111-4111-8111-111111111111';
const payment = {
  paymentPublicId: '22222222-2222-4222-8222-222222222222',
  bookingPublicId,
  paymentTransactionCode: 'PAY-QR-001',
  paymentUrl: 'https://sandbox.vnpayment.vn/pay/qr-session',
  amount: 170000,
  currency: 'VND',
  status: 'PROCESSING',
  expiresAt: '2099-08-03T13:00:00Z',
};

const renderPage = () => render(
  <MemoryRouter initialEntries={[`/employee/payments/qr?reference=${bookingPublicId}`]}>
    <Routes>
      <Route path="/employee/payments/qr" element={<EmployeeQrPaymentPage />} />
      <Route path="/employee/ticket-sales" element={<p>Trang bán vé tại quầy</p>} />
    </Routes>
  </MemoryRouter>,
);

describe('EmployeeQrPaymentPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createCounterQrPayment.mockResolvedValue(payment);
    getPaymentStatus.mockResolvedValue({
      paymentPublicId: payment.paymentPublicId,
      bookingPublicId,
      status: 'PROCESSING',
      reconciliationStatus: 'NONE',
      bookingDeliveryStatus: 'PENDING',
    });
  });

  it('creates an idempotent VNPay session and renders its QR locally', async () => {
    renderPage();

    expect(await screen.findByAltText('Mã QR thanh toán VNPay')).toHaveAttribute(
      'src',
      'data:image/png;base64,counter-qr',
    );
    expect(createCounterQrPayment).toHaveBeenCalledWith(bookingPublicId, 'counter-qr-key');
    expect(QRCode.toDataURL).toHaveBeenCalledWith(
      payment.paymentUrl,
      expect.objectContaining({ width: 320 }),
    );
    expect(await screen.findByText(/170\.000/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Quay lại bán vé' }));
    expect(await screen.findByText('Trang bán vé tại quầy')).toBeInTheDocument();
  });

  it('waits for authoritative delivery before showing payment success', async () => {
    getPaymentStatus.mockResolvedValue({
      paymentPublicId: payment.paymentPublicId,
      bookingPublicId,
      status: 'SUCCESS',
      reconciliationStatus: 'NONE',
      bookingDeliveryStatus: 'DELIVERED',
    });

    renderPage();

    expect(await screen.findByText('Đã thanh toán và phát hành vé')).toBeInTheDocument();
    await waitFor(() => expect(getPaymentStatus).toHaveBeenCalledWith(payment.paymentPublicId));
    fireEvent.click(screen.getByRole('button', { name: 'Bán vé tiếp theo' }));
    expect(await screen.findByText('Trang bán vé tại quầy')).toBeInTheDocument();
  });
});
