import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  ExternalLink,
  LoaderCircle,
  QrCode as QrCodeIcon,
  RefreshCw,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import QRCode from 'qrcode';
import { routePaths } from '@/routes/routePaths';
import {
  getOrCreatePaymentAttemptKey,
  resetPaymentAttemptKey,
} from '@/features/booking/customer/services/paymentHandoffService';
import { BOOKING_CHANGED_EVENT } from '@/features/booking/customer/services/bookingService';
import {
  createCounterQrPayment,
  getPaymentStatus,
  paymentErrorMessage,
} from '../../services/paymentService';

const POLL_INTERVAL_MS = 2000;
const MAX_POLL_ATTEMPTS = 60;
const TERMINAL_STATUSES = new Set(['FAILED', 'CANCELLED', 'EXPIRED']);

const money = (value, currency = 'VND') => new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency,
  maximumFractionDigits: 0,
}).format(Number(value || 0));

const countdown = seconds => {
  const safe = Math.max(0, Number(seconds || 0));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
};

const safeProviderUrl = value => {
  if (!value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
};

export default function EmployeeQrPaymentPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const bookingPublicId = searchParams.get('reference') || '';
  const initializationStarted = useRef(false);
  const [payment, setPayment] = useState(null);
  const [status, setStatus] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrError, setQrError] = useState('');
  const [loading, setLoading] = useState(() => Boolean(bookingPublicId));
  const [error, setError] = useState(
    () => bookingPublicId ? '' : 'Không xác định được đơn cần tạo mã QR.',
  );
  const [pollingTimedOut, setPollingTimedOut] = useState(false);
  const [pollNonce, setPollNonce] = useState(0);
  const [clock, setClock] = useState(() => Date.now());
  const paymentUrl = safeProviderUrl(payment?.paymentUrl);

  useEffect(() => {
    if (!bookingPublicId || initializationStarted.current) return;
    initializationStarted.current = true;
    let active = true;
    const idempotencyKey = getOrCreatePaymentAttemptKey(bookingPublicId, 'VNPAY');

    createCounterQrPayment(bookingPublicId, idempotencyKey)
      .then(result => {
        if (!active) return;
        setPayment(result);
        setStatus({
          status: result.status,
          bookingPublicId: result.bookingPublicId || bookingPublicId,
        });
      })
      .catch(requestError => {
        if (active) setError(paymentErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [bookingPublicId]);

  useEffect(() => {
    if (!paymentUrl) return undefined;
    let active = true;
    QRCode.toDataURL(paymentUrl, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 320,
      color: { dark: '#09090b', light: '#ffffff' },
    })
      .then(value => {
        if (active) setQrDataUrl(value);
      })
      .catch(() => {
        if (active) setQrError('Không thể tạo ảnh QR. Hãy mở liên kết thanh toán dự phòng.');
      });
    return () => {
      active = false;
    };
  }, [paymentUrl]);

  useEffect(() => {
    if (!payment?.paymentPublicId) return undefined;
    let active = true;
    let timer;
    let attempts = 0;

    const poll = async () => {
      try {
        const current = await getPaymentStatus(payment.paymentPublicId);
        if (!active) return;
        setStatus(current);
        attempts += 1;
        const terminal = TERMINAL_STATUSES.has(current.status);
        const review = ['REQUIRED', 'IN_REVIEW'].includes(current.reconciliationStatus);
        const delivered = current.status === 'SUCCESS'
          && current.bookingDeliveryStatus === 'DELIVERED';
        const done = terminal || review || delivered;

        if (terminal) {
          resetPaymentAttemptKey(current.bookingPublicId || bookingPublicId, 'VNPAY');
        }
        if (done) {
          window.dispatchEvent(new CustomEvent(BOOKING_CHANGED_EVENT, {
            detail: {
              action: current.status,
              publicId: current.bookingPublicId || bookingPublicId,
            },
          }));
          return;
        }
        if (attempts < MAX_POLL_ATTEMPTS) {
          timer = window.setTimeout(poll, POLL_INTERVAL_MS);
        } else {
          setPollingTimedOut(true);
        }
      } catch (requestError) {
        if (active) setError(paymentErrorMessage(requestError));
      }
    };

    poll();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [bookingPublicId, payment?.paymentPublicId, pollNonce]);

  useEffect(() => {
    if (!payment?.expiresAt) return undefined;
    const interval = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [payment?.expiresAt]);

  const secondsLeft = payment?.expiresAt
    ? Math.max(0, Math.ceil((new Date(payment.expiresAt).getTime() - clock) / 1000))
    : null;

  const view = useMemo(() => {
    if (error) return 'error';
    if (loading) return 'loading';
    if (['REQUIRED', 'IN_REVIEW'].includes(status?.reconciliationStatus)) return 'review';
    if (status?.status === 'SUCCESS' && status?.bookingDeliveryStatus === 'DELIVERED') return 'success';
    if (TERMINAL_STATUSES.has(status?.status)) return 'failed';
    if (pollingTimedOut) return 'delayed';
    return 'waiting';
  }, [error, loading, pollingTimedOut, status]);

  const goBackToSales = () => navigate(routePaths.employee.ticketSales);
  const paymentUrlError = payment?.paymentUrl && !paymentUrl
    ? 'Liên kết thanh toán không đạt yêu cầu bảo mật HTTPS.'
    : '';

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 text-white">
      <header className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.22em] text-emerald-400">Thanh toán QR tại quầy</p>
          <h1 className="mt-2 text-3xl font-black uppercase">Khách quét mã để thanh toán</h1>
          <p className="mt-2 text-sm text-zinc-400">Giao dịch chỉ thành công sau khi VNPay gửi kết quả xác thực về hệ thống.</p>
        </div>
        <button
          type="button"
          onClick={goBackToSales}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-black text-zinc-200 transition hover:bg-zinc-800"
        >
          <ArrowLeft className="h-4 w-4" /> Quay lại bán vé
        </button>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="flex min-h-[560px] items-center justify-center rounded-3xl border border-zinc-800 bg-zinc-900 p-6">
          {view === 'loading' ? (
            <div className="text-center text-zinc-400">
              <LoaderCircle className="mx-auto h-12 w-12 animate-spin text-emerald-400" />
              <p className="mt-4 text-sm font-bold">Đang khởi tạo phiên QR an toàn…</p>
            </div>
          ) : view === 'success' ? (
            <div className="max-w-md text-center">
              <CheckCircle2 className="mx-auto h-20 w-20 text-emerald-400" />
              <h2 className="mt-5 text-2xl font-black">Đã thanh toán và phát hành vé</h2>
              <p className="mt-3 text-sm leading-6 text-zinc-400">Khoản thu đã được xác nhận từ cổng thanh toán và Booking Service đã nhận kết quả phát vé.</p>
              <button type="button" onClick={goBackToSales} className="mt-7 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-3 font-black text-black">
                <Ticket className="h-5 w-5" /> Bán vé tiếp theo
              </button>
            </div>
          ) : ['failed', 'error'].includes(view) ? (
            <div className="max-w-md text-center">
              <AlertTriangle className="mx-auto h-20 w-20 text-red-400" />
              <h2 className="mt-5 text-2xl font-black">Thanh toán chưa thành công</h2>
              <p role="alert" className="mt-3 text-sm leading-6 text-zinc-400">{error || 'Phiên QR đã kết thúc nhưng hệ thống chưa ghi nhận khoản thu.'}</p>
              <button type="button" onClick={goBackToSales} className="mt-7 inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-6 py-3 font-black text-zinc-200">
                <ArrowLeft className="h-5 w-5" /> Quay lại trang bán vé
              </button>
            </div>
          ) : view === 'review' ? (
            <div className="max-w-md text-center">
              <Clock3 className="mx-auto h-20 w-20 text-amber-400" />
              <h2 className="mt-5 text-2xl font-black">Giao dịch đang đối soát</h2>
              <p className="mt-3 text-sm leading-6 text-zinc-400">Không yêu cầu khách thanh toán lại. Bộ phận tài chính sẽ xử lý kết quả có dấu hiệu chưa đồng nhất.</p>
            </div>
          ) : (
            <div className="w-full max-w-md text-center">
              <div className="mx-auto flex h-[348px] w-[348px] items-center justify-center rounded-3xl bg-white p-4 shadow-[0_0_50px_rgba(52,211,153,.12)]">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt="Mã QR thanh toán VNPay" className="h-full w-full" />
                ) : (
                  <div className="text-zinc-500">
                    <QrCodeIcon className="mx-auto h-16 w-16" />
                    <p className="mt-3 text-xs font-bold">Đang chuẩn bị mã QR…</p>
                  </div>
                )}
              </div>
              <p className="mt-5 text-sm font-black text-emerald-300">Mở ứng dụng ngân hàng và quét mã VNPay</p>
              <p className="mt-2 text-xs leading-5 text-zinc-500">Không chụp màn hình xác nhận của khách làm căn cứ. Hãy chờ trạng thái thành công trên màn hình quầy.</p>
              {(qrError || paymentUrlError) && <p role="alert" className="mt-3 text-xs font-bold text-red-300">{qrError || paymentUrlError}</p>}
              {paymentUrl && (
                <a href={paymentUrl} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-2 text-xs font-black text-zinc-300 underline decoration-zinc-600 underline-offset-4 hover:text-white">
                  <ExternalLink className="h-4 w-4" /> Mở liên kết thanh toán dự phòng
                </a>
              )}
            </div>
          )}
        </section>

        <aside className="h-fit space-y-5 rounded-3xl border border-emerald-500/25 bg-zinc-900 p-6 lg:sticky lg:top-0">
          <div className="flex items-center gap-3 border-b border-zinc-800 pb-5">
            <ShieldCheck className="h-6 w-6 text-emerald-400" />
            <div>
              <p className="text-sm font-black">Giao dịch được bảo vệ</p>
              <p className="mt-1 text-[10px] text-zinc-500">Số tiền lấy trực tiếp từ Booking Service</p>
            </div>
          </div>

          <dl className="space-y-4 text-sm">
            <div>
              <dt className="text-xs font-bold text-zinc-500">Số tiền thanh toán</dt>
              <dd className="mt-1 text-3xl font-black text-amber-500">{money(payment?.amount, payment?.currency)}</dd>
            </div>
            <div className="rounded-2xl bg-zinc-950 p-4">
              <dt className="text-[10px] font-black uppercase tracking-widest text-zinc-600">Mã giao dịch</dt>
              <dd className="mt-2 break-all font-mono text-xs text-zinc-300">{payment?.paymentTransactionCode || payment?.paymentPublicId || '--'}</dd>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-zinc-950 p-4">
              <div>
                <dt className="text-[10px] font-black uppercase tracking-widest text-zinc-600">Trạng thái</dt>
                <dd className="mt-1 text-xs font-black text-emerald-300">{status?.status || 'PROCESSING'}</dd>
              </div>
              {secondsLeft !== null && (
                <span className="rounded-lg bg-zinc-800 px-3 py-2 font-mono text-sm font-black text-amber-400" aria-label={`Còn ${countdown(secondsLeft)} để thanh toán`}>
                  {countdown(secondsLeft)}
                </span>
              )}
            </div>
          </dl>

          {view === 'delayed' && (
            <button
              type="button"
              onClick={() => {
                setPollingTimedOut(false);
                setPollNonce(value => value + 1);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-black"
            >
              <RefreshCw className="h-4 w-4" /> Kiểm tra lại trạng thái
            </button>
          )}

          <button type="button" onClick={goBackToSales} className="w-full rounded-xl border border-zinc-700 py-3 text-sm font-black text-zinc-300 transition hover:bg-zinc-800">
            Quay lại trang mua vé
          </button>
          {view === 'waiting' && (
            <p className="text-[10px] leading-5 text-amber-200/70">Phiên QR vẫn tiếp tục khi quay lại trang bán vé. Không tạo giao dịch khác cho cùng đơn cho đến khi có kết quả cuối cùng.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
