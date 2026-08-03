import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronLeft, Code2, GitCommit, History, Maximize2, Monitor, Save, Send, Smartphone, UploadCloud } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { notificationAdminService } from '../services/notificationAdminService';
import { ErrorState, LoadingState, PageHeading, StatusPill, formatDateTime, shortSha } from '../components/NotificationAdminUi';
import {
    getNotificationCategoryLabel,
    getNotificationChannelLabel,
    getNotificationErrorCode,
    getNotificationErrorMessage,
    translateValidationMessage,
} from '../../shared/notificationPresentation';

const stringify = value => JSON.stringify(value || {}, null, 2);
const contentFrom = document => ({
    displayName: document.displayName || '',
    description: document.description || '',
    category: document.category || 'TRANSACTIONAL',
    channel: document.channel || 'EMAIL',
    locale: document.locale || 'vi-VN',
    variablesSchema: document.variablesSchema || {},
    sampleData: document.sampleData || {},
    subject: document.subject || '',
    htmlContent: document.htmlContent || '',
    textContent: document.textContent || '',
});

export default function NotificationTemplateEditorPage() {
    const { templateKey } = useParams();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const channel = searchParams.get('channel') || 'EMAIL';
    const locale = searchParams.get('locale') || 'vi-VN';
    const draftId = searchParams.get('draftId');
    const [draftMeta, setDraftMeta] = useState(null);
    const [form, setForm] = useState(null);
    const [schemaText, setSchemaText] = useState('{}');
    const [sampleText, setSampleText] = useState('{}');
    const [versions, setVersions] = useState([]);
    const [validation, setValidation] = useState(null);
    const [preview, setPreview] = useState(null);
    const [previewMode, setPreviewMode] = useState('desktop');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [dirty, setDirty] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [conflict, setConflict] = useState(false);
    const [diff, setDiff] = useState(null);
    const [diffSelection, setDiffSelection] = useState({ from: '', to: '' });
    const [fullScreen, setFullScreen] = useState(false);
    const [testDestination, setTestDestination] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const source = draftId
                ? await notificationAdminService.draft(templateKey, draftId)
                : { document: await notificationAdminService.published(templateKey, channel, locale) };
            const document = source.document;
            setDraftMeta(draftId ? source : null);
            setForm(contentFrom(document));
            setSchemaText(stringify(document.variablesSchema));
            setSampleText(stringify(document.sampleData));
            const history = await notificationAdminService.versions(
                templateKey, document.channel || channel, document.locale || locale);
            setVersions(history || []);
            setDirty(false);
            setConflict(false);
        } catch (requestError) {
            setError(getNotificationErrorMessage(
                requestError,
                'Không thể đọc mẫu thông báo từ Git. Vui lòng thử lại sau.',
            ));
        } finally {
            setLoading(false);
        }
    }, [channel, draftId, locale, templateKey]);

    useEffect(() => {
        const timer = setTimeout(load, 0);
        return () => clearTimeout(timer);
    }, [load]);
    useEffect(() => {
        const protect = event => {
            if (!dirty) return;
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', protect);
        return () => window.removeEventListener('beforeunload', protect);
    }, [dirty]);

    const parsedContent = () => ({
        ...form,
        variablesSchema: JSON.parse(schemaText),
        sampleData: JSON.parse(sampleText),
    });

    const change = (field, value) => {
        setForm(current => ({ ...current, [field]: value }));
        setDirty(true);
        setNotice('');
    };

    const save = async () => {
        setSaving(true);
        setError('');
        setNotice('');
        setConflict(false);
        try {
            const content = parsedContent();
            const saved = draftMeta
                ? await notificationAdminService.updateDraft(
                    templateKey, draftMeta.draftId, draftMeta.commitSha, `Cập nhật ${templateKey}`, content)
                : await notificationAdminService.createDraft(templateKey, content);
            setDraftMeta(saved);
            setSearchParams({ draftId: saved.draftId, channel: content.channel, locale: content.locale }, { replace: true });
            setDirty(false);
            setNotice(`Đã lưu bản nháp tại mã Git ${shortSha(saved.commitSha)}.`);
            return saved;
        } catch (requestError) {
            if (requestError?.status === 409 || getNotificationErrorCode(requestError) === 'TEMPLATE_CONFLICT') {
                setConflict(true);
            }
            setError(getNotificationErrorMessage(
                requestError,
                'Không thể lưu bản nháp. Vui lòng kiểm tra nội dung và thử lại.',
            ));
            return null;
        } finally {
            setSaving(false);
        }
    };

    const validate = async () => {
        setError('');
        setNotice('');
        const mustSave = dirty || !draftMeta;
        const saved = mustSave ? await save() : null;
        if (mustSave && !saved) return;
        const currentDraft = saved || draftMeta;
        if (!currentDraft) return;
        try {
            const result = await notificationAdminService.validate(templateKey, currentDraft.draftId);
            setValidation(result);
            if (result.valid) {
                setNotice('Mẫu đã vượt qua bước kiểm tra và sẵn sàng để xem trước.');
            } else {
                setError('Mẫu còn lỗi cần sửa trước khi xuất bản. Xem chi tiết ở phần “Kết quả kiểm tra”.');
            }
        } catch (requestError) {
            setError(getNotificationErrorMessage(
                requestError,
                'Không thể kiểm tra bản nháp. Vui lòng thử lại.',
            ));
        }
    };

    const renderPreview = async () => {
        setError('');
        if (!draftMeta || dirty) {
            setError('Vui lòng lưu các thay đổi trước khi tạo bản xem trước.');
            return;
        }
        try {
            const result = await notificationAdminService.preview(
                templateKey, draftMeta.draftId, JSON.parse(sampleText));
            setValidation(result.validation);
            setPreview(result.rendered);
            if (!result.validation?.valid) {
                setError('Chưa thể tạo bản xem trước vì mẫu còn lỗi. Xem chi tiết ở phần “Kết quả kiểm tra”.');
            }
        } catch (requestError) {
            setError(getNotificationErrorMessage(
                requestError,
                'Không thể tạo bản xem trước. Vui lòng kiểm tra dữ liệu mẫu và thử lại.',
            ));
        }
    };

    const publish = async () => {
        setError('');
        setNotice('');
        if (!draftMeta || dirty) {
            setError('Vui lòng lưu các thay đổi trước khi xuất bản.');
            return;
        }
        if (!window.confirm('Xuất bản bản nháp đã kiểm tra lên nhánh được bảo vệ?')) return;
        setSaving(true);
        try {
            const result = await notificationAdminService.publish(
                templateKey, draftMeta.draftId, draftMeta.commitSha);
            setNotice(`Đã xuất bản phiên bản ${result.version} tại mã Git ${shortSha(result.commitSha)}.`);
            navigate(`/admin/notification-templates/${templateKey}?channel=${result.channel}&locale=${result.locale}`, { replace: true });
        } catch (requestError) {
            setConflict(requestError?.status === 409);
            setError(getNotificationErrorMessage(
                requestError,
                'Không thể xuất bản mẫu. Vui lòng kiểm tra kết quả kiểm tra và thử lại.',
            ));
        } finally {
            setSaving(false);
        }
    };

    const compare = async () => {
        setError('');
        if (!diffSelection.from || !diffSelection.to) {
            setError('Vui lòng chọn đủ phiên bản bắt đầu và phiên bản kết thúc để so sánh.');
            return;
        }
        try {
            setDiff(await notificationAdminService.diff(
                templateKey, diffSelection.from, diffSelection.to, form.channel, form.locale));
        } catch (requestError) {
            setError(getNotificationErrorMessage(
                requestError,
                'Không thể so sánh hai phiên bản đã chọn. Vui lòng thử lại.',
            ));
        }
    };

    const rollback = async version => {
        setError('');
        setNotice('');
        if (!window.confirm(`Khôi phục nội dung từ phiên bản ${version}? Hệ thống sẽ tạo một phiên bản mới và không xóa lịch sử Git.`)) return;
        try {
            const result = await notificationAdminService.rollback(
                templateKey, form.channel, form.locale, version);
            setNotice(`Đã khôi phục và xuất bản thành phiên bản mới ${result.version}.`);
            await load();
        } catch (requestError) {
            setError(getNotificationErrorMessage(
                requestError,
                'Không thể khôi phục phiên bản đã chọn. Vui lòng thử lại.',
            ));
        }
    };

    const testSend = async () => {
        setError('');
        setNotice('');
        if (!testDestination.trim()) {
            setError('Vui lòng nhập địa chỉ nhận thử trước khi gửi.');
            return;
        }
        try {
            const destination = testDestination.trim();
            const recipient = form.channel === 'EMAIL'
                ? { email: destination }
                : form.channel === 'SMS'
                    ? { phone: destination }
                    : { userPublicId: destination, webPushSubscription: destination };
            const accepted = await notificationAdminService.testSend(templateKey, {
                idempotencyKey: `admin-test-${crypto.randomUUID()}`,
                sourceService: 'admin-portal',
                eventType: 'ADMIN_TEST_SEND',
                templateKey,
                locale: form.locale,
                category: form.category,
                priority: 'NORMAL',
                test: true,
                recipient,
                channels: [form.channel],
                payload: JSON.parse(sampleText),
            });
            setNotice(`Hệ thống đã tiếp nhận yêu cầu gửi thử. Mã theo dõi: ${accepted.publicId}.`);
        } catch (requestError) {
            setError(getNotificationErrorMessage(
                requestError,
                'Không thể gửi thông báo thử. Vui lòng kiểm tra địa chỉ nhận và mẫu đã xuất bản.',
            ));
        }
    };

    const previewWidth = previewMode === 'mobile' ? 'max-w-[390px]' : 'max-w-[900px]';

    if (loading) return <LoadingState label="Đang mở không gian chỉnh sửa mẫu trên Git…" />;
    if (!form) return <ErrorState message={error} onRetry={load} />;

    return (
        <div className={`${fullScreen ? 'fixed inset-0 z-50 overflow-y-auto bg-zinc-950 p-4 sm:p-6' : 'mx-auto max-w-[1600px] pb-12'} space-y-6`}>
            <Link to="/admin/notification-templates" className="inline-flex items-center gap-2 text-xs font-bold text-zinc-500 hover:text-white">
                <ChevronLeft className="h-4 w-4" /> Quay lại danh sách mẫu
            </Link>
            <PageHeading
                eyebrow={draftMeta ? 'Không gian chỉnh sửa bản nháp' : 'Mẫu đã xuất bản'}
                title={form.displayName || templateKey}
                description={`${templateKey} · ${form.channel} · ${form.locale}`}
                actions={
                    <>
                        <button type="button" onClick={() => setFullScreen(value => !value)} className="rounded-xl border border-zinc-700 p-2.5 text-zinc-300 hover:border-zinc-500" aria-label="Bật hoặc tắt toàn màn hình"><Maximize2 className="h-4 w-4" /></button>
                        <button type="button" onClick={save} disabled={saving} className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-xs font-black text-white disabled:opacity-50"><Save className="h-4 w-4" /> {draftMeta ? 'Lưu bản nháp' : 'Tạo bản nháp'}</button>
                        <button type="button" onClick={publish} disabled={!draftMeta || dirty || saving} className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-xs font-black text-white disabled:cursor-not-allowed disabled:opacity-40"><UploadCloud className="h-4 w-4" /> Xuất bản</button>
                    </>
                }
            />

            {dirty && <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-xs font-bold text-amber-200">Có thay đổi chưa lưu — chức năng xem trước và xuất bản chỉ dùng bản nháp đã lưu gần nhất.</div>}
            {conflict && <div className="flex items-start gap-3 rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-100"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>Một quản trị viên khác vừa cập nhật bản nháp hoặc mẫu gốc. Hãy tải lại trang để lấy phiên bản mới nhất; hệ thống chưa ghi đè thay đổi của bạn.</span></div>}
            {error && <div className="rounded-xl border border-red-400/20 bg-red-400/5 px-4 py-3 text-sm text-red-200">{error}</div>}
            {notice && <div className="flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-4 py-3 text-sm text-emerald-200"><CheckCircle2 className="h-4 w-4" /> {notice}</div>}

            <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
                <section className="space-y-5 rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5">
                    <div className="grid gap-4 md:grid-cols-2">
                        <Field label="Tên hiển thị" value={form.displayName} onChange={value => change('displayName', value)} />
                        <Field label="Mô tả" value={form.description} onChange={value => change('description', value)} />
                        <SelectField label="Loại thông báo" value={form.category} options={['TRANSACTIONAL', 'SECURITY', 'MARKETING', 'OPERATIONAL']} getOptionLabel={getNotificationCategoryLabel} onChange={value => change('category', value)} />
                        <div className="grid grid-cols-2 gap-3">
                            <SelectField label="Kênh gửi" value={form.channel} options={['EMAIL', 'IN_APP', 'WEB_PUSH', 'SMS']} getOptionLabel={getNotificationChannelLabel} onChange={value => change('channel', value)} />
                            <Field label="Mã ngôn ngữ" value={form.locale} onChange={value => change('locale', value)} mono />
                        </div>
                    </div>
                    <Editor label="Tiêu đề" value={form.subject} onChange={value => change('subject', value)} rows={3} />
                    <Editor label="Nội dung HTML" value={form.htmlContent} onChange={value => change('htmlContent', value)} rows={15} />
                    <Editor label="Nội dung văn bản thuần" value={form.textContent} onChange={value => change('textContent', value)} rows={10} />
                    <div className="grid gap-4 lg:grid-cols-2">
                        <Editor label="Lược đồ biến (JSON)" value={schemaText} onChange={value => { setSchemaText(value); setDirty(true); }} rows={13} />
                        <Editor label="Dữ liệu mẫu (JSON)" value={sampleText} onChange={value => { setSampleText(value); setDirty(true); }} rows={13} />
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={validate} className="rounded-xl border border-zinc-700 px-4 py-2.5 text-xs font-black text-zinc-200">Kiểm tra bản nháp</button>
                        <button type="button" onClick={renderPreview} className="rounded-xl border border-zinc-700 px-4 py-2.5 text-xs font-black text-zinc-200">Tạo bản xem trước</button>
                    </div>
                    {validation && (
                        <div className={`rounded-2xl border p-4 ${validation.valid ? 'border-emerald-400/20 bg-emerald-400/5' : 'border-red-400/20 bg-red-400/5'}`}>
                            <div className="flex items-center justify-between"><p className="text-sm font-black text-white">Kết quả kiểm tra</p><StatusPill value={validation.valid ? 'VALID' : 'INVALID'} /></div>
                            {[...(validation.errors || []), ...(validation.warnings || [])].map((message, index) => <p key={`${message}-${index}`} className="mt-2 text-xs text-zinc-300">• {translateValidationMessage(message)}</p>)}
                        </div>
                    )}
                </section>

                <div className="space-y-5">
                    <section className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div><p className="text-xs font-black uppercase tracking-widest text-zinc-500">Xem trước an toàn</p><h2 className="mt-1 text-lg font-black text-white">Nội dung sau khi điền dữ liệu</h2></div>
                            <div className="flex rounded-xl border border-zinc-700 bg-zinc-950 p-1">
                                <PreviewButton active={previewMode === 'desktop'} onClick={() => setPreviewMode('desktop')} icon={Monitor}>Máy tính</PreviewButton>
                                <PreviewButton active={previewMode === 'mobile'} onClick={() => setPreviewMode('mobile')} icon={Smartphone}>Điện thoại</PreviewButton>
                                <PreviewButton active={previewMode === 'text'} onClick={() => setPreviewMode('text')} icon={Code2}>Văn bản</PreviewButton>
                            </div>
                        </div>
                        <div className="mt-5 min-h-[420px] rounded-2xl bg-zinc-950 p-3">
                            {!preview ? <div className="flex min-h-[390px] items-center justify-center text-center text-sm text-zinc-600">Lưu bản nháp rồi tạo bản xem trước để kiểm tra nội dung an toàn.</div>
                                : previewMode === 'text'
                                    ? <pre className="whitespace-pre-wrap p-4 font-mono text-xs leading-6 text-zinc-200">{preview.textContent}</pre>
                                    : <div className={`mx-auto overflow-hidden rounded-xl bg-white transition-all ${previewWidth}`}><iframe title="Bản xem trước thông báo đã được làm sạch" sandbox="" srcDoc={preview.htmlContent} className="h-[560px] w-full border-0" /></div>}
                        </div>
                    </section>

                    <section className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5">
                        <p className="text-xs font-black uppercase tracking-widest text-zinc-500">Gửi thử</p>
                        <div className="mt-4 flex gap-2">
                            <input aria-label="Địa chỉ nhận thông báo thử" value={testDestination} onChange={event => setTestDestination(event.target.value)} placeholder={form.channel === 'EMAIL' ? 'qa@example.com' : 'Nhập địa chỉ nhận thử'} className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white outline-none focus:border-orange-400" />
                            <button type="button" onClick={testSend} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-black text-zinc-950"><Send className="h-4 w-4" /> Gửi</button>
                        </div>
                        <p className="mt-2 text-[11px] leading-5 text-zinc-500">Yêu cầu gửi thử được đánh dấu riêng và sử dụng phiên bản đã xuất bản gần nhất.</p>
                    </section>

                    <section className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5">
                        <div className="flex items-center gap-2"><History className="h-4 w-4 text-orange-400" /><h2 className="text-sm font-black text-white">Lịch sử phiên bản</h2></div>
                        <div className="mt-4 grid grid-cols-2 gap-2">
                            <select aria-label="Từ phiên bản" value={diffSelection.from} onChange={event => setDiffSelection(current => ({ ...current, from: event.target.value }))} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"><option value="">Từ phiên bản…</option>{versions.map(item => <option key={item.version}>{item.version}</option>)}</select>
                            <select aria-label="Đến phiên bản" value={diffSelection.to} onChange={event => setDiffSelection(current => ({ ...current, to: event.target.value }))} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"><option value="">Đến phiên bản…</option>{versions.map(item => <option key={item.version}>{item.version}</option>)}</select>
                        </div>
                        <button type="button" onClick={compare} className="mt-2 w-full rounded-xl border border-zinc-700 py-2 text-xs font-bold text-zinc-300">So sánh phiên bản</button>
                        <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
                            {versions.map(item => (
                                <div key={item.version} className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                                    <div className="flex items-center justify-between"><span className="font-mono text-xs font-black text-orange-300">{item.version}</span><button type="button" onClick={() => rollback(item.version)} className="text-[10px] font-bold text-zinc-500 hover:text-white">Khôi phục</button></div>
                                    <p className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] text-zinc-500"><GitCommit className="h-3 w-3" /> {shortSha(item.commitSha)}</p>
                                    <p className="mt-1 text-[10px] text-zinc-600">{item.author} · {formatDateTime(item.committedAt)}</p>
                                </div>
                            ))}
                        </div>
                    </section>
                </div>
            </div>

            {diff && (
                <section className="rounded-3xl border border-zinc-800 bg-zinc-900 p-5">
                    <h2 className="text-lg font-black text-white">So sánh nội dung hai phiên bản</h2>
                    <div className="mt-4 grid gap-4 lg:grid-cols-2">
                        <DiffPane label={diffSelection.from} document={diff.from} />
                        <DiffPane label={diffSelection.to} document={diff.to} />
                    </div>
                </section>
            )}
        </div>
    );
}

function Field({ label, value, onChange, mono }) {
    return <label className="text-xs font-bold text-zinc-400">{label}<input value={value} onChange={event => onChange(event.target.value)} className={`mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white outline-none focus:border-orange-400 ${mono ? 'font-mono' : ''}`} /></label>;
}
function SelectField({ label, value, options, onChange, getOptionLabel = option => option }) {
    return <label className="text-xs font-bold text-zinc-400">{label}<select value={value} onChange={event => onChange(event.target.value)} className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white">{options.map(option => <option key={option} value={option}>{getOptionLabel(option)}</option>)}</select></label>;
}
function Editor({ label, value, onChange, rows }) {
    return <label className="block text-xs font-bold text-zinc-400">{label}<textarea spellCheck="false" value={value} onChange={event => onChange(event.target.value)} rows={rows} className="mt-2 w-full resize-y rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 font-mono text-xs leading-6 text-zinc-200 outline-none focus:border-orange-400" /></label>;
}
function PreviewButton({ active, onClick, icon: Icon, children }) {
    return <button type="button" onClick={onClick} className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px] font-black ${active ? 'bg-zinc-800 text-white' : 'text-zinc-500'}`}><Icon className="h-3.5 w-3.5" />{children}</button>;
}
function DiffPane({ label, document }) {
    return <div className="min-w-0 rounded-2xl border border-zinc-800 bg-zinc-950 p-4"><p className="font-mono text-xs font-black text-orange-300">{label}</p><pre className="mt-3 max-h-[500px] overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-5 text-zinc-300">{JSON.stringify(document, null, 2)}</pre></div>;
}
