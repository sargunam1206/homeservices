import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import Layout, { NAV } from './components/Layout';
import Login from './pages/Login';
import { Profile, ChangePassword } from './pages/Account';
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Customers = lazy(() => import('./pages/Customers'));
const Professionals = lazy(() => import('./pages/Professionals'));
const Categories = lazy(() => import('./pages/Categories'));
const ServiceAreas = lazy(() => import('./pages/ServiceAreas'));
const Pricing = lazy(() => import('./pages/Pricing'));
const Bookings = lazy(() => import('./pages/Bookings'));
const Quotations = lazy(() => import('./pages/Quotations'));
const Payments = lazy(() => import('./pages/Payments'));
const Complaints = lazy(() => import('./pages/Complaints'));
const Reports = lazy(() => import('./pages/Reports'));
const Matching = lazy(() => import('./pages/Matching'));
const Reviews = lazy(() => import('./pages/Reviews'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Content = lazy(() => import('./pages/Content'));
const AdminUsers = lazy(() => import('./pages/AdminUsers'));
const Roles = lazy(() => import('./pages/Roles'));
const AuditLog = lazy(() => import('./pages/AuditLog'));
const Companies = lazy(() => import('./pages/Companies'));

const PAGES = {
  '/': Dashboard, '/customers': Customers, '/professionals': Professionals, '/categories': Categories,
  '/service-areas': ServiceAreas, '/pricing': Pricing, '/bookings': Bookings, '/quotations': Quotations,
  '/payments': Payments, '/complaints': Complaints, '/reports': Reports, '/matching': Matching,
  '/reviews': Reviews, '/notifications': Notifications, '/content': Content, '/admins': AdminUsers, '/roles': Roles, '/audit-log': AuditLog, '/companies': Companies,
};

function Protected({ children }) {
  const { admin, loading } = useAuth();
  if (loading) return null;
  return admin ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected><Layout /></Protected>}>
        {NAV.flatMap((g) => g.items).map((i) => {
          const Page = PAGES[i.to];
          return <Route key={i.to} path={i.to} element={<Suspense fallback={<div className="card">Loading…</div>}><Page /></Suspense>} />;
        })}
        <Route path="/profile" element={<Profile />} />
        <Route path="/change-password" element={<ChangePassword />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}


