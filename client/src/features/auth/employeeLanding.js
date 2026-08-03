import { routePaths } from '@/routes/routePaths';

export const EMPLOYEE_LANDING_PATH = routePaths.employee.ticketSales;

export const normalizeAuthRole = role => String(role || '').replace(/^ROLE_/, '');

export const isFrontlineEmployeeRole = role => [
  'EMPLOYEE',
  'STAFF',
].includes(normalizeAuthRole(role));
