import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Armchair,
  CalendarDays,
  Check,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Film,
  LoaderCircle,
  MapPin,
  Monitor,
  RefreshCw,
  Search,
  Ticket,
} from 'lucide-react';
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
} from '@/features/booking/customer/services/bookingService';
import {
  clearBookingCreationAttempt,
  getOrCreateBookingCreationKey,
} from '@/features/booking/customer/utils/bookingCreationIdempotency';
import {
  getBookingErrorMessage,
} from '@/features/booking/customer/utils/bookingErrorMessages';
import { hasSingleSeatGap } from '@/features/booking/customer/utils/seatGapPolicy';
import { buildSeatUnits } from '@/features/booking/customer/utils/seatUnits';
import {
  seatPresentation,
  seatTypePresentation,
  sortSeatLegend,
} from '@/features/booking/customer/utils/seatPresentation';

const getItems = payload => payload?.content || payload?.data || payload || [];
const movieKey = movie => movie?.publicId || movie?.id || movie?.slug;
const showtimeKey = showtime => showtime?.showtimePublicId || showtime?.publicId || showtime?.id;
const posterUrl = movie => movie?.posterUrl || movie?.primaryPoster || movie?.image || '';

const money = value => new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
}).format(Number(value || 0));

const formatClock = value => value
  ? new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false })
  : '--:--';

const createDateOptions = () => {
  const labels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  return Array.from({ length: 7 }, (_, index) => {
    const value = new Date();
    value.setHours(0, 0, 0, 0);
    value.setDate(value.getDate() + index);
    return {
      key: `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`,
      day: index === 0 ? 'Hôm nay' : index === 1 ? 'Ngày mai' : labels[value.getDay()],
      date: value.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }),
    };
  });
};

const Notice = ({ notice, onClose }) => notice ? (
  <div
    role="alert"
    className={`flex items-start justify-between gap-4 rounded-2xl border px-4 py-3 text-sm ${
      notice.tone === 'error'
        ? 'border-red-500/30 bg-red-500/10 text-red-200'
        : 'border-amber-500/30 bg-amber-500/10 text-amber-100'
    }`}
  >
    <div>
      <p className="font-black">{notice.title}</p>
      <p className="mt-1 text-xs opacity-80">{notice.message}</p>
    </div>
    <button type="button" onClick={onClose} className="shrink-0 text-xs font-black uppercase opacity-70 hover:opacity-100">
      Đóng
    </button>
  </div>
) : null;

export default function EmployeeTicketSalesPage() {
  const navigate = useNavigate();
  const [dates] = useState(() => createDateOptions());

  const [movies, setMovies] = useState([]);
  const [cinemas, setCinemas] = useState([]);
  const [showtimes, setShowtimes] = useState([]);
  const [layout, setLayout] = useState(null);
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [selectedCinema, setSelectedCinema] = useState(null);
  const [selectedDate, setSelectedDate] = useState(dates[0]);
  const [selectedShowtime, setSelectedShowtime] = useState(null);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [movieSearch, setMovieSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showtimeLoading, setShowtimeLoading] = useState(false);
  const [seatLoading, setSeatLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState(null);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    try {
      const [moviePage, cinemaPage] = await Promise.all([
        getMovies({ page: 0, size: 100, status: 'NOW_SHOWING', sort: 'releaseDate,asc' }),
        getCinemas({ page: 0, size: 100 }),
      ]);
      setMovies(getItems(moviePage));
      setCinemas(getItems(cinemaPage));
    } catch {
      setNotice({
        tone: 'error',
        title: 'Không thể mở quầy vé',
        message: 'Danh sách phim hoặc rạp chưa tải được. Vui lòng thử lại.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadInitialData();
  }, [loadInitialData]);

  const loadShowtimes = useCallback(async signal => {
    if (!selectedMovie?.slug || !selectedCinema?.slug || !selectedDate?.key) {
      setShowtimes([]);
      return;
    }
    setShowtimeLoading(true);
    try {
      const payload = await getShowtimes({
        movieSlug: selectedMovie.slug,
        cinemaSlug: selectedCinema.slug,
        date: selectedDate.key,
        page: 0,
        size: 100,
        signal,
      });
      setShowtimes(getItems(payload));
    } catch (error) {
      if (error?.name !== 'CanceledError') {
        setShowtimes([]);
        setNotice({
          tone: 'error',
          title: 'Không tải được suất chiếu',
          message: 'Vui lòng kiểm tra lại rạp, phim và ngày chiếu.',
        });
      }
    } finally {
      if (!signal?.aborted) setShowtimeLoading(false);
    }
  }, [selectedCinema, selectedDate, selectedMovie]);

  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadShowtimes(controller.signal);
    return () => controller.abort();
  }, [loadShowtimes]);

  const loadSeatMap = useCallback(async (targetShowtime, signal) => {
    const publicId = showtimeKey(targetShowtime);
    if (!publicId) return;
    setSeatLoading(true);
    setLayout(null);
    setSelectedSeats([]);
    try {
      const [seatLayout, availability] = await Promise.all([
        getSeatLayout(publicId, { signal }),
        getSeatAvailability(publicId, { signal }),
      ]);
      const occupiedById = new Map(
        (availability?.occupiedSeats || []).map(item => [item.seatPublicId, item]),
      );
      setLayout({
        ...seatLayout,
        maxSeatsPerBooking: Number(availability?.maxSeatsPerBooking || 8),
        seats: (seatLayout?.seats || []).map(seat => {
          const occupied = occupiedById.get(seat.publicId);
          return occupied
            ? { ...seat, reservationStatus: occupied.status, sellable: false }
            : seat;
        }),
      });
    } catch (error) {
      if (error?.name !== 'CanceledError') {
        setNotice({
          tone: 'error',
          title: 'Không tải được sơ đồ ghế',
          message: 'Suất chiếu có thể đã ngừng bán. Hãy chọn suất khác hoặc tải lại.',
        });
      }
    } finally {
      if (!signal?.aborted) setSeatLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedShowtime) return undefined;
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSeatMap(selectedShowtime, controller.signal);
    return () => controller.abort();
  }, [loadSeatMap, selectedShowtime]);

  const filteredMovies = useMemo(() => {
    const keyword = movieSearch.trim().toLocaleLowerCase('vi');
    if (!keyword) return movies;
    return movies.filter(movie => movie.title?.toLocaleLowerCase('vi').includes(keyword));
  }, [movieSearch, movies]);

  const rows = useMemo(() => {
    const groups = new Map();
    for (const seat of layout?.seats || []) {
      const row = seat.rowLabel || `Hàng ${seat.positionRow ?? '?'}`;
      if (!groups.has(row)) groups.set(row, []);
      groups.get(row).push(seat);
    }
    return [...groups.entries()]
      .sort(([, left], [, right]) => (left[0]?.positionRow ?? 999) - (right[0]?.positionRow ?? 999))
      .map(([row, seats]) => [row, buildSeatUnits(seats)]);
  }, [layout]);

  const legend = useMemo(
    () => sortSeatLegend(rows.flatMap(([, seats]) => seats)),
    [rows],
  );

  const totalAmount = useMemo(
    () => selectedSeats.reduce((sum, seat) => sum + Number(seat.price || 0), 0),
    [selectedSeats],
  );

  const chooseMovie = movie => {
    setSelectedMovie(movie);
    setSelectedShowtime(null);
    setSelectedSeats([]);
    setLayout(null);
  };

  const chooseCinema = event => {
    setSelectedCinema(cinemas.find(cinema => String(cinema.slug) === event.target.value) || null);
    setSelectedShowtime(null);
    setSelectedSeats([]);
    setLayout(null);
  };

  const chooseDate = date => {
    setSelectedDate(date);
    setSelectedShowtime(null);
    setSelectedSeats([]);
    setLayout(null);
  };

  const toggleSeatUnit = unit => {
    const presentation = seatPresentation(unit);
    if (!presentation.sellable || !unit.pairValid) return;
    const unitIds = new Set(unit.seats.map(seat => seat.publicId));
    const selected = unit.seats.every(seat => selectedSeats.some(item => item.publicId === seat.publicId));
    if (selected) {
      setSelectedSeats(current => current.filter(seat => !unitIds.has(seat.publicId)));
      return;
    }
    if (selectedSeats.length + unit.seats.length > Number(layout?.maxSeatsPerBooking || 8)) {
      setNotice({
        tone: 'warning',
        title: 'Đã đạt giới hạn ghế',
        message: `Mỗi giao dịch được chọn tối đa ${layout?.maxSeatsPerBooking || 8} ghế.`,
      });
      return;
    }
    setSelectedSeats(current => [
      ...current,
      ...unit.seats.filter(seat => !current.some(item => item.publicId === seat.publicId)),
    ]);
  };

  const createCounterBooking = async () => {
    if (!layout || selectedSeats.length === 0 || submitting) return;
    const selectedIds = selectedSeats.map(seat => String(seat.publicId));
    if (hasSingleSeatGap(layout.seats, new Set(selectedIds))) {
      setNotice({
        tone: 'warning',
        title: 'Không thể để trống một ghế',
        message: 'Vui lòng chọn lại để không tạo một ghế trống đơn lẻ trong hàng.',
      });
      return;
    }

    setSubmitting(true);
    setNotice(null);
    const showtimePublicId = layout.showtimePublicId || showtimeKey(selectedShowtime);
    try {
      const idempotencyKey = getOrCreateBookingCreationKey({
        showtimePublicId,
        seatPublicIds: selectedIds,
      });
      const booking = await createBooking({
        showtimePublicId,
        seatPublicIds: selectedIds,
        idempotencyKey,
      });
      await finalizeCheckout(booking.publicId, { paymentMethod: 'CASH' });
      clearBookingCreationAttempt(showtimePublicId);
      navigate(`/employee/payments/cash?reference=${encodeURIComponent(booking.bookingCode || booking.publicId)}`, {
        state: { fromCounterSale: true },
      });
    } catch (error) {
      setNotice({
        tone: 'error',
        title: 'Chưa thể tạo đơn tại quầy',
        message: getBookingErrorMessage(error, 'Ghế chưa được giữ hoặc đơn chưa được tạo. Vui lòng thử lại.'),
      });
      await loadSeatMap(selectedShowtime).catch(() => {});
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-zinc-400">
        <LoaderCircle className="h-10 w-10 animate-spin text-amber-500" />
        <p className="text-sm font-bold">Đang mở dữ liệu quầy vé…</p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-6 pb-8 text-white">
      <header className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-5 lg:flex-row lg:items-end">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-black uppercase tracking-[0.22em] text-amber-500">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,.8)]" />
            Quầy vé đang hoạt động
          </div>
          <h1 className="text-2xl font-black uppercase tracking-tight sm:text-3xl">Bán vé tại quầy</h1>
          <p className="mt-2 text-sm text-zinc-400">Chọn suất, giữ ghế và chuyển sang bước thu tiền mặt trong một giao dịch.</p>
        </div>
        <div className="flex items-center gap-2 text-xs font-bold text-zinc-500">
          <span className="rounded-full bg-amber-500 px-3 py-1.5 text-black">1. Chọn vé</span>
          <ChevronRight size={14} />
          <span className="rounded-full border border-zinc-700 px-3 py-1.5">2. Thu tiền</span>
          <ChevronRight size={14} />
          <span className="rounded-full border border-zinc-700 px-3 py-1.5">3. Phát vé</span>
        </div>
      </header>

      <Notice notice={notice} onClose={() => setNotice(null)} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-5">
          <section className="rounded-3xl border border-zinc-800 bg-zinc-900 p-5 shadow-xl shadow-black/10">
            <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
              <div className="relative">
                <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  value={movieSearch}
                  onChange={event => setMovieSearch(event.target.value)}
                  placeholder="Tìm nhanh tên phim…"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 py-3 pl-11 pr-4 text-sm outline-none transition focus:border-amber-500"
                />
              </div>
              <select
                aria-label="Chọn rạp"
                value={selectedCinema?.slug || ''}
                onChange={chooseCinema}
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm font-bold outline-none focus:border-amber-500"
              >
                <option value="">Chọn rạp chiếu</option>
                {cinemas.map(cinema => <option key={cinema.publicId || cinema.id || cinema.slug} value={cinema.slug}>{cinema.name}</option>)}
              </select>
            </div>

            <div className="mt-5 flex gap-3 overflow-x-auto pb-2">
              {filteredMovies.map(movie => {
                const active = movieKey(selectedMovie) === movieKey(movie);
                return (
                  <button
                    key={movieKey(movie)}
                    type="button"
                    onClick={() => chooseMovie(movie)}
                    className={`flex w-52 shrink-0 items-center gap-3 rounded-2xl border p-3 text-left transition ${
                      active ? 'border-amber-500 bg-amber-500/10' : 'border-zinc-800 bg-zinc-950 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex h-20 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-zinc-800">
                      {posterUrl(movie)
                        ? <img src={posterUrl(movie)} alt="" className="h-full w-full object-cover" />
                        : <Film className="text-zinc-600" />}
                    </div>
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-xs font-black leading-snug">{movie.title}</p>
                      <p className="mt-2 text-[10px] font-bold text-zinc-500">{movie.durationMinutes || '--'} phút</p>
                      {movie.ageRating && <span className="mt-1 inline-block rounded bg-red-500/10 px-1.5 text-[9px] font-black text-red-400">{movie.ageRating}</span>}
                    </div>
                  </button>
                );
              })}
              {filteredMovies.length === 0 && <p className="py-8 text-sm text-zinc-500">Không tìm thấy phim phù hợp.</p>}
            </div>
          </section>

          <section className="rounded-3xl border border-zinc-800 bg-zinc-900 p-5">
            <div className="flex items-center gap-3">
              <CalendarDays className="h-5 w-5 text-amber-500" />
              <h2 className="text-sm font-black uppercase tracking-wider">Ngày và suất chiếu</h2>
            </div>
            <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
              {dates.map(date => (
                <button
                  key={date.key}
                  type="button"
                  onClick={() => chooseDate(date)}
                  className={`min-w-[86px] rounded-xl border px-3 py-2.5 text-center transition ${
                    selectedDate?.key === date.key
                      ? 'border-amber-500 bg-amber-500 text-black'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <span className="block text-[10px] font-black uppercase">{date.day}</span>
                  <span className="mt-1 block text-xs font-bold">{date.date}</span>
                </button>
              ))}
            </div>

            <div className="mt-4 min-h-14 rounded-2xl border border-zinc-800 bg-zinc-950 p-3">
              {!selectedCinema || !selectedMovie ? (
                <p className="py-2 text-center text-xs font-bold text-zinc-600">Chọn rạp và phim để xem suất chiếu</p>
              ) : showtimeLoading ? (
                <div className="flex items-center justify-center gap-2 py-2 text-xs text-zinc-400"><LoaderCircle className="h-4 w-4 animate-spin" /> Đang tải suất chiếu…</div>
              ) : showtimes.length === 0 ? (
                <p className="py-2 text-center text-xs font-bold text-zinc-600">Không có suất mở bán trong ngày này</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {showtimes.map(showtime => {
                    const active = showtimeKey(selectedShowtime) === showtimeKey(showtime);
                    return (
                      <button
                        key={showtimeKey(showtime)}
                        type="button"
                        onClick={() => setSelectedShowtime(showtime)}
                        className={`rounded-xl border px-4 py-2 text-left transition ${
                          active ? 'border-amber-500 bg-amber-500/10 text-amber-400' : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        <span className="block text-sm font-black">{formatClock(showtime.startTime)}</span>
                        <span className="text-[9px] font-bold uppercase text-zinc-500">{showtime.movieVersion?.versionName || showtime.movieVersion?.format || '2D'}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          <section className="overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900">
            <div className="flex items-center justify-between gap-4 border-b border-zinc-800 px-5 py-4">
              <div className="flex items-center gap-3">
                <Armchair className="h-5 w-5 text-amber-500" />
                <div>
                  <h2 className="text-sm font-black uppercase tracking-wider">Sơ đồ ghế</h2>
                  <p className="mt-0.5 text-[10px] text-zinc-500">Tối đa {layout?.maxSeatsPerBooking || 8} ghế mỗi giao dịch</p>
                </div>
              </div>
              {selectedShowtime && (
                <button type="button" onClick={() => loadSeatMap(selectedShowtime)} className="flex items-center gap-2 text-xs font-bold text-zinc-400 hover:text-white">
                  <RefreshCw size={14} /> Làm mới
                </button>
              )}
            </div>

            {!selectedShowtime ? (
              <div className="flex min-h-64 flex-col items-center justify-center text-zinc-600">
                <Monitor className="mb-3 h-10 w-10" />
                <p className="text-xs font-bold">Chọn một suất chiếu để mở sơ đồ ghế</p>
              </div>
            ) : seatLoading ? (
              <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-zinc-400"><LoaderCircle className="animate-spin text-amber-500" /> Đang đồng bộ ghế…</div>
            ) : layout ? (
              <div className="overflow-x-auto p-5">
                <div className="mx-auto min-w-[680px]">
                  <div className="mx-auto mb-10 max-w-xl">
                    <div className="h-1.5 rounded-full bg-gradient-to-r from-transparent via-amber-400 to-transparent shadow-[0_8px_25px_rgba(251,191,36,.3)]" />
                    <p className="mt-3 flex items-center justify-center gap-2 text-[9px] font-black tracking-[.3em] text-zinc-600"><Monitor size={12} /> MÀN HÌNH</p>
                  </div>
                  <div className="space-y-2.5">
                    {rows.map(([row, units]) => (
                      <div key={row} className="grid grid-cols-[28px_1fr_28px] items-center gap-3">
                        <span className="text-center text-[10px] font-black text-zinc-600">{row}</span>
                        <div className="flex justify-center gap-2">
                          {units.map(unit => {
                            const view = seatPresentation(unit);
                            const selected = unit.seats.every(seat => selectedSeats.some(item => item.publicId === seat.publicId));
                            return (
                              <button
                                key={unit.key}
                                type="button"
                                disabled={!view.sellable || !unit.pairValid}
                                onClick={() => toggleSeatUnit(unit)}
                                title={`${unit.seatCode} · ${view.reason}`}
                                className={`h-8 rounded-t-lg border text-[9px] font-black transition ${unit.columnSpan === 2 ? 'w-[72px]' : 'w-8'} ${
                                  selected
                                    ? 'border-amber-300 bg-amber-500 text-black shadow-[0_0_14px_rgba(245,158,11,.35)]'
                                    : view.className
                                } disabled:cursor-not-allowed`}
                              >
                                {unit.seatCode}
                              </button>
                            );
                          })}
                        </div>
                        <span className="text-center text-[10px] font-black text-zinc-600">{row}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-8 flex flex-wrap justify-center gap-4 border-t border-zinc-800 pt-5">
                    {legend.map(seat => {
                      const type = seatTypePresentation(seat.seatType);
                      return <span key={seat.seatType} className="flex items-center gap-2 text-[10px] font-bold text-zinc-400"><i className={`h-4 w-4 rounded border ${type.className}`} /> {seat.seatTypeName || type.label}</span>;
                    })}
                    <span className="flex items-center gap-2 text-[10px] font-bold text-zinc-400"><i className="h-4 w-4 rounded border border-amber-300 bg-amber-500" /> Đang chọn</span>
                    <span className="flex items-center gap-2 text-[10px] font-bold text-zinc-400"><i className="h-4 w-4 rounded border border-zinc-800 bg-zinc-950" /> Đã giữ/đã bán</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="min-h-64 py-20 text-center text-xs font-bold text-zinc-600">Không có dữ liệu ghế cho suất này</div>
            )}
          </section>
        </div>

        <aside className="h-fit rounded-3xl border border-amber-500/25 bg-zinc-900 shadow-2xl shadow-black/20 xl:sticky xl:top-0">
          <div className="border-b border-zinc-800 p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2"><Ticket className="h-5 w-5 text-amber-500" /><h2 className="text-sm font-black uppercase">Đơn tại quầy</h2></div>
              <span className="rounded-full bg-zinc-800 px-2.5 py-1 text-[9px] font-black text-zinc-400">VÃNG LAI</span>
            </div>
          </div>
          <div className="space-y-5 p-5">
            <div className="flex gap-4">
              <div className="flex h-24 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-zinc-950">
                {selectedMovie && posterUrl(selectedMovie)
                  ? <img src={posterUrl(selectedMovie)} alt="" className="h-full w-full object-cover" />
                  : <Film className="text-zinc-700" />}
              </div>
              <div className="min-w-0">
                <p className="line-clamp-2 font-black">{selectedMovie?.title || 'Chưa chọn phim'}</p>
                <p className="mt-2 flex items-center gap-1.5 text-xs text-zinc-500"><MapPin size={12} /> <span className="truncate">{selectedCinema?.name || 'Chưa chọn rạp'}</span></p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500"><Clock3 size={12} /> {selectedShowtime ? `${selectedDate.date} · ${formatClock(selectedShowtime.startTime)}` : 'Chưa chọn suất'}</p>
              </div>
            </div>

            <div className="rounded-2xl bg-zinc-950 p-4">
              <div className="flex items-start justify-between gap-4">
                <span className="text-xs font-bold text-zinc-500">Ghế đã chọn</span>
                <span className="text-right text-xs font-black text-white">{selectedSeats.map(seat => seat.seatCode).join(', ') || '--'}</span>
              </div>
              <div className="mt-3 flex justify-between border-t border-zinc-800 pt-3">
                <span className="text-xs font-bold text-zinc-500">Số lượng</span>
                <span className="text-xs font-black">{selectedSeats.length} vé</span>
              </div>
            </div>

            <div className="space-y-2 border-y border-dashed border-zinc-700 py-4 text-xs">
              {selectedSeats.map(seat => (
                <div key={seat.publicId} className="flex justify-between gap-3 text-zinc-400">
                  <span>Ghế {seat.seatCode} · {seat.seatTypeName || seat.seatType}</span>
                  <strong className="text-zinc-200">{money(seat.price)}</strong>
                </div>
              ))}
              {selectedSeats.length === 0 && <p className="text-center text-zinc-600">Chưa có ghế trong đơn</p>}
            </div>

            <div className="flex items-end justify-between gap-3">
              <div><p className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Khách cần trả</p><p className="mt-1 text-xs text-zinc-500">Giá đã được hệ thống xác nhận</p></div>
              <strong className="text-2xl font-black text-amber-500">{money(totalAmount)}</strong>
            </div>

            <button
              type="button"
              disabled={!selectedShowtime || selectedSeats.length === 0 || submitting}
              onClick={createCounterBooking}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3.5 text-sm font-black text-black transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-600"
            >
              {submitting ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <CircleDollarSign className="h-5 w-5" />}
              {submitting ? 'Đang giữ ghế…' : 'Tạo đơn & thu tiền'}
            </button>
            <p className="flex items-start gap-2 text-[10px] leading-relaxed text-zinc-500">
              <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400" />
              Ghế được giữ khi tạo đơn. Vé chỉ phát hành sau khi nhân viên xác nhận đã thu đủ tiền.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
