import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  KeyRound,
  LockKeyhole,
  Search,
  ShieldAlert,
  ShieldCheck,
  X
} from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { createPermission, deletePermission, getPermissions, updatePermission } from '../services/authAdminService';
import { AsyncState, Input } from '@/components/common/ui/uiKit';
import useAdminAccess from '../hooks/useAdminAccess';

const EMPTY_FORM = { name: '', code: '', module: '', description: '' };
const RISK_META = {
  CRITICAL: { label: 'Tối quan trọng', className: 'border-red-500/30 bg-red-500/10 text-red-300' },
  HIGH: { label: 'Cao', className: 'border-amber-500/30 bg-amber-500/10 text-amber-300' },
  MEDIUM: { label: 'Kiểm soát', className: 'border-sky-500/30 bg-sky-500/10 text-sky-300' },
  LOW: { label: 'Thông thường', className: 'border-zinc-700 bg-zinc-800 text-zinc-400' }
};

const riskMeta = value => RISK_META[value] || RISK_META.MEDIUM;
const normalizeCode = value => String(value || '').toUpperCase().replace(/[^A-Z0-9_]/g, '');

export default function AdminPermissionPage() {
  const can = useAdminAccess();
  const canCreatePermissions = can('PERMISSION_CREATE');
  const canUpdatePermissions = can('PERMISSION_UPDATE');
  const canDeletePermissions = can('PERMISSION_DELETE');
  const [permissions, setPermissions] = useState([]);
  const [state, setState] = useState({ loading: true, error: '' });
  const [searchQuery, setSearchQuery] = useState('');
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [riskFilter, setRiskFilter] = useState('ALL');
  const [editingPermission, setEditingPermission] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const outlet = useOutletContext();
  const confirmAction = outlet?.triggerConfirm || (() => Promise.resolve(true));
  const notify = outlet?.triggerToast || (() => undefined);

  const load = useCallback(async () => {
    setState({ loading: true, error: '' });
    try {
      setPermissions((await getPermissions()) || []);
      setState({ loading: false, error: '' });
    } catch (error) {
      setState({ loading: false, error: error?.message || 'Không thể tải danh mục quyền.' });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const modules = useMemo(() => [...new Set(permissions.map(permission => permission.module || 'Khác'))]
    .sort((left, right) => left.localeCompare(right, 'vi')), [permissions]);

  const stats = useMemo(() => ({
    total: permissions.length,
    modules: modules.length,
    critical: permissions.filter(permission => permission.riskLevel === 'CRITICAL').length,
    custom: permissions.filter(permission => !permission.systemPermission).length
  }), [modules.length, permissions]);

  const filteredPermissions = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return permissions.filter(permission => {
      const moduleMatches = moduleFilter === 'ALL' || (permission.module || 'Khác') === moduleFilter;
      const riskMatches = riskFilter === 'ALL' || permission.riskLevel === riskFilter;
      const textMatches = !keyword || [permission.name, permission.code, permission.description]
        .some(value => String(value || '').toLowerCase().includes(keyword));
      return moduleMatches && riskMatches && textMatches;
    });
  }, [moduleFilter, permissions, riskFilter, searchQuery]);

  const closeModal = () => {
    setEditingPermission(null);
    setFormData(EMPTY_FORM);
  };

  const openModal = permission => {
    if (permission?.systemPermission) return;
    setEditingPermission(permission || { id: null });
    setFormData(permission ? {
      name: permission.name || '',
      code: permission.code || '',
      module: permission.module || '',
      description: permission.description || ''
    } : EMPTY_FORM);
  };

  const handleSubmit = async event => {
    event.preventDefault();
    const creating = !editingPermission?.id;
    if (!await confirmAction(creating
      ? `Đăng ký permission ${formData.code}? Permission tùy chỉnh không tự cấp quyền truy cập cho đến khi backend sử dụng mã này.`
      : `Cập nhật metadata cho ${formData.code}?`)) return;
    setSaving(true);
    try {
      if (creating) await createPermission(formData);
      else await updatePermission(editingPermission.id, formData);
      closeModal();
      await load();
      notify(creating ? 'Permission tùy chỉnh đã được đăng ký.' : 'Metadata permission đã được cập nhật.');
    } catch (error) {
      notify(error?.message || 'Không thể lưu permission.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async permission => {
    if (!await confirmAction(`Xóa ${permission.code}? Thao tác chỉ thành công khi permission chưa được gán cho role.`)) return;
    try {
      await deletePermission(permission.id);
      await load();
      notify('Permission tùy chỉnh đã được xóa.');
    } catch (error) {
      notify(error?.message || 'Không thể xóa permission.', 'error');
    }
  };

  return (
    <section className="flex-1 space-y-6 overflow-auto bg-zinc-950 p-6 text-white md:p-8">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-brand-orange">
            <KeyRound className="h-4 w-4" /> Permission Registry
          </div>
          <h1 className="text-2xl font-black uppercase md:text-3xl">Danh mục quyền doanh nghiệp</h1>
          <p className="mt-2 max-w-2xl text-sm text-zinc-400">
            Permission hệ thống được quản lý bằng mã nguồn và khóa chỉnh sửa. Permission tùy chỉnh dùng namespace riêng để tránh giả mạo quyền đặc biệt.
          </p>
        </div>
        {canCreatePermissions && (
          <button type="button" onClick={() => openModal(null)} className="rounded-xl bg-brand-orange px-5 py-2.5 text-sm font-black text-zinc-950 hover:bg-brand-orange/90">
            + Đăng ký permission tùy chỉnh
          </button>
        )}
      </header>

      <div className="rounded-2xl border border-sky-500/20 bg-sky-500/[0.07] p-4 text-sm text-sky-200">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
          <div><strong>Catalog-as-code đang bật.</strong><p className="mt-1 text-xs leading-5 text-sky-200/70">Tên, phân hệ và độ rủi ro của permission hệ thống được đồng bộ khi triển khai. Muốn thêm quyền nghiệp vụ mới cần bổ sung kiểm tra ở backend, test và catalog trong cùng một thay đổi.</p></div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Tổng permission', stats.total, KeyRound, 'text-white'],
          ['Phân hệ', stats.modules, Boxes, 'text-sky-300'],
          ['Quyền trọng yếu', stats.critical, ShieldAlert, 'text-red-300'],
          ['Permission tùy chỉnh', stats.custom, AlertTriangle, 'text-amber-300']
        ].map(([label, value, Icon, color]) => (
          <div key={label} className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-zinc-500">{label}<Icon className={`h-4 w-4 ${color}`} /></div>
            <p className={`mt-3 text-3xl font-black ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 lg:grid-cols-[1fr_240px_200px]">
        <label className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Tìm mã, tên hoặc mô tả quyền..." className="h-10 w-full rounded-xl border border-zinc-800 bg-zinc-950 pl-10 pr-4 text-sm outline-none focus:border-brand-orange" />
        </label>
        <select value={moduleFilter} onChange={event => setModuleFilter(event.target.value)} className="h-10 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-300 outline-none">
          <option value="ALL">Tất cả phân hệ</option>
          {modules.map(moduleName => <option key={moduleName} value={moduleName}>{moduleName}</option>)}
        </select>
        <select value={riskFilter} onChange={event => setRiskFilter(event.target.value)} className="h-10 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-300 outline-none">
          <option value="ALL">Tất cả mức rủi ro</option>
          {Object.entries(RISK_META).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}
        </select>
      </div>

      <AsyncState loading={state.loading} error={state.error} onRetry={load} empty={!filteredPermissions.length} emptyMessage="Không tìm thấy permission">
        <div className="overflow-x-auto rounded-2xl border border-zinc-800">
          <table className="min-w-[980px] w-full text-left text-sm">
            <thead className="bg-zinc-900 text-[11px] uppercase tracking-wider text-zinc-500">
              <tr><th className="p-4">Permission</th><th className="p-4">Phân hệ</th><th className="p-4">Rủi ro</th><th className="p-4">Nguồn quản lý</th><th className="p-4">Khả năng ủy quyền</th><th className="p-4 text-right">Thao tác</th></tr>
            </thead>
            <tbody className="divide-y divide-zinc-800 bg-zinc-950">
              {filteredPermissions.map(permission => {
                const meta = riskMeta(permission.riskLevel);
                return (
                  <tr key={permission.id} className="hover:bg-zinc-900/60">
                    <td className="p-4"><p className="font-bold text-white">{permission.name}</p><p className="mt-1 font-mono text-[11px] text-brand-orange">{permission.code}</p><p className="mt-1 max-w-md text-xs text-zinc-500">{permission.description || 'Chưa có mô tả'}</p></td>
                    <td className="p-4 text-zinc-300">{permission.module || 'Khác'}</td>
                    <td className="p-4"><span className={`rounded-full border px-2 py-1 text-[10px] font-bold ${meta.className}`}>{meta.label}</span></td>
                    <td className="p-4">{permission.systemPermission ? <span className="inline-flex items-center gap-1.5 text-xs text-sky-300"><LockKeyhole className="h-3.5 w-3.5" />Hệ thống</span> : <span className="text-xs text-amber-300">Tùy chỉnh</span>}</td>
                    <td className="p-4">{permission.delegable ? <span className="text-xs text-emerald-300">Có thể cấp</span> : <span className="text-xs text-zinc-500">Ngoài thẩm quyền</span>}</td>
                    <td className="p-4 text-right">
                      {permission.systemPermission ? <span className="text-[11px] text-zinc-600">Read-only</span> : (
                        <div className="flex justify-end gap-2">
                          {canUpdatePermissions && <button type="button" onClick={() => openModal(permission)} className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-bold text-zinc-300 hover:bg-zinc-800">Sửa</button>}
                          {canDeletePermissions && <button type="button" onClick={() => handleDelete(permission)} className="rounded-lg border border-red-500/20 px-3 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/10">Xóa</button>}
                        </div>
                      )}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </AsyncState>

      {editingPermission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="w-full max-w-xl overflow-hidden rounded-3xl border border-zinc-700 bg-zinc-950 shadow-2xl">
            <div className="flex items-start justify-between border-b border-zinc-800 p-6">
              <div><p className="text-xs font-bold uppercase tracking-wider text-brand-orange">Custom namespace</p><h2 className="mt-1 text-xl font-black">{editingPermission.id ? 'Cập nhật permission' : 'Đăng ký permission mới'}</h2></div>
              <button type="button" onClick={closeModal} className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-900 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-4 p-6">
              <div><label className="text-xs font-bold uppercase text-zinc-500">Mã permission</label><Input value={formData.code} onChange={event => setFormData(current => ({ ...current, code: normalizeCode(event.target.value) }))} disabled={Boolean(editingPermission.id)} required placeholder="CUSTOM_EXPORT_REPORT" /><p className="mt-2 text-[11px] text-zinc-500">Bắt buộc dùng tiền tố <span className="font-mono text-zinc-300">CUSTOM_</span>; mã không thể đổi sau khi tạo.</p></div>
              <div><label className="text-xs font-bold uppercase text-zinc-500">Tên hiển thị</label><Input value={formData.name} onChange={event => setFormData(current => ({ ...current, name: event.target.value }))} required placeholder="Xuất báo cáo tùy chỉnh" /></div>
              <div><label className="text-xs font-bold uppercase text-zinc-500">Phân hệ</label><Input value={formData.module} onChange={event => setFormData(current => ({ ...current, module: event.target.value }))} required placeholder="REPORTING" /></div>
              <div><label className="text-xs font-bold uppercase text-zinc-500">Mô tả kiểm soát</label><textarea value={formData.description} onChange={event => setFormData(current => ({ ...current, description: event.target.value }))} maxLength={255} rows={4} className="mt-1 w-full resize-none rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-sm outline-none focus:border-brand-orange" placeholder="Nêu rõ tài nguyên và hành động được phép..." /></div>
              {!editingPermission.id && <div className="flex gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs leading-5 text-amber-200"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />Đăng ký catalog không tự tạo authorization rule. Backend vẫn phải kiểm tra chính xác permission code này.</div>}
            </div>
            <div className="flex justify-end gap-2 border-t border-zinc-800 bg-zinc-900/60 p-5">
              <button type="button" onClick={closeModal} className="rounded-xl border border-zinc-700 px-4 py-2 text-sm font-bold text-zinc-300 hover:bg-zinc-800">Hủy</button>
              <button type="submit" disabled={saving} className="rounded-xl bg-brand-orange px-5 py-2 text-sm font-black text-zinc-950 disabled:opacity-50">{saving ? 'Đang lưu...' : 'Lưu permission'}</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
