import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EmployeeTicketSalesPage from './EmployeeTicketSalesPage';
import {
  getCinemas,
  getMovies,
  getSeatLayout,
  getShowtimes,
} from '@/features/catalog/customer/services/movieService';
import { getSeatAvailability } from '@/features/booking/customer/services/seatReservationService';
import {
  createBooking,
  finalizeCheckout,
  getActiveBookingForShowtime,
} from '@/features/booking/customer/services/bookingService';

const { socketHandlers, mockSocket } = vi.hoisted(() => {
  const handlers = {};
  const socket = {
    connect: vi.fn(),
    disconnect: vi.fn(),
    emit: vi.fn(),
    off: vi.fn(),
    on: vi.fn((event, handler) => {
      handlers[event] = handler;
    }),
  };
  return { socketHandlers: handlers, mockSocket: socket };
});

vi.mock('@/features/catalog/customer/services/movieService', () => ({
  getCinemas: vi.fn(),
  getMovies: vi.fn(),
  getSeatLayout: vi.fn(),
  getShowtimes: vi.fn(),
}));

vi.mock('@/features/booking/customer/services/seatReservationService', () => ({
  getSeatAvailability: vi.fn(),
}));

vi.mock('@/features/booking/customer/services/seatAvailabilitySocket', async () => {
  const actual = await vi.importActual(
    '@/features/booking/customer/services/seatAvailabilitySocket',
  );
  return {
    ...actual,
    createSeatAvailabilitySocket: vi.fn(() => mockSocket),
  };
});

vi.mock('@/features/booking/customer/services/bookingService', () => ({
  createBooking: vi.fn(),
  finalizeCheckout: vi.fn(),
  getActiveBookingForShowtime: vi.fn(),
}));

vi.mock('@/features/booking/customer/utils/bookingCreationIdempotency', () => ({
  clearBookingCreationAttempt: vi.fn(),
  getOrCreateBookingCreationKey: vi.fn(() => 'counter-booking-key'),
}));

const showtime = {
  showtimePublicId: 'showtime-counter-1',
  startTime: '2099-08-03T12:30:00Z',
  movieVersion: { format: '2D' },
};

const booking = {
  publicId: 'booking-counter-1',
  bookingCode: 'LORAFILM-20990803-000001',
  showtimePublicId: showtime.showtimePublicId,
  totalAmount: 85000,
};

const selectShowtime = async () => {
  fireEvent.click(await screen.findByRole('button', { name: /Phim tại quầy/i }));
  fireEvent.change(screen.getByLabelText('Chọn rạp'), {
    target: { value: 'rap-trung-tam' },
  });
  await waitFor(() => expect(getShowtimes).toHaveBeenCalled());
  const showtimeButton = screen.getAllByRole('button')
    .find(button => button.textContent.includes('2D'));
  fireEvent.click(showtimeButton);
  await waitFor(() => expect(getSeatLayout).toHaveBeenCalledWith(
    showtime.showtimePublicId,
    expect.any(Object),
  ));
};

describe('EmployeeTicketSalesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    Object.keys(socketHandlers).forEach(event => delete socketHandlers[event]);
    getMovies.mockResolvedValue({
      content: [{
        publicId: 'movie-counter-1',
        slug: 'phim-tai-quay',
        title: 'Phim tại quầy',
        durationMinutes: 100,
      }],
    });
    getCinemas.mockResolvedValue({
      data: [{ publicId: 'cinema-1', slug: 'rap-trung-tam', name: 'Rạp trung tâm' }],
    });
    getShowtimes.mockResolvedValue({ data: [showtime] });
    getSeatLayout.mockResolvedValue({
      showtimePublicId: showtime.showtimePublicId,
      seats: [{
        publicId: 'seat-counter-a1',
        seatCode: 'A1',
        rowLabel: 'A',
        positionRow: 0,
        positionColumn: 0,
        seatType: 'STANDARD',
        seatTypeName: 'Ghế thường',
        price: 85000,
        sellable: true,
        priced: true,
        blockedForShowtime: false,
        operationalStatus: 'ACTIVE',
      }],
    });
    getSeatAvailability.mockResolvedValue({ maxSeatsPerBooking: 8, occupiedSeats: [] });
    getActiveBookingForShowtime.mockResolvedValue(null);
    createBooking.mockResolvedValue(booking);
    finalizeCheckout.mockResolvedValue(booking);
  });

  it('continues an active counter booking instead of creating a duplicate hold', async () => {
    getActiveBookingForShowtime.mockResolvedValue(booking);

    render(
      <MemoryRouter>
        <EmployeeTicketSalesPage />
      </MemoryRouter>,
    );

    await selectShowtime();
    expect(await screen.findByText(/Đơn LORAFILM-20990803-000001 đang giữ ghế/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục đơn & thu tiền' }));

    await waitFor(() => expect(finalizeCheckout).toHaveBeenCalledWith(
      booking.publicId,
      { paymentMethod: 'CASH' },
    ));
    expect(createBooking).not.toHaveBeenCalled();
  });

  it('keeps a newly held booking available when checkout finalization must be retried', async () => {
    finalizeCheckout
      .mockRejectedValueOnce({
        response: { status: 403, data: { errorCode: 'PROMOTION_REJECTED' } },
      })
      .mockResolvedValueOnce(booking);

    render(
      <MemoryRouter>
        <EmployeeTicketSalesPage />
      </MemoryRouter>,
    );

    await selectShowtime();
    fireEvent.click(await screen.findByRole('button', { name: 'A1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tạo đơn & thu tiền' }));

    expect(await screen.findByText('Đơn đã giữ ghế nhưng chưa chốt tiền')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục đơn & thu tiền' }));

    await waitFor(() => expect(finalizeCheckout).toHaveBeenCalledTimes(2));
    expect(createBooking).toHaveBeenCalledTimes(1);
  });

  it('removes a selected seat immediately when another counter holds it', async () => {
    render(
      <MemoryRouter>
        <EmployeeTicketSalesPage />
      </MemoryRouter>,
    );

    await selectShowtime();
    fireEvent.click(await screen.findByRole('button', { name: 'A1' }));
    expect(screen.getByRole('button', { name: 'Tạo đơn & thu tiền' })).toBeEnabled();

    act(() => {
      socketHandlers['seat:availability-changed']({
        showtimePublicId: showtime.showtimePublicId,
        seats: [{ seatPublicId: 'seat-counter-a1', status: 'HELD' }],
      });
    });

    expect(await screen.findByText('Ghế vừa được giữ ở quầy khác')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tạo đơn & thu tiền' })).toBeDisabled();
  });

  it('blocks checkout when a recovered counter booking has expired', async () => {
    getActiveBookingForShowtime.mockResolvedValue({
      ...booking,
      expiredAt: '2020-01-01T00:00:00Z',
    });

    render(
      <MemoryRouter>
        <EmployeeTicketSalesPage />
      </MemoryRouter>,
    );

    await selectShowtime();
    expect(await screen.findByText('Đơn giữ ghế đã hết hạn')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tạo đơn & thu tiền' })).toBeDisabled();
    expect(finalizeCheckout).not.toHaveBeenCalled();
  });

  it('locks the selected cinema for the counter session', async () => {
    render(
      <MemoryRouter>
        <EmployeeTicketSalesPage />
      </MemoryRouter>,
    );

    const cinemaSelect = await screen.findByLabelText('Chọn rạp');
    fireEvent.change(cinemaSelect, { target: { value: 'rap-trung-tam' } });

    expect(cinemaSelect).toBeDisabled();
    expect(sessionStorage.getItem('lorafilm.counter.cinema-slug')).toBe('rap-trung-tam');
    expect(screen.getByText(/Rạp được cố định trong phiên làm việc/)).toBeInTheDocument();
  });

  it('locks checkout to VNPay when the employee chooses QR', async () => {
    render(
      <MemoryRouter>
        <EmployeeTicketSalesPage />
      </MemoryRouter>,
    );

    await selectShowtime();
    fireEvent.click(await screen.findByRole('button', { name: 'A1' }));
    fireEvent.click(screen.getByRole('radio', { name: /QR ngân hàng/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tạo đơn & tạo QR' }));

    await waitFor(() => expect(finalizeCheckout).toHaveBeenCalledWith(
      booking.publicId,
      { paymentMethod: 'VNPAY' },
    ));
    expect(sessionStorage.getItem('lorafilm.counter.payment-method')).toBe('QR');
  });
});
