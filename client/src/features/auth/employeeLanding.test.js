import { describe, expect, it } from 'vitest';
import {
  EMPLOYEE_LANDING_PATH,
  isFrontlineEmployeeRole,
  normalizeAuthRole,
} from './employeeLanding';

describe('employee landing', () => {
  it('sends frontline employees directly to ticket sales', () => {
    expect(EMPLOYEE_LANDING_PATH).toBe('/employee/ticket-sales');
  });

  it('accepts prefixed and unprefixed employee roles', () => {
    expect(isFrontlineEmployeeRole('EMPLOYEE')).toBe(true);
    expect(isFrontlineEmployeeRole('ROLE_EMPLOYEE')).toBe(true);
    expect(isFrontlineEmployeeRole('STAFF')).toBe(true);
    expect(isFrontlineEmployeeRole('ADMIN')).toBe(false);
    expect(normalizeAuthRole('ROLE_EMPLOYEE')).toBe('EMPLOYEE');
  });
});
