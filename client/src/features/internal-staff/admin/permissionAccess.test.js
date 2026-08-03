import { describe, expect, it } from 'vitest';
import {
  getAdminLandingPath,
  hasAdminAreaAccess,
  hasPermissionAccess
} from './permissionAccess';

describe('admin permission access', () => {
  it('recognizes only the protected administrator role as a global override', () => {
    expect(hasPermissionAccess('ROLE_ADMIN', [], 'CUSTOMER_UPDATE')).toBe(true);
    expect(hasPermissionAccess('CUSTOM_ROLE', ['PERM_ROOT_ACCESS'], 'ROLE_DELETE')).toBe(false);
  });

  it('requires a matching granular permission for a custom role', () => {
    expect(hasPermissionAccess('CUSTOM_ROLE', ['CUSTOMER_VIEW'], 'CUSTOMER_VIEW')).toBe(true);
    expect(hasPermissionAccess('CUSTOM_ROLE', ['CUSTOMER_VIEW'], 'EMPLOYEE_VIEW')).toBe(false);
    expect(hasAdminAreaAccess('CUSTOM_ROLE', ['CUSTOMER_VIEW'])).toBe(true);
  });

  it('selects a usable landing page for limited operational roles', () => {
    expect(getAdminLandingPath('CUSTOMER_MANAGER', ['CUSTOMER_VIEW'])).toBe('/admin/members');
    expect(getAdminLandingPath('ACCOUNTANT', ['PERM_VIEW_FINANCE'])).toBe('/admin/analytics');
    expect(getAdminLandingPath('ROLE_ADMIN', [])).toBe('/admin');
    expect(getAdminLandingPath('CUSTOM_ROLE', [])).toBe('/403');
  });

  it('routes identity operators to the account workspace', () => {
    expect(getAdminLandingPath('CUSTOM_IDENTITY_OPERATOR', ['ACCOUNT_VIEW']))
      .toBe('/admin/accounts');
  });
});
