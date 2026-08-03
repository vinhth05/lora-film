import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EmployeeCheckInPage from './EmployeeCheckInPage';
import {
  checkInEmployeeTicket,
  verifyEmployeeTicket,
} from '../services/employeeTicketService';

vi.mock('../services/employeeTicketService', async importOriginal => {
  const actual = await importOriginal();
  return {
    ...actual,
    verifyEmployeeTicket: vi.fn(),
    checkInEmployeeTicket: vi.fn(),
    employeeTicketErrorMessage: () => 'Không thể soát vé.',
  };
});

const validTicket = {
  eligible: true,
  validationCode: 'TICKET_VALID',
  message: 'Vé hợp lệ và sẵn sàng để soát.',
  checkedAt: '2026-08-03T10:00:00Z',
  ticket: {
    publicId: 'ticket-1',
    ticketCode: 'TK-LORAFILM-001-A1',
    movieTitle: 'Mưa Đỏ',
    cinemaName: 'Lora Film Quận 1',
    auditoriumName: 'Phòng 3',
    seatLabel: 'A1',
    seatType: 'VIP',
    showtimeStart: '2026-08-03T10:30:00Z',
  },
};

describe('EmployeeCheckInPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    verifyEmployeeTicket.mockResolvedValue(validTicket);
    checkInEmployeeTicket.mockResolvedValue({
      ...validTicket,
      validationCode: 'CHECKED_IN',
      message: 'Soát vé thành công. Khách có thể vào phòng chiếu.',
    });
  });

  it('verifies a manual code and consumes the ticket only after confirmation', async () => {
    render(<EmployeeCheckInPage />);

    fireEvent.change(screen.getByLabelText('Mã vé / QR / Barcode'), {
      target: { value: 'TK-LORAFILM-001-A1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra vé' }));

    expect(await screen.findByText('Vé hợp lệ')).toBeInTheDocument();
    expect(screen.getByText('Mưa Đỏ')).toBeInTheDocument();
    expect(screen.getByText('A1')).toBeInTheDocument();
    expect(verifyEmployeeTicket).toHaveBeenCalledWith('TK-LORAFILM-001-A1');
    expect(checkInEmployeeTicket).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận cho vào' }));

    await waitFor(() => expect(checkInEmployeeTicket)
      .toHaveBeenCalledWith('TK-LORAFILM-001-A1'));
    expect(await screen.findByText('Đã soát vé thành công')).toBeInTheDocument();
    expect(screen.getByText('Tổng lượt phiên này:')).toHaveTextContent('1');
  });
});
