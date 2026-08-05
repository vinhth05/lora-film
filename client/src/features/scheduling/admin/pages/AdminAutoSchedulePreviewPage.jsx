import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Copy,
  Eye,
  ExternalLink,
  Info,
  Loader2,
  MapPin,
  RefreshCw,
  Save,
  X,
} from 'lucide-react';
import AutoScheduleCandidateDrawer from '@/features/scheduling/admin/components/AutoScheduleCandidateDrawer';
import AutoScheduleTimeline from '@/features/scheduling/admin/components/AutoScheduleTimeline';
import useAutoSchedulePreview from '@/features/scheduling/admin/hooks/useAutoSchedulePreview';
import {
  CANDIDATE_PAGE_SIZES,
  CANDIDATE_VIEWS,
  getDefaultCandidateView,
  getCandidateMetrics,
  getMovieDistribution,
  getMovieDistributionSummary,
  paginateCandidates,
} from '@/features/scheduling/admin/utils/autoSchedulePreviewCandidates';
import {
  compareServiceDateKeys,
  formatCinemaDateTime,
  formatPreviewDateRange,
  formatServiceDateKey,
  resolveCinemaTimezone,
  UNKNOWN_SERVICE_DATE_KEY,
} from '@/features/scheduling/admin/utils/autoSchedulePreviewDateTime';
import {
  buildSelectedItemsIndex,
  findSelectionBlock,
  SELECTION_BLOCK_TYPES,
} from '@/features/scheduling/admin/utils/autoSchedulePreviewSelection';
import {
  buildCandidateViewModels,
  getDefaultActiveServiceDate,
  getPrimaryTimelineCandidates,
  getRelevantAuditoriums,
  sortCandidateViewModels,
  TIMELINE_ZOOM_MODES,
} from '@/features/scheduling/admin/utils/autoSchedulePreviewViewModel';
import {
  getCandidateValidationPresentation,
  getPreviewShortCode,
  getPreviewStatusPresentation,
  getScoreBreakdownRows,
  getShowtimeStatusPresentation,
} from '@/features/scheduling/admin/utils/schedulingPresentation';

const CANDIDATE_VIEW_LABELS = {
  [CANDIDATE_VIEWS.RECOMMENDED]: 'Đề xuất',
  [CANDIDATE_VIEWS.UNSELECTED_VALID]: 'Hợp lệ chưa chọn',
  [CANDIDATE_VIEWS.ISSUES]: 'Không hợp lệ / xung đột',
  [CANDIDATE_VIEWS.ALL]: 'Tất cả đề xuất',
  [CANDIDATE_VIEWS.CREATED]: 'Suất chiếu đã tạo',
};

const LIFECYCLE_TONE_CLASSES = {
  GENERATING: 'border-blue-500/30 bg-blue-500/10 text-blue-300',
  PREVIEWED: 'border-green-500/30 bg-green-500/10 text-green-300',
  APPLYING: 'border-blue-500/30 bg-blue-500/10 text-blue-300',
  APPLIED: 'border-green-500/30 bg-green-500/10 text-green-300',
  FAILED: 'border-red-500/30 bg-red-500/10 text-red-300',
  EXPIRED: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  CANCELLED: 'border-zinc-700 bg-zinc-800/70 text-zinc-300',
};

const getViewModelsForTab = (viewModels, view) => {
  switch (view) {
    case CANDIDATE_VIEWS.RECOMMENDED:
      return viewModels.filter(candidate => candidate.selected);
    case CANDIDATE_VIEWS.UNSELECTED_VALID:
      return viewModels.filter(candidate => (
        candidate.validationStatus === 'VALID'
        && !candidate.selected
      ));
    case CANDIDATE_VIEWS.ISSUES:
      return viewModels.filter(candidate => (
        candidate.validationStatus !== 'VALID'
        || candidate.applyStatus === 'CONFLICT'
        || candidate.applyStatus === 'FAILED'
      ));
    case CANDIDATE_VIEWS.CREATED:
      return viewModels.filter(candidate => candidate.applyStatus === 'CREATED');
    default:
      return viewModels;
  }
};

const getEmptyStateMessage = view => {
  if (view === CANDIDATE_VIEWS.RECOMMENDED) return 'Không có suất được đề xuất trong bộ lọc hiện tại.';
  if (view === CANDIDATE_VIEWS.UNSELECTED_VALID) return 'Không có suất hợp lệ nào đang chờ chọn.';
  if (view === CANDIDATE_VIEWS.ISSUES) return 'Không có suất lỗi hoặc trùng lịch.';
  if (view === CANDIDATE_VIEWS.CREATED) return 'Không có suất chiếu nào được tạo từ bản lịch này.';
  return 'Không có suất đề xuất phù hợp với bộ lọc hiện tại.';
};

const getStatusTone = candidate => {
  if (candidate.applyStatus === 'CREATED') return 'border-green-500/30 bg-green-500/10 text-green-300';
  if (candidate.applyStatus === 'CONFLICT' || candidate.applyStatus === 'FAILED') return 'border-red-500/30 bg-red-500/10 text-red-300';
  if (candidate.validationStatus !== 'VALID') return 'border-red-500/30 bg-red-500/10 text-red-300';
  if (candidate.applyStatus === 'SKIPPED') return 'border-zinc-700 bg-zinc-800 text-zinc-300';
  return 'border-blue-500/30 bg-blue-500/10 text-blue-300';
};

const AdminAutoSchedulePreviewPage = () => {
  const { id } = useParams();
  const { triggerToast } = useOutletContext() || {};
  const navigate = useNavigate();

  const handleSuccess = result => {
    navigate(`/admin/showtimes?source=AUTO&batchId=${encodeURIComponent(id)}`, {
      state: {
        message: `Đã tạo ${result?.createdShowtimeCount ?? 0} suất chiếu; ${result?.skippedItemCount ?? 0} đề xuất không được chọn.`,
      },
    });
  };

  const {
    preview,
    items,
    selectedItemIds,
    isLoading,
    isRefreshing,
    isSnapshotUpdating,
    loadingProgress,
    snapshotError,
    pricingPreflight,
    capabilities,
    isApplying,
    handleToggleSelection,
    handleApply,
    fetchPreview,
  } = useAutoSchedulePreview(id, { triggerToast, onSuccess: handleSuccess });

  const [filterAuditorium, setFilterAuditorium] = useState('');
  const [filterMovie, setFilterMovie] = useState('');
  const [filterReason, setFilterReason] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [candidatePage, setCandidatePage] = useState(1);
  const [candidatePageSize, setCandidatePageSize] = useState(50);
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [candidateViewChoice, setCandidateViewChoice] = useState({ key: null, view: null });
  const [activeDateChoice, setActiveDateChoice] = useState({ key: null, date: null });
  const [diagnosticChoice, setDiagnosticChoice] = useState({ key: null, id: null });
  const [drawerCandidateId, setDrawerCandidateId] = useState(null);
  const [drawerReturnFocusElement, setDrawerReturnFocusElement] = useState(null);
  const [zoomMode, setZoomMode] = useState(TIMELINE_ZOOM_MODES.FIT);
  const [timelineOpen, setTimelineOpen] = useState(false);

  const lifecycleKey = `${preview?.previewPublicId || id}:${capabilities?.effectiveStatus || 'UNKNOWN'}`;
  const previewKey = preview?.previewPublicId || id;
  const defaultCandidateView = getDefaultCandidateView(capabilities);
  const candidateView = candidateViewChoice.key === lifecycleKey
    ? candidateViewChoice.view
    : defaultCandidateView;
  const timezoneResolution = useMemo(
    () => resolveCinemaTimezone(preview?.timezoneSnapshot),
    [preview?.timezoneSnapshot],
  );
  const effectiveTimezone = timezoneResolution.timezone;
  const viewModels = useMemo(() => buildCandidateViewModels(items, {
    selectedItemIds,
    timezone: effectiveTimezone,
  }), [effectiveTimezone, items, selectedItemIds]);
  const sortedViewModels = useMemo(() => sortCandidateViewModels(viewModels), [viewModels]);
  const movieDistribution = useMemo(
    () => getMovieDistribution(viewModels),
    [viewModels],
  );
  const movieDistributionSummary = useMemo(
    () => getMovieDistributionSummary(movieDistribution),
    [movieDistribution],
  );
  const candidateById = useMemo(
    () => new Map(viewModels.map(candidate => [candidate.id, candidate])),
    [viewModels],
  );
  const serviceDates = useMemo(() => Array.from(new Set(
    viewModels
      .map(candidate => candidate.serviceDate)
      .filter(date => date !== UNKNOWN_SERVICE_DATE_KEY),
  )).sort(compareServiceDateKeys), [viewModels]);
  const defaultActiveDate = useMemo(
    () => getDefaultActiveServiceDate(viewModels),
    [viewModels],
  );
  const requestedActiveDate = activeDateChoice.key === previewKey ? activeDateChoice.date : null;
  const activeServiceDate = serviceDates.includes(requestedActiveDate)
    ? requestedActiveDate
    : defaultActiveDate;
  const diagnosticCandidate = diagnosticChoice.key === previewKey
    ? candidateById.get(diagnosticChoice.id) || null
    : null;
  const timelineCandidates = useMemo(() => getPrimaryTimelineCandidates(
    viewModels,
    activeServiceDate,
    diagnosticCandidate,
  ), [activeServiceDate, diagnosticCandidate, viewModels]);
  const relevantAuditoriums = useMemo(
    () => getRelevantAuditoriums(viewModels, activeServiceDate),
    [activeServiceDate, viewModels],
  );
  const selectedItemsIndex = useMemo(
    () => buildSelectedItemsIndex(items, selectedItemIds),
    [items, selectedItemIds],
  );
  const diagnosticConflict = useMemo(() => {
    if (!diagnosticCandidate) return null;
    const block = findSelectionBlock(diagnosticCandidate.raw, selectedItemsIndex);
    return block?.type === SELECTION_BLOCK_TYPES.OCCUPANCY_OVERLAP ? block : null;
  }, [diagnosticCandidate, selectedItemsIndex]);

  const candidateMetrics = useMemo(
    () => getCandidateMetrics(items, selectedItemIds),
    [items, selectedItemIds],
  );
  const selectedCandidates = useMemo(
    () => items.filter(item => selectedItemIds.has(item.itemPublicId)),
    [items, selectedItemIds],
  );
  const selectedRoomCount = useMemo(() => new Set(
    selectedCandidates.map(item => item.auditoriumPublicId || item.auditoriumName),
  ).size, [selectedCandidates]);
  const selectedIssueCount = useMemo(() => selectedCandidates.filter(item => (
    item.validationStatus === 'REJECTED'
    || item.applyStatus === 'CONFLICT'
    || item.applyStatus === 'FAILED'
  )).length, [selectedCandidates]);
  const viewCounts = useMemo(() => ({
    [CANDIDATE_VIEWS.RECOMMENDED]: candidateMetrics.selectedRecommendations,
    [CANDIDATE_VIEWS.UNSELECTED_VALID]: candidateMetrics.validUnselected,
    [CANDIDATE_VIEWS.ISSUES]: candidateMetrics.issueCandidates,
    [CANDIDATE_VIEWS.ALL]: candidateMetrics.totalGenerated,
    [CANDIDATE_VIEWS.CREATED]: candidateMetrics.createdShowtimes,
  }), [candidateMetrics]);
  const availableCandidateViews = capabilities.effectiveStatus === 'APPLIED'
    ? [CANDIDATE_VIEWS.RECOMMENDED, CANDIDATE_VIEWS.UNSELECTED_VALID, CANDIDATE_VIEWS.ISSUES, CANDIDATE_VIEWS.ALL, CANDIDATE_VIEWS.CREATED]
    : [CANDIDATE_VIEWS.RECOMMENDED, CANDIDATE_VIEWS.UNSELECTED_VALID, CANDIDATE_VIEWS.ISSUES, CANDIDATE_VIEWS.ALL];
  const uniqueAuditoriums = useMemo(() => Array.from(new Set(
    viewModels.map(candidate => candidate.auditoriumName),
  )).sort(), [viewModels]);
  const uniqueMovies = useMemo(() => movieDistribution
    .map(movie => ({ key: movie.movieKey, title: movie.movieTitle }))
    .sort((left, right) => left.title.localeCompare(right.title, 'vi')), [movieDistribution]);
  const uniqueReasons = useMemo(() => Array.from(new Set(
    viewModels.map(candidate => candidate.conciseReason).filter(Boolean),
  )).sort(), [viewModels]);
  const filteredCandidates = useMemo(() => getViewModelsForTab(
    sortedViewModels,
    candidateView,
  ).filter(candidate => {
    if (filterAuditorium && candidate.auditoriumName !== filterAuditorium) return false;
    if (filterMovie && candidate.movieKey !== filterMovie) return false;
    if (filterReason && candidate.conciseReason !== filterReason) return false;
    if (filterDate && candidate.serviceDate !== filterDate) return false;
    return true;
  }), [candidateView, filterAuditorium, filterDate, filterMovie, filterReason, sortedViewModels]);
  const pagination = useMemo(
    () => paginateCandidates(filteredCandidates, candidatePage, candidatePageSize),
    [candidatePage, candidatePageSize, filteredCandidates],
  );
  const drawerBaseCandidate = candidateById.get(drawerCandidateId) || null;
  const drawerCandidate = useMemo(() => drawerBaseCandidate
    ? { ...drawerBaseCandidate, diagnostic: diagnosticCandidate?.id === drawerBaseCandidate.id }
    : null, [diagnosticCandidate?.id, drawerBaseCandidate]);
  const drawerSelectionBlock = useMemo(() => {
    if (!drawerBaseCandidate || drawerBaseCandidate.selected) return null;
    return findSelectionBlock(drawerBaseCandidate.raw, selectedItemsIndex);
  }, [drawerBaseCandidate, selectedItemsIndex]);
  const drawerSelectionBlockedMessage = drawerSelectionBlock?.type === SELECTION_BLOCK_TYPES.OCCUPANCY_OVERLAP
    ? 'Suất đề xuất này bị trùng khoảng sử dụng phòng với một suất đã chọn.'
    : drawerSelectionBlock
      ? 'Ứng viên này thiếu dữ liệu cần thiết để lựa chọn an toàn.'
      : '';

  const openDrawer = useCallback((candidate, triggerElement) => {
    setDrawerReturnFocusElement(triggerElement);
    setDrawerCandidateId(candidate.id);
  }, []);
  const closeDrawer = useCallback(() => setDrawerCandidateId(null), []);

  const selectActiveDate = date => {
    setActiveDateChoice({ key: previewKey, date });
    setDiagnosticChoice({ key: previewKey, id: null });
  };
  const showDiagnosticOnTimeline = candidate => {
    if (!candidate.timelineEligible) return;
    setTimelineOpen(true);
    setDiagnosticChoice({ key: previewKey, id: candidate.id });
    setActiveDateChoice({ key: previewKey, date: candidate.serviceDate });
  };
  const clearDiagnostic = () => setDiagnosticChoice({ key: previewKey, id: null });
  const copyPreviewId = async () => {
    const value = preview?.previewPublicId || id;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      triggerToast?.('Đã sao chép mã kỹ thuật của bản lịch', 'success');
    } catch {
      triggerToast?.('Không thể sao chép mã kỹ thuật của bản lịch', 'error');
    }
  };
  const selectCandidateView = view => {
    setCandidateViewChoice({ key: lifecycleKey, view });
    setCandidatePage(1);
  };
  const resetPageWith = setter => event => {
    setter(event.target.value);
    setCandidatePage(1);
  };
  if (isLoading && !preview) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-zinc-950 p-8 text-zinc-300" role="status">
        <Loader2 className="mb-4 h-8 w-8 animate-spin text-brand-orange" aria-hidden="true" />
        <p className="font-semibold">Đang tải lịch đang soạn…</p>
        {loadingProgress.totalPages > 0 && <p className="mt-2 text-sm text-zinc-500">{loadingProgress.loadedPages}/{loadingProgress.totalPages} trang · {loadingProgress.loadedItems}/{loadingProgress.totalItems} suất đề xuất</p>}
      </div>
    );
  }

  if (!preview) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-zinc-950 p-8 text-center text-zinc-300">
        <AlertTriangle className="mb-4 h-10 w-10 text-red-400" aria-hidden="true" />
        <h1 className="text-xl font-bold text-white">Không thể tải lịch đang soạn</h1>
        <p className="mt-2 max-w-lg text-sm text-zinc-400">{snapshotError?.message || 'Bản lịch không tồn tại hoặc hiện không khả dụng.'}</p>
        <button type="button" onClick={fetchPreview} className="mt-5 rounded-lg bg-brand-orange px-4 py-2 text-sm font-bold text-zinc-950">Thử lại</button>
      </div>
    );
  }

  return (
    <div className="flex min-h-[400px] flex-1 flex-col bg-zinc-950 text-white">
      <header className="flex flex-col gap-4 border-b border-zinc-800 bg-zinc-950 p-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <button type="button" onClick={() => navigate(-1)} aria-label="Quay lại" className="rounded-xl p-2 text-zinc-400 hover:bg-zinc-800 hover:text-white"><ArrowLeft className="h-5 w-5" /></button>
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl font-black tracking-tight md:text-2xl">Kiểm tra lịch đề xuất</h1>
              <span className={`rounded border px-2 py-1 text-[10px] font-black tracking-wider ${LIFECYCLE_TONE_CLASSES[capabilities.effectiveStatus] || LIFECYCLE_TONE_CLASSES.CANCELLED}`}>{getPreviewStatusPresentation(capabilities.effectiveStatus || preview.status).label}</span>
              <span className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10px] font-bold text-zinc-400">Bản lịch tự động</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-4 text-sm text-zinc-400">
              <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" />{preview.cinemaName}</span>
              <span className="flex items-center gap-1.5"><Calendar className="h-4 w-4" />{formatPreviewDateRange(preview.scheduleFrom, preview.scheduleTo)}</span>
              <span>Tạo lúc {formatCinemaDateTime(preview.generatedAt, effectiveTimezone)}</span>
              <span>Mã lịch: <strong className="text-zinc-300">{getPreviewShortCode(preview.previewPublicId || id)}</strong></span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          {capabilities.effectiveStatus === 'APPLIED' && (
            <Link
              to={`/admin/showtimes?source=AUTO&batchId=${encodeURIComponent(preview.previewPublicId || id)}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-violet-500/30 bg-violet-500/10 px-4 py-2.5 text-xs font-black uppercase text-violet-200 hover:bg-violet-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" /> Xem các suất chiếu đã tạo
            </Link>
          )}
          <button type="button" onClick={fetchPreview} disabled={!capabilities.canRefresh} aria-label="Làm mới bản lịch" className="rounded-xl border border-zinc-800 p-2.5 text-zinc-300 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${isSnapshotUpdating ? 'animate-spin' : ''}`} /></button>
          {capabilities.isEditable && (
            <button type="button" onClick={() => setShowApplyModal(true)} disabled={!capabilities.canApply} className="flex items-center gap-2 rounded-xl bg-brand-orange px-5 py-2.5 text-xs font-black text-zinc-950 disabled:opacity-50"><Save className="h-4 w-4" />Tạo {selectedItemIds.size} suất chiếu</button>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1700px] space-y-6 p-5 md:p-8">
        <section className={`rounded-xl border p-4 ${LIFECYCLE_TONE_CLASSES[capabilities.effectiveStatus] || LIFECYCLE_TONE_CLASSES.CANCELLED}`} aria-live="polite">
          <div className="flex gap-3"><Info className="mt-0.5 h-5 w-5 shrink-0" /><div className="min-w-0"><h2 className="font-bold">{getPreviewStatusPresentation(capabilities.effectiveStatus).label}</h2><p className="mt-1 text-sm opacity-90">{capabilities.lifecycleMessage}</p><details className="mt-2 text-xs opacity-80"><summary className="cursor-pointer font-bold">Thông tin kỹ thuật</summary><div className="mt-2 space-y-1 break-all font-mono"><p>Trạng thái: {getPreviewStatusPresentation(capabilities.effectiveStatus || preview.status).label}</p><p>Mã bản xem trước: {preview.previewPublicId || id}</p><p>Hết hạn lúc: {preview.expiresAt || '—'}</p><button type="button" onClick={copyPreviewId} className="inline-flex items-center gap-1 rounded border border-current/30 px-2 py-1 font-sans font-bold"><Copy className="h-3 w-3" />Sao chép UUID</button></div></details></div></div>
        </section>

        {(isRefreshing || isSnapshotUpdating) && (
          <section className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-4 text-blue-300" role="status">
            <p className="font-bold">Đang cập nhật các suất chiếu đề xuất</p>
            <p className="mt-1 text-sm">{loadingProgress.loadedPages}/{loadingProgress.totalPages || '…'} trang · {loadingProgress.loadedItems}/{loadingProgress.totalItems || '…'} suất đề xuất. Lựa chọn tạm thời bị khóa.</p>
          </section>
        )}
        {snapshotError && <section className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-amber-300" role="alert"><strong>Không thể cập nhật lịch mới nhất.</strong> {snapshotError.message}</section>}
        {pricingPreflight && (
          <section className={`rounded-xl border p-4 ${pricingPreflight.complete ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200' : 'border-red-500/30 bg-red-500/10 text-red-100'}`} role={pricingPreflight.complete ? 'status' : 'alert'}>
            <h2 className="font-black">
              Kiểm tra giá: {pricingPreflight.completeCandidateCount}/{pricingPreflight.totalCandidateCount} suất đề xuất đã đủ giá
            </h2>
            {pricingPreflight.reasonGroups?.map(group => {
              const displayMessage = group.displayMessage
                || 'Không xác định — xem chi tiết kỹ thuật';
              return (
                <div key={group.reasonCode} className="mt-3 rounded-lg border border-current/20 p-3 text-sm">
                  <p className="font-bold">{group.count} suất · {displayMessage}</p>
                  {group.affectedDates?.length > 0 && <p className="mt-1">Ngày: {group.affectedDates.join(', ')}</p>}
                  {group.auditoriums?.length > 0 && <p className="mt-1">Phòng: {group.auditoriums.map(room => room.name).join(', ')}</p>}
                  {group.seatTypes?.length > 0 && <p className="mt-1">Loại ghế: {group.seatTypes.map(seat => seat.name).join(', ')}</p>}
                  <details className="mt-2 text-xs opacity-70"><summary className="cursor-pointer">Chi tiết kỹ thuật</summary><p className="mt-1 font-mono">{group.reasonCode}</p></details>
                </div>
              );
            })}
          </section>
        )}
        {timezoneResolution.usedFallback && <section className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-amber-300" role="alert">Cấu hình giờ của rạp đang bị lỗi; thời gian tạm hiển thị theo giờ chuẩn hệ thống.</section>}

        <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" aria-label="Tóm tắt lịch đề xuất">
          {[
            [capabilities.effectiveStatus === 'APPLIED' ? 'Suất chiếu đã tạo' : 'Suất được đề xuất', capabilities.effectiveStatus === 'APPLIED' ? candidateMetrics.createdShowtimes : candidateMetrics.selectedRecommendations],
            ['Phim có trong lịch', `${movieDistributionSummary.representedMovieCount}/${movieDistributionSummary.eligibleMovieCount}`],
            ['Phòng được sử dụng', selectedRoomCount],
            ['Suất cần kiểm tra', candidateMetrics.issueCandidates],
            ['Tổng suất hệ thống đã xét', preview.totalCandidateCount ?? candidateMetrics.totalGenerated],
          ].map(([label, value]) => <div key={label} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4"><span className="block text-[10px] font-bold uppercase text-zinc-500">{label}</span><span className={`${typeof value === 'number' ? 'text-2xl' : 'text-sm'} mt-2 block font-black text-white`}>{value}</span></div>)}
        </section>

        <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 md:p-5" aria-labelledby="movie-distribution-title">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="movie-distribution-title" className="text-base font-black uppercase text-white">Phân bổ phim trong lịch</h2>
              <p className="mt-1 text-sm text-zinc-400">
                So sánh số suất được chọn với toàn bộ giờ chiếu hợp lệ của từng phim.
              </p>
            </div>
            <span className={`rounded-full border px-3 py-1 text-xs font-bold ${
              movieDistributionSummary.hasCoverageGap || movieDistributionSummary.isHighlyConcentrated
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
            }`}>
              {movieDistributionSummary.representedMovieCount}/{movieDistributionSummary.eligibleMovieCount} phim được xếp lịch
            </span>
          </div>

          {(movieDistributionSummary.hasCoverageGap || movieDistributionSummary.isHighlyConcentrated) && (
            <div className="flex gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-100" role="alert">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
              <div>
                <p className="font-bold">Lịch đang phân bổ chưa cân bằng.</p>
                {movieDistributionSummary.hasCoverageGap && (
                  <p className="mt-1">
                    {movieDistributionSummary.uncoveredMovies.map(movie => movie.movieTitle).join(', ')} có giờ chiếu hợp lệ nhưng chưa có suất nào.
                  </p>
                )}
                {movieDistributionSummary.isHighlyConcentrated && (
                  <p className="mt-1">
                    {movieDistributionSummary.dominantMovieTitle} đang chiếm {movieDistributionSummary.dominantSharePercent}% lịch được chọn.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="grid gap-3 lg:grid-cols-2">
            {movieDistribution.map(movie => (
              <button
                key={movie.movieKey}
                type="button"
                onClick={() => {
                  setFilterMovie(current => current === movie.movieKey ? '' : movie.movieKey);
                  setCandidatePage(1);
                }}
                aria-pressed={filterMovie === movie.movieKey}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  filterMovie === movie.movieKey
                    ? 'border-brand-orange bg-brand-orange/10'
                    : movie.hasCoverageGap
                      ? 'border-amber-500/30 bg-amber-500/5'
                      : 'border-zinc-800 bg-zinc-950/50 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate text-sm font-bold text-white">{movie.movieTitle}</span>
                  <span className={`shrink-0 text-sm font-black ${movie.hasCoverageGap ? 'text-amber-300' : 'text-white'}`}>
                    {movie.scheduledCount} suất · {movie.sharePercent}%
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-800">
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${Math.max(movie.sharePercent, movie.scheduledCount > 0 ? 2 : 0)}%`,
                      backgroundColor: movie.palette?.solid || '#f97316',
                    }}
                  />
                </div>
                <p className="mt-2 text-xs text-zinc-500">
                    {movie.validCount} giờ chiếu hợp lệ / {movie.generatedCount} giờ đã xét
                  {movie.hasCoverageGap ? ' · Chưa được xếp lịch' : ''}
                </p>
              </button>
            ))}
          </div>
        </section>

        {capabilities.effectiveStatus === 'APPLIED' && (
          <section className="grid gap-4 rounded-2xl border border-violet-500/30 bg-violet-500/10 p-4 text-violet-100 sm:grid-cols-2" aria-label="Kết quả tạo suất chiếu">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-violet-300">Đã tạo suất chiếu lúc</p>
              <p className="mt-1 font-bold">{formatCinemaDateTime(preview.appliedAt, effectiveTimezone)}</p>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-violet-300">Kết quả vận hành</p>
              <p className="mt-1 font-bold">{candidateMetrics.createdShowtimes} suất chiếu đã tạo</p>
            </div>
          </section>
        )}

        <details
          open={timelineOpen}
          onToggle={event => setTimelineOpen(event.currentTarget.open)}
          className="rounded-2xl border border-zinc-800 bg-zinc-900/30 p-4 md:p-5"
        >
          <summary className="cursor-pointer list-none">
            <span className="block text-base font-black text-zinc-200">Xem sơ đồ phòng chiếu</span>
            <span className="mt-1 block text-xs text-zinc-500">Chế độ nâng cao để kiểm tra trực quan giờ chiếu và xung đột phòng.</span>
          </summary>
          <div className="mt-4 space-y-4 border-t border-zinc-800 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">Ngày vận hành đang rà soát</p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Chọn ngày vận hành">
                {serviceDates.map(date => <button key={date} type="button" aria-pressed={activeServiceDate === date} onClick={() => selectActiveDate(date)} className={`rounded-xl border px-3 py-2 text-sm font-bold ${activeServiceDate === date ? 'border-brand-orange bg-brand-orange/10 text-brand-orange' : 'border-zinc-800 text-zinc-400'}`}>{formatServiceDateKey(date)}</button>)}
              </div>
            </div>
            {diagnosticCandidate && (
              <button type="button" onClick={clearDiagnostic} className="flex items-center gap-2 rounded-xl border border-dashed border-blue-400/60 bg-blue-500/10 px-3 py-2 text-sm font-bold text-blue-200"><X className="h-4 w-4" />Bỏ đánh dấu trên sơ đồ: {diagnosticCandidate.movieTitle}</button>
            )}
          </div>
          {diagnosticConflict && (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200" role="status">
              Suất đang kiểm tra bị trùng khoảng sử dụng phòng với một suất đã chọn trong toàn bộ lịch.
            </p>
          )}
          {activeServiceDate ? (
            <AutoScheduleTimeline
              serviceDate={activeServiceDate}
              candidates={timelineCandidates}
              auditoriums={relevantAuditoriums}
              zoomMode={zoomMode}
              onZoomChange={setZoomMode}
              onOpenDetails={openDrawer}
            />
          ) : <div className="py-12 text-center text-zinc-500">Không có ngày vận hành hợp lệ để hiển thị sơ đồ.</div>}
          <p className="text-xs text-zinc-500" data-testid="timeline-boundary-evidence">Đang hiển thị {timelineCandidates.filter(candidate => !candidate.diagnostic).length} suất đã chọn{diagnosticCandidate ? ' và 1 suất đang kiểm tra' : ''}. Hệ thống vẫn kiểm tra xung đột trên toàn bộ {items.length} suất đề xuất.</p>
          </div>
        </details>

        <section className="space-y-4">
          <details className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 text-xs leading-relaxed text-zinc-400">
            <summary className="cursor-pointer font-bold text-zinc-300">Thông tin nâng cao về cách hệ thống xếp lịch</summary>
            <p className="mt-2">
              Điểm ưu tiên tổng hợp khung giờ, mức phù hợp phòng và độ liền mạch; điểm cao hơn tốt hơn. Thứ tự rà soát không phải thứ tự quyết định lựa chọn.
              {preview.strategyVersion === 'BALANCED_V1_S5'
                ? ' Chiến lược S5 cân bằng số suất giữa các phim theo từng ngày vận hành bằng cách dựng lại chuỗi giờ chiếu và thực hiện các thay thế không xung đột. Phương án mới phải giữ tối thiểu 90% chất lượng trung bình và 90% thời gian sử dụng phòng, vì vậy một số chênh lệch nhỏ vẫn có thể được giữ lại.'
                : preview.strategyVersion === 'BALANCED_V1_S4'
                  ? ' Chiến lược S4 chỉ bảo đảm độ phủ tối thiểu theo từng ngày, chưa giới hạn tỷ lệ của một phim; vì vậy lịch S4 vẫn có thể bị dồn suất.'
                  : ' Đây là bản lịch sử dùng chiến lược cũ: hệ thống tối đa hóa tổng điểm của tập không trùng nhau nên có thể dồn nhiều suất vào cùng một phim.'}
            </p>
          </details>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Nhóm suất đề xuất">
            {availableCandidateViews.map(view => <button key={view} type="button" role="tab" aria-selected={candidateView === view} onClick={() => selectCandidateView(view)} className={`rounded-xl border px-4 py-2 text-sm font-bold ${candidateView === view ? 'border-brand-orange bg-brand-orange/10 text-brand-orange' : 'border-zinc-800 text-zinc-400'}`}>{CANDIDATE_VIEW_LABELS[view]} ({viewCounts[view]})</button>)}
          </div>
          <div className="flex flex-wrap gap-2 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
            <select aria-label="Lọc phim" value={filterMovie} onChange={resetPageWith(setFilterMovie)} className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs"><option value="">Tất cả phim</option>{uniqueMovies.map(movie => <option key={movie.key} value={movie.key}>{movie.title}</option>)}</select>
            <select aria-label="Lọc phòng chiếu" value={filterAuditorium} onChange={resetPageWith(setFilterAuditorium)} className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs"><option value="">Tất cả phòng</option>{uniqueAuditoriums.map(value => <option key={value} value={value}>{value}</option>)}</select>
            <select aria-label="Lọc ngày vận hành" value={filterDate} onChange={resetPageWith(setFilterDate)} className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs"><option value="">Tất cả ngày</option>{serviceDates.map(value => <option key={value} value={value}>{formatServiceDateKey(value)}</option>)}</select>
            <select aria-label="Lọc lý do" value={filterReason} onChange={resetPageWith(setFilterReason)} className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs"><option value="">Tất cả lý do</option>{uniqueReasons.map(value => <option key={value} value={value}>{value}</option>)}</select>
          </div>
        </section>

        {pagination.totalItems === 0 ? (
          <section className="rounded-2xl border border-dashed border-zinc-800 py-14 text-center text-zinc-500">{getEmptyStateMessage(candidateView)}</section>
        ) : (
          <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/40">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left">
                <thead className="border-b border-zinc-800 bg-zinc-950/70 text-[10px] uppercase tracking-wider text-zinc-400"><tr><th className="px-4 py-3">Ngày / giờ</th><th className="px-4 py-3">Phòng</th><th className="px-4 py-3">Phim / phiên bản</th><th className="px-4 py-3"><span title="Điểm ưu tiên do hệ thống xếp lịch tính; điểm cao hơn được ưu tiên hơn.">Mức ưu tiên</span></th><th className="px-4 py-3">Kết quả kiểm tra</th><th className="px-4 py-3">Lựa chọn / hành động</th></tr></thead>
                <tbody>
                  {pagination.items.map(candidate => {
                    const selectionBlock = !candidate.selected ? findSelectionBlock(candidate.raw, selectedItemsIndex) : null;
                    const selectionAvailable = capabilities.isEditable && candidate.validationStatus === 'VALID' && candidate.applyStatus === 'PENDING';
                    const selectionDisabled = !capabilities.canSelect || Boolean(selectionBlock);
                    const showDiagnosticAction = (candidateView === CANDIDATE_VIEWS.ISSUES || candidateView === CANDIDATE_VIEWS.ALL) && candidate.timelineEligible;
                    const validationPresentation = getCandidateValidationPresentation(candidate.validationStatus);
                    const scoreBreakdownRows = getScoreBreakdownRows(candidate.technicalDetails.scoreBreakdown);
                    return (
                      <tr key={candidate.id} data-testid="candidate-row" className="border-b border-zinc-800/70 align-top text-sm last:border-b-0">
                        <td className="px-4 py-3"><strong className="text-zinc-200">{formatServiceDateKey(candidate.serviceDate)}</strong><div className="mt-1 text-xs text-zinc-400">{candidate.startTimeDisplay}–{candidate.endTimeDisplay}</div></td>
                        <td className="px-4 py-3 text-zinc-300">{candidate.auditoriumName}</td>
                        <td className="px-4 py-3"><strong className="text-white">{candidate.movieTitle}</strong><div className="mt-1 text-xs text-zinc-400">{candidate.versionName}</div></td>
                        <td className="px-4 py-3 text-zinc-300"><span className="font-bold text-white">{candidate.score ?? '—'}</span></td>
                        <td className="px-4 py-3"><span className={`inline-flex rounded border px-2 py-1 text-[10px] font-black uppercase ${getStatusTone(candidate)}`}>{validationPresentation.label} · {candidate.applyState.label}</span>{candidate.conciseReason && <div className="mt-2 max-w-xs text-xs text-zinc-400">{candidate.conciseReason}</div>}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {selectionAvailable ? <label className="flex items-center gap-2 text-xs font-bold text-zinc-300"><input type="checkbox" checked={candidate.selected} disabled={selectionDisabled} onChange={() => handleToggleSelection(candidate.id, candidate.selected)} aria-label={`Chọn ${candidate.movieTitle} lúc ${candidate.startTimeDisplay}`} />{candidate.selected ? 'Đã chọn' : 'Chưa chọn'}</label> : <span className="text-xs text-zinc-500">{candidate.selected ? 'Đã chọn' : 'Không thể chọn'}</span>}
                            {showDiagnosticAction && <button type="button" onClick={() => showDiagnosticOnTimeline(candidate)} className="flex items-center gap-1 rounded-lg border border-blue-500/30 px-2 py-1.5 text-xs font-bold text-blue-300"><Eye className="h-3.5 w-3.5" />Xem trên sơ đồ</button>}
                            {candidate.createdShowtimePath && (
                              <Link
                                to={candidate.createdShowtimePath}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1.5 text-xs font-bold text-emerald-300"
                                aria-label={`Mở suất chiếu ${candidate.createdShowtimePublicId}`}
                              >
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Suất chiếu
                              </Link>
                            )}
                            <button type="button" onClick={event => openDrawer(candidate, event.currentTarget)} className="rounded-lg border border-zinc-700 px-2 py-1.5 text-xs font-bold text-zinc-300">Mở chi tiết</button>
                          </div>
                          <details className="mt-3 text-xs text-zinc-400"><summary className="cursor-pointer font-bold">Thông tin nâng cao</summary><dl className="mt-2 space-y-1 break-all"><div>Thứ tự rà soát: {candidate.rank ?? '—'}</div><div className="font-mono">ID: {candidate.id}</div><div className="font-mono">validationStatus: {candidate.validationStatus}</div><div className="font-mono">applyStatus: {candidate.applyStatus}</div><div className="font-mono">startTime: {candidate.technicalDetails.startTime || '—'}</div><div className="font-mono">endTime: {candidate.technicalDetails.endTime || '—'}</div><div className="font-mono">occupancyEndTime: {candidate.technicalDetails.occupancyEndTime || '—'}</div><div className="font-mono">codes: {[candidate.technicalDetails.rejectionCode, candidate.technicalDetails.applyErrorCode].filter(Boolean).join(' / ') || '—'}</div>{scoreBreakdownRows.length > 0 && <div className="mt-2 rounded border border-zinc-800 p-2"><dt className="font-bold text-zinc-300">Thành phần điểm</dt>{scoreBreakdownRows.map(row => <dd key={row.key} className="mt-1 flex justify-between gap-3"><span>{row.label}</span><span className="font-mono">{row.value}</span></dd>)}</div>}<div className="font-mono">scoreBreakdown(raw): {candidate.technicalDetails.scoreBreakdown ? JSON.stringify(candidate.technicalDetails.scoreBreakdown) : '—'}</div></dl></details>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {pagination.totalItems > 0 && (
          <nav className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3" aria-label="Phân trang suất đề xuất">
            <label className="flex items-center gap-2 text-sm text-zinc-400">Số dòng<select aria-label="Số suất mỗi trang" value={pagination.pageSize} onChange={event => { setCandidatePageSize(Number(event.target.value)); setCandidatePage(1); }} className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-200">{CANDIDATE_PAGE_SIZES.map(size => <option key={size} value={size}>{size}</option>)}</select></label>
            <span className="text-sm text-zinc-400">Trang {pagination.page}/{pagination.totalPages} · {pagination.totalItems} suất</span>
            <div className="flex gap-2"><button type="button" onClick={() => setCandidatePage(pagination.page - 1)} disabled={pagination.page <= 1} className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm disabled:opacity-40">Trước</button><button type="button" onClick={() => setCandidatePage(pagination.page + 1)} disabled={pagination.page >= pagination.totalPages} className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm disabled:opacity-40">Sau</button></div>
          </nav>
        )}
      </main>

      <AutoScheduleCandidateDrawer
        candidate={drawerCandidate}
        timezone={effectiveTimezone}
        capabilities={capabilities}
        selectionBlockedMessage={drawerSelectionBlockedMessage}
        onToggleSelection={handleToggleSelection}
        canInspectOnTimeline={Boolean(
          drawerCandidate?.timelineEligible
          && (candidateView === CANDIDATE_VIEWS.ISSUES || candidateView === CANDIDATE_VIEWS.ALL)
        )}
        onShowDiagnostic={() => showDiagnosticOnTimeline(drawerCandidate)}
        onClearDiagnostic={clearDiagnostic}
        onClose={closeDrawer}
        returnFocusElement={drawerReturnFocusElement}
      />

      {showApplyModal && capabilities.isEditable && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="apply-preview-title" className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-6 w-6 text-brand-orange" />
              <h2 id="apply-preview-title" className="text-lg font-black">Tạo {selectedItemIds.size} suất chiếu từ lịch này?</h2>
            </div>
            <dl className="mt-5 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
              <dt className="text-zinc-500">Rạp</dt><dd className="text-right font-bold text-white">{preview.cinemaName}</dd>
              <dt className="text-zinc-500">Khoảng ngày</dt><dd className="text-right font-bold text-white">{formatPreviewDateRange(preview.scheduleFrom, preview.scheduleTo)}</dd>
              <dt className="text-zinc-500">Phòng đã chọn</dt><dd className="text-right font-bold text-white">{selectedRoomCount}</dd>
              <dt className="text-zinc-500">Suất sẽ được tạo</dt><dd className="text-right font-bold text-emerald-300">{selectedItemIds.size}</dd>
              <dt className="text-zinc-500">Trạng thái ban đầu</dt><dd className="text-right font-bold text-white">{getShowtimeStatusPresentation('DRAFT').label}</dd>
              <dt className="text-zinc-500">Suất lỗi trong toàn bộ đề xuất</dt><dd className="text-right font-bold text-amber-300">{candidateMetrics.issueCandidates}</dd>
              <dt className="text-zinc-500">Suất lỗi trong phần đã chọn</dt><dd className="text-right font-bold text-amber-300">{selectedIssueCount}</dd>
            </dl>
            <div className="mt-5 space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
              <p>Hệ thống sẽ kiểm tra giá cho toàn bộ suất đã chọn trước khi tạo.</p>
              <p>Nếu có suất thiếu giá hoặc bị trùng lịch, không suất nào được tạo để tránh lịch dở dang.</p>
              <p>Các suất mới chỉ ở trạng thái “Đang soạn”; khách chưa thể đặt vé cho đến khi bạn mở bán.</p>
              <details>
                <summary className="cursor-pointer font-bold">Thông tin nâng cao</summary>
                <p className="mt-2">Nếu lỗi kết nối xảy ra, lần thử lại sẽ dùng cùng khóa an toàn để không tạo trùng suất.</p>
              </details>
            </div>
            {pricingPreflight && !pricingPreflight.complete && (
              <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-100">
                <p className="font-black">Chưa thể tạo suất chiếu: {pricingPreflight.completeCandidateCount}/{pricingPreflight.totalCandidateCount} suất đã đủ giá.</p>
                {pricingPreflight.reasonGroups?.map(group => (
                  <p key={group.reasonCode} className="mt-1">
                    {group.count} suất · {group.displayMessage || 'Chưa xác định — xem thông tin kỹ thuật'}
                  </p>
                ))}
              </div>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" disabled={isApplying} onClick={() => setShowApplyModal(false)} className="rounded-xl px-4 py-2 text-zinc-400 disabled:opacity-50">Hủy</button>
              <button
                type="button"
                disabled={!capabilities.canApply || isApplying || (pricingPreflight && !pricingPreflight.complete)}
                onClick={() => handleApply()}
                className="flex items-center gap-2 rounded-xl bg-brand-orange px-4 py-2 font-black text-zinc-950 disabled:opacity-50"
              >
                {isApplying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {isApplying ? 'Đang kiểm tra và tạo suất…' : `Tạo ${selectedItemIds.size} suất chiếu`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminAutoSchedulePreviewPage;
