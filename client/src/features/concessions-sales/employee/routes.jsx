/* eslint-disable react-refresh/only-export-components */
import { lazy, Suspense } from 'react';
import { PageLoader } from '@/components/common/RouteGuards';

const EmployeePOSView = lazy(() => import('./pages/EmployeePOSPage'));
const EmployeeTicketSalesPage = lazy(() => import('./pages/EmployeeTicketSalesPage'));

const lazyPage = Page => (
    <Suspense fallback={<PageLoader />}>
        <Page />
    </Suspense>
);

export const employeeConcessionRoutes = [
    { index: true, element: lazyPage(EmployeeTicketSalesPage) },
    { path: 'pos', element: lazyPage(EmployeeTicketSalesPage) },
    { path: 'ticket-sales', element: lazyPage(EmployeeTicketSalesPage) },
    { path: 'concessions', element: lazyPage(EmployeePOSView) }
];
