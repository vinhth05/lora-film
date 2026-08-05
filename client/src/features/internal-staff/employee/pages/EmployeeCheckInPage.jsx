import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock3,
  DoorOpen,
  Film,
  History,
  Keyboard,
  LoaderCircle,
  MapPin,
  QrCode,
  ScanLine,
  Ticket,
  UserRoundCheck,
  XCircle,
} from 'lucide-react';
import {
  checkInEmployeeTicket,
  employeeTicketErrorMessage,
  normalizeTicketReference,
  verifyEmployeeTicket,
} from '../services/employeeTicketService';

const formatDateTime = value => value
  ? new Date(value).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
  : '--';

const statusStyle = result => {
  if (result?.validationCode === 'CHECKED_IN') {
    return {
      icon: UserRoundCheck,
      title: 'Đã soát vé thành công',
      className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400',
    };
  }
  if (result?.eligible) {
    return {
      icon: CheckCircle2,
      title: 'Vé hợp lệ',
      className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400',
    };
  }
  return {
    icon: XCircle,
    title: 'Không thể sử dụng vé',
    className: 'border-red-500/40 bg-red-500/10 text-red-400',
  };
};

export default function EmployeeCheckInPage() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const animationRef = useRef(null);
  const scanningRef = useRef(false);
  const [reference, setReference] = useState('');
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [error, setError] = useState('');

  const stopCamera = useCallback(() => {
    scanningRef.current = false;
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    animationRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOpen(false);
  }, []);

  useEffect(() => stopCamera, [stopCamera]);

  const verifyReference = useCallback(async rawValue => {
    const normalized = normalizeTicketReference(rawValue);
    if (!normalized) {
      setError('Vui lòng nhập hoặc quét mã vé.');
      return;
    }
    setReference(normalized);
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const verification = await verifyEmployeeTicket(normalized);
      setResult(verification);
    } catch (requestError) {
      setError(employeeTicketErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, []);

  const startCamera = async () => {
    setCameraError('');
    setError('');
    if (!window.BarcodeDetector || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Trình duyệt này chưa hỗ trợ quét QR trực tiếp. Bạn vẫn có thể nhập mã vé bên dưới.');
      return;
    }
    try {
      const detector = new window.BarcodeDetector({ formats: ['qr_code', 'code_128'] });
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      scanningRef.current = true;

      await new Promise(resolve => requestAnimationFrame(resolve));
      if (!videoRef.current) {
        stopCamera();
        return;
      }
      videoRef.current.srcObject = stream;
      await videoRef.current.play();

      const detectFrame = async () => {
        if (!scanningRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const value = codes.find(code => code.rawValue)?.rawValue;
          if (value) {
            stopCamera();
            await verifyReference(value);
            return;
          }
        } catch {
          // A frame can fail while camera exposure/focus is changing; keep scanning.
        }
        if (scanningRef.current) animationRef.current = requestAnimationFrame(detectFrame);
      };
      animationRef.current = requestAnimationFrame(detectFrame);
    } catch {
      stopCamera();
      setCameraError('Không thể mở camera. Hãy cấp quyền camera hoặc nhập mã vé thủ công.');
    }
  };

  const submitReference = event => {
    event.preventDefault();
    verifyReference(reference);
  };

  const confirmCheckIn = async () => {
    if (!result?.eligible || result.validationCode === 'CHECKED_IN' || loading) return;
    setLoading(true);
    setError('');
    try {
      const checkedIn = await checkInEmployeeTicket(reference);
      setResult(checkedIn);
      setHistory(current => [{
        id: `${checkedIn.ticket?.publicId}-${checkedIn.checkedAt}`,
        ticketCode: checkedIn.ticket?.ticketCode,
        movieTitle: checkedIn.ticket?.movieTitle,
        seatLabel: checkedIn.ticket?.seatLabel,
        checkedAt: checkedIn.checkedAt,
      }, ...current].slice(0, 6));
    } catch (requestError) {
      setError(employeeTicketErrorMessage(requestError));
      try {
        const refreshed = await verifyEmployeeTicket(reference);
        setResult(refreshed);
      } catch {
        // Preserve the actionable check-in error when the refresh also fails.
      }
    } finally {
      setLoading(false);
    }
  };

  const resetScanner = () => {
    stopCamera();
    setReference('');
    setResult(null);
    setError('');
    setCameraError('');
  };

  const presentation = statusStyle(result);
  const StatusIcon = presentation.icon;
  const ticket = result?.ticket;
  const checkedIn = result?.validationCode === 'CHECKED_IN';

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-6 pb-8 text-white">
      <header className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-5 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.22em] text-amber-500">Cổng kiểm soát vé</p>
          <h1 className="mt-2 text-2xl font-black uppercase tracking-tight sm:text-3xl">Soát vé vào phòng chiếu</h1>
          <p className="mt-2 text-sm text-zinc-400">Quét QR hoặc nhập mã vé, kiểm tra đúng suất rồi xác nhận cho khách vào rạp.</p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-4 py-2 text-xs font-black text-emerald-400">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" /> HỆ THỐNG SẴN SÀNG
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <section className="overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900 shadow-2xl shadow-black/20">
            <div className="grid lg:grid-cols-2">
              <div className="relative flex min-h-[390px] flex-col items-center justify-center overflow-hidden border-b border-zinc-800 bg-black p-6 lg:border-b-0 lg:border-r">
                {cameraOpen ? (
                  <>
                    <video ref={videoRef} muted playsInline className="absolute inset-0 h-full w-full object-cover" />
                    <div className="pointer-events-none absolute inset-0 bg-black/25" />
                    <div className="pointer-events-none relative h-56 w-56 rounded-3xl border-2 border-amber-400 shadow-[0_0_0_999px_rgba(0,0,0,.35)]">
                      <i className="absolute left-3 right-3 top-1/2 h-0.5 animate-pulse bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,.9)]" />
                      <ScanLine className="absolute -right-3 -top-3 h-7 w-7 rounded-lg bg-black p-1 text-amber-400" />
                    </div>
                    <button type="button" onClick={stopCamera} className="absolute bottom-5 z-10 flex items-center gap-2 rounded-full bg-black/80 px-4 py-2 text-xs font-black text-white backdrop-blur">
                      <CameraOff size={15} /> Tắt camera
                    </button>
                  </>
                ) : (
                  <div className="text-center">
                    <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl border border-amber-500/20 bg-amber-500/10 text-amber-500">
                      <QrCode className="h-12 w-12" />
                    </div>
                    <h2 className="mt-6 text-lg font-black">Đưa mã QR vào khung hình</h2>
                    <p className="mx-auto mt-2 max-w-xs text-xs leading-relaxed text-zinc-500">Camera sau sẽ được ưu tiên. Mã chỉ dùng để xác minh vé trên hệ thống.</p>
                    <button type="button" onClick={startCamera} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-black text-black hover:bg-amber-400">
                      <Camera className="h-5 w-5" /> Mở camera quét mã
                    </button>
                    {cameraError && <p className="mt-4 max-w-sm text-xs font-bold text-amber-300">{cameraError}</p>}
                  </div>
                )}
              </div>

              <div className="flex flex-col justify-center p-6 sm:p-8">
                <div className="mb-5 flex items-center gap-3">
                  <div className="rounded-xl bg-zinc-800 p-2 text-zinc-300"><Keyboard className="h-5 w-5" /></div>
                  <div><h2 className="text-sm font-black uppercase">Nhập mã thủ công</h2><p className="text-xs text-zinc-500">Dùng khi camera không khả dụng</p></div>
                </div>
                <form onSubmit={submitReference} className="space-y-3">
                  <label htmlFor="ticket-reference" className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Mã vé / QR / Barcode</label>
                  <input
                    id="ticket-reference"
                    autoComplete="off"
                    autoFocus
                    value={reference}
                    onChange={event => setReference(event.target.value)}
                    placeholder="Ví dụ: TK-LORAFILM-..."
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3.5 font-mono text-sm outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/10"
                  />
                  <button disabled={loading || !reference.trim()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3.5 text-sm font-black text-black hover:bg-zinc-200 disabled:bg-zinc-800 disabled:text-zinc-600">
                    {loading ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <ScanLine className="h-5 w-5" />}
                    {loading ? 'Đang xác minh…' : 'Kiểm tra vé'}
                  </button>
                </form>
                <div className="mt-5 flex items-start gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-[10px] leading-relaxed text-zinc-500">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                  Kiểm tra tên phim, giờ chiếu, phòng và ghế trước khi bấm xác nhận. Mỗi vé chỉ được soát thành công một lần.
                </div>
              </div>
            </div>
          </section>

          {error && (
            <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-red-300">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div><p className="font-black">Không thể xác minh vé</p><p className="mt-1 text-xs text-red-200/80">{error}</p></div>
            </div>
          )}

          {result && (
            <section className="overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900">
              <div className={`flex flex-col justify-between gap-4 border-b p-5 sm:flex-row sm:items-center ${presentation.className}`}>
                <div className="flex items-center gap-3">
                  <StatusIcon className="h-7 w-7" />
                  <div><h2 className="text-lg font-black">{presentation.title}</h2><p className="mt-0.5 text-xs opacity-80">{result.message}</p></div>
                </div>
                <span className="w-fit rounded-full border border-current/20 px-3 py-1 text-[10px] font-black">{result.validationCode}</span>
              </div>

              <div className="grid gap-6 p-5 md:grid-cols-[minmax(0,1fr)_220px] sm:p-6">
                <div>
                  <div className="flex items-start gap-4">
                    <div className="rounded-2xl bg-amber-500/10 p-3 text-amber-500"><Film className="h-7 w-7" /></div>
                    <div className="min-w-0"><p className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Phim</p><h3 className="mt-1 text-xl font-black">{ticket?.movieTitle || 'Chưa có tên phim'}</h3><p className="mt-1 font-mono text-[10px] text-zinc-500">{ticket?.ticketCode}</p></div>
                  </div>
                  <dl className="mt-6 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl bg-zinc-950 p-4"><dt className="flex items-center gap-2 text-xs text-zinc-500"><MapPin size={14} /> Rạp & phòng</dt><dd className="mt-2 text-sm font-black">{ticket?.cinemaName || '--'} · {ticket?.auditoriumName || '--'}</dd></div>
                    <div className="rounded-2xl bg-zinc-950 p-4"><dt className="flex items-center gap-2 text-xs text-zinc-500"><Clock3 size={14} /> Giờ chiếu</dt><dd className="mt-2 text-sm font-black">{formatDateTime(ticket?.showtimeStart)}</dd></div>
                  </dl>
                  {ticket?.usedAt && <p className="mt-4 text-xs font-bold text-red-300">Đã dùng lúc: {formatDateTime(ticket.usedAt)}</p>}
                </div>

                <div className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-950 p-5 text-center">
                  <div><p className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Ghế ngồi</p><p className="mt-2 text-5xl font-black text-amber-500">{ticket?.seatLabel || '--'}</p><p className="mt-2 text-xs font-bold text-zinc-500">{ticket?.seatType || 'STANDARD'} · {ticket?.movieFormat || '2D'}</p></div>
                  {result.eligible && !checkedIn ? (
                    <button type="button" onClick={confirmCheckIn} disabled={loading} className="mt-6 flex items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-black text-black hover:bg-emerald-400 disabled:opacity-50">
                      {loading ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <DoorOpen className="h-5 w-5" />} Xác nhận cho vào
                    </button>
                  ) : checkedIn ? (
                    <button type="button" onClick={resetScanner} className="mt-6 rounded-xl border border-zinc-700 py-3 text-sm font-black text-zinc-200 hover:bg-zinc-800">Quét vé tiếp theo</button>
                  ) : null}
                </div>
              </div>
            </section>
          )}
        </div>

        <aside className="h-fit overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900 xl:sticky xl:top-0">
          <div className="flex items-center gap-3 border-b border-zinc-800 p-5">
            <History className="h-5 w-5 text-amber-500" />
            <div><h2 className="text-sm font-black uppercase">Vừa soát thành công</h2><p className="mt-0.5 text-[10px] text-zinc-500">Trong phiên làm việc này</p></div>
          </div>
          <div className="p-3">
            {history.length === 0 ? (
              <div className="py-16 text-center text-zinc-600"><Ticket className="mx-auto mb-3 h-9 w-9" /><p className="text-xs font-bold">Chưa có lượt soát vé</p></div>
            ) : (
              <ol className="space-y-2">
                {history.map(item => (
                  <li key={item.id} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-xs font-black">{item.movieTitle || 'Vé xem phim'}</p><p className="mt-1 truncate font-mono text-[9px] text-zinc-600">{item.ticketCode}</p></div><span className="rounded-lg bg-emerald-500/10 px-2 py-1 text-xs font-black text-emerald-400">Ghế {item.seatLabel}</span></div>
                    <p className="mt-3 flex items-center gap-1.5 text-[10px] text-zinc-500"><Clock3 size={11} /> {formatDateTime(item.checkedAt)}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="border-t border-zinc-800 bg-zinc-950/50 p-4 text-center text-xs font-bold text-zinc-500">
            Tổng lượt phiên này: <span className="text-white">{history.length}</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
