import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Users, HardHat, Layers, MapPin, IndianRupee, CalendarCheck, FileText,
  CreditCard, MessageSquareWarning, BarChart3, Shuffle, Star, Bell, Settings, ShieldCheck, ScrollText,
  LogOut, UserCircle, KeyRound, ChevronsLeft, ChevronsRight,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { ROLE_LABEL } from './ui';

export const NAV = [
  { group: 'Overview', items: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, module: 'dashboard' },
    { to: '/reports', label: 'Reports', icon: BarChart3, module: 'reports' },
  ] },
  { group: 'People', items: [
    { to: '/customers', label: 'Customers', icon: Users, module: 'customers' },
    { to: '/professionals', label: 'Professionals', icon: HardHat, module: 'professionals' },
    { to: '/admins', label: 'Admin Users', icon: ShieldCheck, module: 'admins' },
  ] },
  { group: 'Catalog', items: [
    { to: '/categories', label: 'Service Categories', icon: Layers, module: 'categories' },
    { to: '/service-areas', label: 'Service Areas', icon: MapPin, module: 'serviceAreas' },
    { to: '/pricing', label: 'Pricing', icon: IndianRupee, module: 'pricing' },
  ] },
  { group: 'Operations', items: [
    { to: '/bookings', label: 'Bookings', icon: CalendarCheck, module: 'bookings' },
    { to: '/quotations', label: 'Enquiries & Quotes', icon: FileText, module: 'quotations' },
    { to: '/payments', label: 'Payments', icon: CreditCard, module: 'payments' },
    { to: '/complaints', label: 'Complaints', icon: MessageSquareWarning, module: 'complaints' },
    { to: '/reviews', label: 'Reviews', icon: Star, module: 'reviews' },
  ] },
  { group: 'Settings', items: [
    { to: '/matching', label: 'Matching Rules', icon: Shuffle, module: 'matching' },
    { to: '/notifications', label: 'Notifications', icon: Bell, module: 'notifications' },
    { to: '/content', label: 'App Content', icon: Settings, module: 'content' },
    { to: '/audit-log', label: 'Audit Log', icon: ScrollText, module: 'admins' },
  ] },
];

const EXTRA_TITLES = { '/profile': 'My Profile', '/change-password': 'Change Password' };

export default function Layout() {
  const { admin, logout, can } = useAuth();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(localStorage.getItem('cc_collapsed') === '1');
  const toggle = () => setCollapsed((c) => { localStorage.setItem('cc_collapsed', c ? '0' : '1'); return !c; });

  const all = NAV.flatMap((g) => g.items);
  const current = all.find((i) => (i.to === '/' ? pathname === '/' : pathname.startsWith(i.to)));
  const title = current?.label || EXTRA_TITLES[pathname] || 'CoreCraft Admin';
  const Link = ({ to, icon: Icon, label, end }) => (
    <NavLink to={to} end={end} title={collapsed ? label : undefined}><Icon size={18} /><span className="label">{label}</span></NavLink>
  );

  return (
    <div className="app">
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
        <div className="brand">
          <img className="logo-full" src="/logo.png" alt="CoreCraft - Trust is our Core" /><div className="logo-mini" aria-label="CoreCraft" />
          <button className="collapse-btn" onClick={toggle} title={collapsed ? 'Expand menu' : 'Collapse menu'}>
            {collapsed ? <ChevronsRight size={20} /> : <ChevronsLeft size={20} />}
          </button>
        </div>
        <nav className="nav">
          {NAV.map((g) => {
            const items = g.items.filter((i) => can(i.module));
            if (!items.length) return null;
            return (
              <div key={g.group}>
                <div className="nav-group">{g.group}</div>
                {items.map((i) => <Link key={i.to} {...i} end={i.to === '/'} />)}
              </div>
            );
          })}
        </nav>
        <div className="side-foot">
          <Link to="/profile" icon={UserCircle} label="My profile" />
          <Link to="/change-password" icon={KeyRound} label="Change password" />
          <button className="logout" onClick={logout} title={collapsed ? 'Logout' : undefined}><LogOut size={18} /><span className="label">Logout</span></button>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <h1>{title}</h1>
          <div className="user">
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 600 }}>{admin.name}</div>
              <small style={{ color: 'var(--muted)' }}>{ROLE_LABEL[admin.role]}</small>
            </div>
            <div className="avatar">{admin.name[0]}</div>
          </div>
        </header>
        <main className="content"><Outlet /></main>
      </div>
    </div>
  );
}

