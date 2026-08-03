import { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, ArrowRight, FilePlus2, GitCommit, Search, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { notificationAdminService } from '../services/notificationAdminService';
import { EmptyState, ErrorState, LoadingState, PageHeading, StatusPill, formatDateTime, shortSha } from '../components/NotificationAdminUi';
import {
    getNotificationChannelLabel,
    getNotificationErrorMessage,
} from '../../shared/notificationPresentation';

const blankContent = {
    displayName: '',
    description: '',
    category: 'TRANSACTIONAL',
    channel: 'EMAIL',
    locale: 'vi-VN',
    variablesSchema: {},
    sampleData: {},
    subject: '',
    htmlContent: '',
    textContent: '',
};

export default function NotificationTemplateListPage() {
    const navigate = useNavigate();
    const [templates, setTemplates] = useState([]);
    const [filters, setFilters] = useState({ query: '', channel: '', locale: '', archived: '' });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [creating, setCreating] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [creationError, setCreationError] = useState('');
    const [draft, setDraft] = useState({ templateKey: '', content: blankContent });

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''));
            setTemplates(await notificationAdminService.templates(params) || []);
        } catch (requestError) {
            setError(getNotificationErrorMessage(
                requestError,
                'Không thể tải danh sách mẫu thông báo. Vui lòng thử lại sau.',
            ));
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => {
        const timer = setTimeout(load, 250);
        return () => clearTimeout(timer);
    }, [load]);

    const locales = useMemo(() => [...new Set(templates.map(item => item.locale))].sort(), [templates]);

    const createDraft = async event => {
        event.preventDefault();
        setSubmitting(true);
        setCreationError('');
        try {
            const created = await notificationAdminService.createDraft(
                draft.templateKey.trim().toUpperCase(), draft.content);
            navigate(`/admin/notification-templates/${created.templateKey}?draftId=${created.draftId}`);
        } catch (requestError) {
            setCreationError(getNotificationErrorMessage(
                requestError,
                'Không thể tạo bản nháp. Vui lòng kiểm tra thông tin và thử lại.',
            ));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="mx-auto max-w-[1500px] space-y-6 pb-10">
            <PageHeading
                eyebrow="Nội dung quản lý bằng Git"
                title="Mẫu thông báo"
                description="Nội dung đã xuất bản được đọc từ nhánh Git được bảo vệ. Bản nháp có cơ chế đối chiếu phiên bản để tránh ghi đè thay đổi của quản trị viên khác."
                actions={
                    <button type="button" onClick={() => { setCreating(true); setCreationError(''); }} className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-xs font-black text-white hover:bg-orange-400">
                        <FilePlus2 className="h-4 w-4" /> Tạo bản nháp
                    </button>
                }
            />

            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
                <div className="grid gap-3 md:grid-cols-[1fr_180px_160px_160px]">
                    <label className="relative">
                        <Search className="absolute left-3 top-3 h-4 w-4 text-zinc-500" />
                        <input aria-label="Tìm mẫu thông báo" value={filters.query} onChange={event => setFilters(current => ({ ...current, query: event.target.value }))} placeholder="Tìm theo mã hoặc tên mẫu" className="w-full rounded-xl border border-zinc-700 bg-zinc-950 py-2.5 pl-10 pr-3 text-sm text-white outline-none focus:border-orange-400" />
                    </label>
                    <select aria-label="Lọc theo kênh gửi" value={filters.channel} onChange={event => setFilters(current => ({ ...current, channel: event.target.value }))} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-200">
                        <option value="">Tất cả kênh</option>
                        {['EMAIL', 'IN_APP', 'WEB_PUSH', 'SMS'].map(value => <option key={value} value={value}>{getNotificationChannelLabel(value)}</option>)}
                    </select>
                    <select aria-label="Lọc theo ngôn ngữ" value={filters.locale} onChange={event => setFilters(current => ({ ...current, locale: event.target.value }))} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-200">
                        <option value="">Tất cả ngôn ngữ</option>
                        {locales.map(value => <option key={value}>{value}</option>)}
                    </select>
                    <select aria-label="Lọc theo trạng thái lưu trữ" value={filters.archived} onChange={event => setFilters(current => ({ ...current, archived: event.target.value }))} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-200">
                        <option value="">Đã xuất bản và lưu trữ</option>
                        <option value="false">Chỉ đã xuất bản</option>
                        <option value="true">Chỉ đã lưu trữ</option>
                    </select>
                </div>
            </section>

            {error && <ErrorState message={error} onRetry={load} />}
            {!error && loading && <LoadingState label="Đang đọc danh sách mẫu từ Git…" />}
            {!error && !loading && templates.length === 0 && (
                <EmptyState title="Không có mẫu phù hợp" description="Hãy thay đổi bộ lọc hoặc tạo bản nháp đầu tiên. Nội dung mẫu sẽ chỉ được lưu trong kho Git nội bộ." />
            )}
            {!error && !loading && templates.length > 0 && (
                <div className="overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/50">
                    <div className="hidden grid-cols-[1.4fr_0.65fr_0.55fr_0.45fr_0.7fr_44px] gap-4 border-b border-zinc-800 px-5 py-3 text-[10px] font-black uppercase tracking-wider text-zinc-500 lg:grid">
                        <span>Mẫu thông báo</span><span>Kênh gửi</span><span>Ngôn ngữ</span><span>Trạng thái</span><span>Phiên bản Git</span><span />
                    </div>
                    {templates.map(item => (
                        <button key={`${item.templateKey}-${item.channel}-${item.locale}`} type="button" onClick={() => navigate(`/admin/notification-templates/${item.templateKey}?channel=${item.channel}&locale=${item.locale}`)} className="grid w-full gap-3 border-b border-zinc-800/70 px-5 py-5 text-left transition hover:bg-zinc-800/40 last:border-0 lg:grid-cols-[1.4fr_0.65fr_0.55fr_0.45fr_0.7fr_44px] lg:items-center lg:gap-4">
                            <div className="min-w-0">
                                <p className="truncate text-sm font-black text-white">{item.displayName}</p>
                                <p className="mt-1 truncate font-mono text-[11px] text-orange-300">{item.templateKey}</p>
                            </div>
                            <span className="text-xs font-bold text-zinc-300">{getNotificationChannelLabel(item.channel)}</span>
                            <span className="font-mono text-xs text-zinc-400">{item.locale}</span>
                            <StatusPill value={item.status} />
                            <div>
                                <p className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-300"><GitCommit className="h-3.5 w-3.5" /> {shortSha(item.commitSha)}</p>
                                <p className="mt-1 text-[10px] text-zinc-600">{item.publishedVersion || 'Chưa gắn phiên bản'} · {formatDateTime(item.committedAt)}</p>
                            </div>
                            <ArrowRight className="h-4 w-4 text-zinc-600" />
                        </button>
                    ))}
                </div>
            )}

            {creating && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
                    <form onSubmit={createDraft} className="w-full max-w-xl rounded-3xl border border-zinc-700 bg-zinc-900 p-6 shadow-2xl">
                        <div className="flex items-start justify-between">
                            <div>
                                <p className="text-xs font-black uppercase tracking-widest text-orange-400">Nhánh Git mới</p>
                                <h2 className="mt-2 text-xl font-black text-white">Tạo bản nháp mẫu thông báo</h2>
                            </div>
                            <button type="button" aria-label="Đóng" onClick={() => setCreating(false)} className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-800 hover:text-white"><X className="h-4 w-4" /></button>
                        </div>
                        {creationError && <div className="mt-4 rounded-xl border border-red-400/20 bg-red-400/5 px-4 py-3 text-xs leading-5 text-red-200">{creationError}</div>}
                        <div className="mt-6 grid gap-4 sm:grid-cols-2">
                            <label className="sm:col-span-2 text-xs font-bold text-zinc-400">Mã mẫu
                                <input required pattern="[A-Za-z0-9_]{3,100}" value={draft.templateKey} onChange={event => setDraft(current => ({ ...current, templateKey: event.target.value.toUpperCase() }))} placeholder="TICKET_PURCHASED" className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-3 font-mono text-sm text-white outline-none focus:border-orange-400" />
                            </label>
                            <label className="sm:col-span-2 text-xs font-bold text-zinc-400">Tên hiển thị
                                <input required value={draft.content.displayName} onChange={event => setDraft(current => ({ ...current, content: { ...current.content, displayName: event.target.value } }))} className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-3 text-sm text-white outline-none focus:border-orange-400" />
                            </label>
                            <label className="text-xs font-bold text-zinc-400">Kênh gửi
                                <select value={draft.content.channel} onChange={event => setDraft(current => ({ ...current, content: { ...current.content, channel: event.target.value } }))} className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-3 text-sm text-white">
                                    {['EMAIL', 'IN_APP', 'WEB_PUSH', 'SMS'].map(value => <option key={value} value={value}>{getNotificationChannelLabel(value)}</option>)}
                                </select>
                            </label>
                            <label className="text-xs font-bold text-zinc-400">Mã ngôn ngữ
                                <input required pattern="[a-z]{2}-[A-Z]{2}" value={draft.content.locale} onChange={event => setDraft(current => ({ ...current, content: { ...current.content, locale: event.target.value } }))} className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-3 font-mono text-sm text-white" />
                            </label>
                        </div>
                        <p className="mt-4 flex items-center gap-2 text-xs text-zinc-500"><Archive className="h-4 w-4" /> Bản nháp mới có nội dung trống và chỉ được lưu vào kho Git sau khi bạn lưu.</p>
                        <div className="mt-6 flex justify-end gap-3">
                            <button type="button" onClick={() => setCreating(false)} className="rounded-xl border border-zinc-700 px-4 py-2.5 text-xs font-bold text-zinc-300">Hủy</button>
                            <button disabled={submitting} className="rounded-xl bg-orange-500 px-4 py-2.5 text-xs font-black text-white disabled:opacity-50">{submitting ? 'Đang tạo…' : 'Tạo bản nháp'}</button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
