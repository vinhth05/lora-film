import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  KeyRound,
  LockKeyhole,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  UsersRound,
  X
} from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { createRole, deleteRole, getPermissions, getRoles, updateRole } from '../services/authAdminService';
import { AsyncState, Input } from '@/components/common/ui/uiKit';
import useAdminAccess from '../hooks/useAdminAccess';

const EMPTY_FORM = { code: '', name: '', description: '', permissionIds: [] };
const RISK_ORDER = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
const RISK_META = {
  CRITICAL: { label: 'Tối quan trọng', className: 'border-red-500/30 bg-red-500/10 text-red-300' },
  HIGH: { label: 'Rủi ro cao', className: 'border-amber-500/30 bg-amber-500/10 text-amber-300' },
  MEDIUM: { label: 'Kiểm soát', className: 'border-sky-500/30 bg-sky-500/10 text-sky-300' },
  LOW: { label: 'Thông thường', className: 'border-zinc-700 bg-zinc-800 text-zinc-400' }
};

const normalize = value => String(value || '').trim().toUpperCase();
const isProtectedRole = role => Boolean(role?.systemRole)
  || ['ADMIN', 'CUSTOMER', 'EMPLOYEE'].includes(normalize(role?.code));
const riskMeta = risk => RISK_META[risk] || RISK_META.MEDIUM;

export default function AdminRolePage() {
  const can = useAdminAccess();
  const canCreateRoles = can('ROLE_CREATE');
  const canUpdateRoles = can('ROLE_UPDATE');
  const canDeleteRoles = can('ROLE_DELETE');
  const [roles, setRoles] = useState([]);
  const [allPermissions, setAllPermissions] = useState([]);
  const [state, setState] = useState({ loading: true, error: '' });
  const [searchQuery, setSearchQuery] = useState('');
  const [roleType, setRoleType] = useState('ALL');
  const [editingRole, setEditingRole] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [permissionSearch, setPermissionSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [saving, setSaving] = useState(false);
  const outlet = useOutletContext();
  const confirmAction = outlet?.triggerConfirm || (() => Promise.resolve(true));
  const notify = outlet?.triggerToast || (() => undefined);

  const load = useCallback(async () => {
    setState({ loading: true, error: '' });
    try {
      const [rolesData, permissionsData] = await Promise.all([
        getRoles(),
        (canCreateRoles || canUpdateRoles) ? getPermissions() : Promise.resolve([])
      ]);
      setRoles(rolesData || []);
      setAllPermissions(permissionsData || []);
      setState({ loading: false, error: '' });
    } catch (error) {
      setState({ loading: false, error: error?.message || 'Không thể tải cấu hình phân quyền.' });
    }
  }, [canCreateRoles, canUpdateRoles]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const stats = useMemo(() => ({
    total: roles.length,
    system: roles.filter(isProtectedRole).length,
    custom: roles.filter(role => !isProtectedRole(role)).length,
    permissions: new Set(roles.flatMap(role => role.permissions?.map(permission => permission.code) || [])).size
  }), [roles]);

  const filteredRoles = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return roles.filter(role => {
      const protectedRole = isProtectedRole(role);
      const typeMatches = roleType === 'ALL'
        || (roleType === 'SYSTEM' && protectedRole)
        || (roleType === 'CUSTOM' && !protectedRole);
      const textMatches = !keyword || [role.name, role.code, role.description]
        .some(value => String(value || '').toLowerCase().includes(keyword));
      return typeMatches && textMatches;
    });
  }, [roles, roleType, searchQuery]);

  const modules = useMemo(() => [...new Set(allPermissions.map(permission => permission.module || 'Khác'))]
    .sort((left, right) => left.localeCompare(right, 'vi')), [allPermissions]);

  const visiblePermissions = useMemo(() => {
    const keyword = permissionSearch.trim().toLowerCase();
    return allPermissions
      .filter(permission => moduleFilter === 'ALL' || (permission.module || 'Khác') === moduleFilter)
      .filter(permission => !keyword || [permission.name, permission.code, permission.description]
        .some(value => String(value || '').toLowerCase().includes(keyword)))
      .sort((left, right) => {
        const moduleCompare = String(left.module).localeCompare(String(right.module), 'vi');
        if (moduleCompare !== 0) return moduleCompare;
        return (RISK_ORDER[left.riskLevel] ?? 2) - (RISK_ORDER[right.riskLevel] ?? 2);
      });
  }, [allPermissions, moduleFilter, permissionSearch]);

  const groupedPermissions = useMemo(() => visiblePermissions.reduce((groups, permission) => {
    const moduleName = permission.module || 'Khác';
    groups[moduleName] = [...(groups[moduleName] || []), permission];
    return groups;
  }, {}), [visiblePermissions]);

  const selectedPermissions = useMemo(() => allPermissions
    .filter(permission => formData.permissionIds.includes(permission.id)), [allPermissions, formData.permissionIds]);
  const criticalSelectionCount = selectedPermissions
    .filter(permission => permission.riskLevel === 'CRITICAL').length;

  const closeModal = () => {
    setEditingRole(null);
    setFormData(EMPTY_FORM);
    setPermissionSearch('');
    setModuleFilter('ALL');
  };

  const openModal = role => {
    if (role && isProtectedRole(role)) return;
    setEditingRole(role || { id: null });
    setFormData(role ? {
      code: role.code || '',
      name: role.name || '',
      description: role.description || '',
      permissionIds: role.permissions?.map(permission => permission.id) || []
    } : EMPTY_FORM);
  };

  const togglePermission = permission => {
    if (!permission.delegable) return;
    setFormData(current => ({
      ...current,
      permissionIds: current.permissionIds.includes(permission.id)
        ? current.permissionIds.filter(id => id !== permission.id)
        : [...current.permissionIds, permission.id]
    }));
  };

  const toggleModule = moduleName => {
    const modulePermissions = allPermissions.filter(permission =>
      (permission.module || 'Khác') === moduleName && permission.delegable);
    const everySelected = modulePermissions.length > 0
      && modulePermissions.every(permission => formData.permissionIds.includes(permission.id));
    setFormData(current => ({
      ...current,
      permissionIds: everySelected
        ? current.permissionIds.filter(id => !modulePermissions.some(permission => permission.id === id))
        : [...new Set([...current.permissionIds, ...modulePermissions.map(permission => permission.id)])]
    }));
  };

  const handleSubmit = async event => {
    event.preventDefault();
    const creating = !editingRole?.id;
    const beforeIds = new Set(editingRole?.permissions?.map(permission => permission.id) || []);
    const added = selectedPermissions.filter(permission => !beforeIds.has(permission.id));
    const removed = (editingRole?.permissions || [])
      .filter(permission => !formData.permissionIds.includes(permission.id));
    const summary = creating
      ? `Tạo vai trò ${formData.name} với ${formData.permissionIds.length} quyền?`
      : `Áp dụng thay đổi cho ${formData.name}: +${added.length} / -${removed.length} quyền?`;
    if (!await confirmAction(summary)) return;

    setSaving(true);
    try {
      if (creating) await createRole(formData);
      else await updateRole(editingRole.id, formData);
      closeModal();
      await load();
      notify(creating ? 'Vai trò tùy chỉnh đã được tạo.' : 'Chính sách vai trò đã được cập nhật.');
    } catch (error) {
      notify(error?.message || 'Không thể lưu chính sách vai trò.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async role => {
    if (!await confirmAction(`Xóa vai trò ${role.name}? Chỉ có thể xóa khi không còn tài khoản sử dụng.`)) return;
    try {
      await deleteRole(role.id);
      await load();
      notify('Vai trò tùy chỉnh đã được xóa.');
    } catch (error) {
      notify(error?.message || 'Không thể xóa vai trò.', 'error');
    }
  };

  return (
    <section className="flex-1 space-y-6 overflow-auto bg-zinc-950 p-6 text-white md:p-8">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-brand-orange">
            <ShieldCheck className="h-4 w-4" /> Identity & Access Management
          </div>
          <h1 className="text-2xl font-black uppercase md:text-3xl">Vai trò & ma trận quyền</h1>
          <p className="mt-2 max-w-2xl text-sm text-zinc-400">
            Quản trị theo nguyên tắc quyền tối thiểu. Vai trò hệ thống được khóa; vai trò tùy chỉnh chỉ được nhận các quyền mà người quản trị có thể ủy quyền.
          </p>
        </div>
        {canCreateRoles && (
          <button type="button" onClick={() => openModal(null)} className="rounded-xl bg-brand-orange px-5 py-2.5 text-sm font-black text-zinc-950 hover:bg-brand-orange/90">
            + Tạo vai trò tùy chỉnh
          </button>
        )}
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Tổng vai trò', stats.total, UsersRound, 'text-white'],
          ['Vai trò hệ thống', stats.system, LockKeyhole, 'text-sky-300'],
          ['Vai trò tùy chỉnh', stats.custom, SlidersHorizontal, 'text-emerald-300'],
          ['Quyền đang sử dụng', stats.permissions, KeyRound, 'text-brand-orange']
        ].map(([label, value, Icon, color]) => (
          <div key={label} className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-zinc-500">
              {label}<Icon className={`h-4 w-4 ${color}`} />
            </div>
            <p className={`mt-3 text-3xl font-black ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 lg:flex-row">
        <label className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Tìm theo tên, mã hoặc mô tả..." className="h-10 w-full rounded-xl border border-zinc-800 bg-zinc-950 pl-10 pr-4 text-sm outline-none focus:border-brand-orange" />
        </label>
        <div className="flex rounded-xl border border-zinc-800 bg-zinc-950 p-1">
          {[['ALL', 'Tất cả'], ['SYSTEM', 'Hệ thống'], ['CUSTOM', 'Tùy chỉnh']].map(([value, label]) => (
            <button key={value} type="button" onClick={() => setRoleType(value)} className={`rounded-lg px-4 py-2 text-xs font-bold ${roleType === value ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}>{label}</button>
          ))}
        </div>
      </div>

      <AsyncState loading={state.loading} error={state.error} onRetry={load} empty={!filteredRoles.length} emptyMessage="Không tìm thấy vai trò">
        <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {filteredRoles.map(role => {
            const protectedRole = isProtectedRole(role);
            const criticalCount = role.permissions?.filter(permission => permission.riskLevel === 'CRITICAL').length || 0;
            return (
              <article key={role.id} className="flex min-h-72 flex-col rounded-2xl border border-zinc-800 bg-zinc-900 p-5 transition-colors hover:border-zinc-700">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${protectedRole ? 'border-sky-500/30 bg-sky-500/10 text-sky-300' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'}`}>
                        {protectedRole ? 'Hệ thống' : 'Tùy chỉnh'}
                      </span>
                      {criticalCount > 0 && <span className="rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10px] font-black text-red-300">{criticalCount} quyền trọng yếu</span>}
                    </div>
                    <h2 className="truncate text-lg font-black text-white">{role.name}</h2>
                    <p className="mt-1 font-mono text-[11px] text-brand-orange">{role.code}</p>
                  </div>
                  {protectedRole ? <LockKeyhole className="h-5 w-5 shrink-0 text-sky-400" /> : (
                    <div className="flex gap-2">
                      {canUpdateRoles && <button type="button" onClick={() => openModal(role)} className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-bold text-zinc-300 hover:bg-zinc-800">Sửa</button>}
                      {canDeleteRoles && <button type="button" onClick={() => handleDelete(role)} className="rounded-lg border border-red-500/20 px-3 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/10">Xóa</button>}
                    </div>
                  )}
                </div>
                <p className="mt-4 min-h-10 text-sm leading-5 text-zinc-400">{role.description || 'Chưa có mô tả trách nhiệm.'}</p>
                <div className="mt-5 border-t border-zinc-800 pt-4">
                  <div className="mb-3 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-zinc-500">
                    <span>Phạm vi được cấp</span><span>{role.permissions?.length || 0} quyền</span>
                  </div>
                  <div className="flex max-h-24 flex-wrap gap-1.5 overflow-hidden">
                    {(role.permissions || []).slice(0, 8).map(permission => (
                      <span key={permission.id} className={`rounded-lg border px-2 py-1 text-[10px] ${riskMeta(permission.riskLevel).className}`}>{permission.code}</span>
                    ))}
                    {(role.permissions?.length || 0) > 8 && <span className="rounded-lg border border-zinc-700 px-2 py-1 text-[10px] text-zinc-400">+{role.permissions.length - 8}</span>}
                    {!role.permissions?.length && <span className="text-xs italic text-zinc-600">Chưa cấp quyền nghiệp vụ</span>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </AsyncState>

      {editingRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-zinc-700 bg-zinc-950 shadow-2xl">
            <div className="flex items-start justify-between border-b border-zinc-800 p-5 md:p-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-orange">Chính sách truy cập</p>
                <h2 className="mt-1 text-xl font-black">{editingRole.id ? 'Cập nhật vai trò tùy chỉnh' : 'Tạo vai trò tùy chỉnh'}</h2>
              </div>
              <button type="button" onClick={closeModal} className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-900 hover:text-white"><X className="h-5 w-5" /></button>
            </div>

            <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[340px_1fr] lg:overflow-hidden">
              <aside className="space-y-5 border-b border-zinc-800 p-5 lg:overflow-y-auto lg:border-b-0 lg:border-r md:p-6">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Mã vai trò</label>
                  <Input value={formData.code} onChange={event => setFormData(current => ({ ...current, code: normalize(event.target.value).replace(/[^A-Z0-9_]/g, '') }))} required disabled={Boolean(editingRole.id)} placeholder="CUSTOM_CINEMA_OPERATOR" />
                  <p className="mt-2 text-[11px] leading-4 text-zinc-500">Role tùy chỉnh bắt buộc dùng tiền tố <span className="font-mono text-zinc-300">CUSTOM_</span>.</p>
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Tên hiển thị</label>
                  <Input value={formData.name} onChange={event => setFormData(current => ({ ...current, name: event.target.value }))} required placeholder="Điều phối rạp" />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-500">Trách nhiệm</label>
                  <textarea value={formData.description} onChange={event => setFormData(current => ({ ...current, description: event.target.value }))} maxLength={255} rows={4} placeholder="Mô tả phạm vi công việc và mục đích cấp quyền..." className="mt-1 w-full resize-none rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-sm outline-none focus:border-brand-orange" />
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
                  <div className="flex items-center justify-between"><span className="text-xs font-bold uppercase text-zinc-500">Đã chọn</span><strong className="text-2xl text-white">{formData.permissionIds.length}</strong></div>
                  {criticalSelectionCount > 0 && <p className="mt-3 flex gap-2 text-xs leading-5 text-red-300"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />Có {criticalSelectionCount} quyền tối quan trọng. Hãy áp dụng nguyên tắc bốn mắt khi cấp tài khoản.</p>}
                </div>
              </aside>

              <main className="flex min-h-[520px] flex-col overflow-hidden p-5 md:p-6">
                <div className="flex flex-col gap-3 xl:flex-row">
                  <label className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input value={permissionSearch} onChange={event => setPermissionSearch(event.target.value)} placeholder="Tìm mã hoặc tên quyền..." className="h-10 w-full rounded-xl border border-zinc-800 bg-zinc-900 pl-10 pr-4 text-sm outline-none focus:border-brand-orange" />
                  </label>
                  <select value={moduleFilter} onChange={event => setModuleFilter(event.target.value)} className="h-10 rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm text-zinc-300 outline-none">
                    <option value="ALL">Tất cả phân hệ</option>
                    {modules.map(moduleName => <option key={moduleName} value={moduleName}>{moduleName}</option>)}
                  </select>
                </div>
                <div className="mt-4 min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
                  {Object.entries(groupedPermissions).map(([moduleName, permissions]) => {
                    const delegable = permissions.filter(permission => permission.delegable);
                    const allSelected = delegable.length > 0 && delegable.every(permission => formData.permissionIds.includes(permission.id));
                    return (
                      <section key={moduleName} className="overflow-hidden rounded-2xl border border-zinc-800">
                        <div className="flex items-center justify-between bg-zinc-900 px-4 py-3">
                          <div><h3 className="text-sm font-black text-white">{moduleName}</h3><p className="text-[10px] text-zinc-500">{permissions.length} quyền trong phân hệ</p></div>
                          <button type="button" disabled={!delegable.length} onClick={() => toggleModule(moduleName)} className="text-xs font-bold text-brand-orange disabled:text-zinc-700">{allSelected ? 'Bỏ chọn nhóm' : 'Chọn nhóm'}</button>
                        </div>
                        <div className="grid gap-px bg-zinc-800 md:grid-cols-2">
                          {permissions.map(permission => {
                            const selected = formData.permissionIds.includes(permission.id);
                            const meta = riskMeta(permission.riskLevel);
                            return (
                              <button key={permission.id} type="button" disabled={!permission.delegable} onClick={() => togglePermission(permission)} className={`flex min-h-24 items-start gap-3 bg-zinc-950 p-4 text-left transition-colors ${permission.delegable ? 'hover:bg-zinc-900' : 'cursor-not-allowed opacity-45'}`}>
                                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${selected ? 'border-brand-orange bg-brand-orange text-zinc-950' : 'border-zinc-700'}`}>{selected && <Check className="h-3.5 w-3.5" />}</span>
                                <span className="min-w-0 flex-1">
                                  <span className="flex flex-wrap items-center gap-2"><strong className="text-xs text-zinc-200">{permission.name}</strong><span className={`rounded border px-1.5 py-0.5 text-[9px] ${meta.className}`}>{meta.label}</span></span>
                                  <span className="mt-1 block break-all font-mono text-[10px] text-brand-orange">{permission.code}</span>
                                  {!permission.delegable && <span className="mt-1 block text-[10px] text-zinc-500">Bạn không có quyền ủy quyền mục này</span>}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              </main>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-zinc-800 bg-zinc-900/60 p-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-2xl text-xs text-zinc-500">Thay đổi role sẽ thu hồi toàn bộ phiên đăng nhập của các tài khoản bị ảnh hưởng để quyền mới có hiệu lực ngay.</p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={closeModal} className="rounded-xl border border-zinc-700 px-4 py-2 text-sm font-bold text-zinc-300 hover:bg-zinc-800">Hủy</button>
                <button type="submit" disabled={saving} className="rounded-xl bg-brand-orange px-5 py-2 text-sm font-black text-zinc-950 disabled:opacity-50">{saving ? 'Đang áp dụng...' : 'Xem xét & áp dụng'}</button>
              </div>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
