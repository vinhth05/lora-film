import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertOctagon, ChevronLeft, ChevronRight, CircleDot, RefreshCw, RotateCcw, Search, TestTube2 } from 'lucide-react';
import { notificationAdminService } from '../services/notificationAdminService';
import { EmptyState, ErrorState, LoadingState, PageHeading, StatusPill, formatDateTime, shortSha } from '../components/NotificationAdminUi';
import {
    getDeliveryFailureMessage,
    getNotificationChannelLabel,
    getNotificationErrorMessage,
} from '../../shared/notificationPresentation';

export default function NotificationOperationsPage() {
    const [page, setPage] = useState(0);
    const [data, setData] = useState(null);
    const [selected, setSelected] = useState(null);
    const [query, setQuery] = useState('');
    const [tab, setTab] = useState('requests');
    const [deadLetters, setDeadLetters] = useState(null);
    const [loading, setLoading] = useState(true);
    const [detailLoading, setDetailLoading] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        setNotice('');
        try {
            if (tab === 'dead-letters') {
                setDeadLetters(await notificationAdminService.deadLetters({ page, size: 25 }));
            } else {
                setData(await notificationAdminService.requests({ page, size: 25 }));
            }
        } catch (requestError) {
            setError(getNotificationErrorMessage(
                requestError,
                'Không thể tải nhật ký gửi thông báo. Vui lòng thử lại sau.',
            ));
        } finally {
            setLoading(false);
        }
    }, [page, tab]);

    useEffect(() => {
        const timer = setTimeout(load, 0);
        return () => clearTimeout(timer);
    }, [load]);

    const open = async publicId => {
        setDetailLoading(true);
        setError('');
        try {
            setSelected(await notificationAdminService.request(publicId));
        } catch (requestError) {
            setError(getNotificationErrorMessage(
                requestError,
                'Không thể tải chi tiết yêu cầu thông báo. Vui lòng thử lại.',
            ));
        } finally {
            setDetailLoading(false);
        }
    };

    const retry = async deliveryPublicId => {
        setError('');
        setNotice('');
        try {
            await notificationAdminService.retryDelivery(deliveryPublicId);
            await open(selected.publicId);
            await load();
            setNotice('Đã đưa lượt gửi thất bại vào hàng đợi xử lý lại.');
        } catch (requestError) {
            setError(getNotificationErrorMessage(
                requestError,
                'Không thể xử lý lại lượt gửi này. Vui lòng kiểm tra trạng thái và thử lại.',
            ));
        }
    };

    const requests = useMemo(() => {
        const content = data?.content || [];
        const needle = query.trim().toLowerCase();
        if (!needle) return content;
        return content.filter(item => [
            item.publicId, item.sourceEventId, item.eventType, item.correlationId,
            item.templateKey, item.status,
        ].some(value => String(value || '').toLowerCase().includes(needle)));
    }, [data, query]);
    const currentPage = tab === 'requests' ? data : deadLetters;

    return (
        <div className="mx-auto max-w-[1600px] space-y-6 pb-10">
            <PageHeading
                eyebrow="Theo dõi quá trình gửi"
                title="Vận hành gửi thông báo"
                description="Tra cứu yêu cầu theo mã thông báo, sự kiện nguồn hoặc mã đối soát. Mỗi lần gửi lại đều được ghi nhận để phục vụ kiểm tra."
                actions={<button type="button" onClick={load} className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-black text-white"><RefreshCw className="h-4 w-4" /> Làm mới</button>}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3">
                <div className="flex rounded-xl bg-zinc-950 p-1">
                    <Tab active={tab === 'requests'} onClick={() => { setTab('requests'); setPage(0); }} icon={CircleDot}>Yêu cầu gửi</Tab>
                    <Tab active={tab === 'dead-letters'} onClick={() => { setTab('dead-letters'); setPage(0); }} icon={AlertOctagon}>Cần xử lý thủ công</Tab>
                </div>
                {tab === 'requests' && (
                    <label className="relative w-full sm:w-96">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-600" />
                        <input aria-label="Tìm yêu cầu gửi thông báo" value={query} onChange={event => setQuery(event.target.value)} placeholder="Tìm trong trang hiện tại…" className="w-full rounded-xl border border-zinc-700 bg-zinc-950 py-2 pl-10 pr-3 text-sm text-white outline-none focus:border-orange-400" />
                    </label>
                )}
            </div>

            {error && <ErrorState title="Không thể hoàn tất thao tác thông báo" message={error} onRetry={load} />}
            {notice && !error && <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-4 py-3 text-sm text-emerald-200">{notice}</div>}
            {!error && loading && <LoadingState label="Đang tải nhật ký gửi thông báo…" />}
            {!error && !loading && tab === 'requests' && requests.length === 0 && (
                <EmptyState title="Chưa có yêu cầu gửi thông báo" description="Yêu cầu sẽ xuất hiện tại đây sau khi hệ thống nhận API nội bộ hoặc sự kiện nghiệp vụ được hỗ trợ." />
            )}
            {!error && !loading && tab === 'requests' && requests.length > 0 && (
                <div className="grid gap-5 xl:grid-cols-[1fr_0.8fr]">
                    <section className="overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/50">
                        {requests.map(item => (
                            <button type="button" key={item.publicId} onClick={() => open(item.publicId)} className={`grid w-full gap-3 border-b border-zinc-800/70 px-5 py-4 text-left hover:bg-zinc-800/40 last:border-0 md:grid-cols-[1.2fr_0.8fr_0.55fr] md:items-center ${selected?.publicId === item.publicId ? 'bg-orange-500/5' : ''}`}>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2"><p className="truncate text-sm font-black text-white">{item.eventType}</p>{item.test && <TestTube2 className="h-3.5 w-3.5 text-violet-300" />}</div>
                                    <p className="mt-1 truncate font-mono text-[10px] text-zinc-500">{item.publicId}</p>
                                </div>
                                <div className="min-w-0">
                                    <p className="truncate text-xs font-bold text-zinc-300">{item.templateKey}</p>
                                    <p className="mt-1 truncate font-mono text-[10px] text-zinc-600">{item.correlationId || item.sourceEventId || 'Không có mã đối soát'}</p>
                                </div>
                                <div className="md:text-right"><StatusPill value={item.status} /><p className="mt-1 text-[10px] text-zinc-600">{formatDateTime(item.createdAt)}</p></div>
                            </button>
                        ))}
                    </section>
                    <RequestDetail data={selected} loading={detailLoading} onRetry={retry} />
                </div>
            )}
            {!error && !loading && tab === 'dead-letters' && (
                <section className="overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/50">
                    {(deadLetters?.content || []).length === 0
                        ? <EmptyState title="Không có lượt gửi cần xử lý thủ công" description="Các lượt gửi hết số lần thử tự động sẽ được lưu tại đây để quản trị viên kiểm tra và xử lý lại." />
                        : deadLetters.content.map(item => (
                            <article key={item.id} className="grid gap-3 border-b border-zinc-800 px-5 py-4 last:border-0 md:grid-cols-[0.8fr_1fr_0.5fr]">
                                <div><p className="text-xs font-black text-red-300">Cần kiểm tra lượt gửi</p><p className="mt-1 font-mono text-[10px] text-zinc-600">Mã lượt gửi #{item.notificationDeliveryId}</p></div>
                                <div><p className="text-xs leading-5 text-zinc-400">{getDeliveryFailureMessage(item.reason)}</p><p className="mt-1 font-mono text-[10px] text-zinc-600">Mã lỗi: {item.reason || 'KHÔNG_XÁC_ĐỊNH'}</p></div>
                                <div className="md:text-right"><p className="text-xs font-bold text-zinc-300">Đã xử lý lại {item.reprocessCount || 0} lần</p><p className="mt-1 text-[10px] text-zinc-600">{formatDateTime(item.createdAt)}</p></div>
                            </article>
                        ))}
                </section>
            )}

            {!error && !loading && currentPage && currentPage.totalPages > 1 && (
                <div className="flex items-center justify-between">
                    <p className="text-xs text-zinc-500">Trang {currentPage.number + 1}/{currentPage.totalPages}</p>
                    <div className="flex gap-2">
                        <button type="button" disabled={currentPage.first} onClick={() => setPage(value => Math.max(0, value - 1))} className="rounded-xl border border-zinc-700 p-2 text-zinc-300 disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
                        <button type="button" disabled={currentPage.last} onClick={() => setPage(value => value + 1)} className="rounded-xl border border-zinc-700 p-2 text-zinc-300 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
                    </div>
                </div>
            )}
        </div>
    );
}

function RequestDetail({ data, loading, onRetry }) {
    if (loading) return <LoadingState label="Đang tải chi tiết lượt gửi…" />;
    if (!data) return <div className="flex min-h-72 items-center justify-center rounded-3xl border border-dashed border-zinc-700 px-6 text-center text-sm text-zinc-600">Chọn một yêu cầu để xem các lượt gửi và nguyên nhân thất bại.</div>;
    return (
        <aside className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-5">
            <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-widest text-orange-400">Chi tiết yêu cầu</p><h2 className="mt-2 text-lg font-black text-white">{data.eventType}</h2></div><StatusPill value={data.status} /></div>
            <dl className="mt-5 grid grid-cols-2 gap-3 text-xs">
                <Detail label="Dịch vụ nguồn" value={data.sourceService} />
                <Detail label="Mẫu thông báo" value={data.templateKey} />
                <Detail label="Mã Git" value={shortSha(data.templateCommitSha)} mono />
                <Detail label="Phiên bản" value={data.templateVersion || '—'} mono />
                <Detail label="Mã đối soát" value={data.correlationId || '—'} mono wide />
                <Detail label="Thời điểm tạo" value={formatDateTime(data.createdAt)} wide />
            </dl>
            <div className="mt-6 space-y-3">
                <p className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Các lượt gửi</p>
                {(data.deliveries || []).map(delivery => (
                    <div key={delivery.publicId} className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4">
                        <div className="flex items-center justify-between gap-3"><p className="text-xs font-black text-white">{getNotificationChannelLabel(delivery.channel)} · {delivery.provider}</p><StatusPill value={delivery.status} /></div>
                        <p className="mt-2 font-mono text-[10px] text-zinc-600">{delivery.publicId}</p>
                        {delivery.failureCode && <div className="mt-3 rounded-lg bg-red-400/5 p-2 text-xs leading-5 text-red-200"><p>{getDeliveryFailureMessage(delivery.failureCode, delivery.failureCategory)}</p><p className="mt-1 font-mono text-[10px] text-red-300/70">Mã lỗi: {delivery.failureCode}</p></div>}
                        <div className="mt-3 flex items-center justify-between"><span className="text-[10px] text-zinc-500">Lần thử {delivery.attemptCount}</span>{['FAILED', 'DEAD_LETTERED'].includes(delivery.status) && <button type="button" onClick={() => onRetry(delivery.publicId)} className="inline-flex items-center gap-1.5 text-[10px] font-black text-orange-300"><RotateCcw className="h-3.5 w-3.5" /> Xử lý lại</button>}</div>
                    </div>
                ))}
            </div>
        </aside>
    );
}
function Tab({ active, onClick, icon: Icon, children }) {
    return <button type="button" onClick={onClick} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-black ${active ? 'bg-zinc-800 text-white' : 'text-zinc-500'}`}><Icon className="h-3.5 w-3.5" />{children}</button>;
}
function Detail({ label, value, mono, wide }) {
    return <div className={`rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 ${wide ? 'col-span-2' : ''}`}><dt className="text-[9px] font-black uppercase tracking-wider text-zinc-600">{label}</dt><dd className={`mt-1 truncate text-zinc-300 ${mono ? 'font-mono' : 'font-bold'}`}>{value}</dd></div>;
}
