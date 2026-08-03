import EmployeePOSView from './pages/EmployeePOSPage';
import EmployeeTicketSalesPage from './pages/EmployeeTicketSalesPage';

export const employeeConcessionRoutes = [
    { index: true, element: <EmployeeTicketSalesPage /> },
    { path: 'pos', element: <EmployeeTicketSalesPage /> },
    { path: 'ticket-sales', element: <EmployeeTicketSalesPage /> },
    { path: 'concessions', element: <EmployeePOSView /> }
];
