import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Users, HardHat, Layers, MapPin, IndianRupee, CalendarCheck, FileText,
  CreditCard, MessageSquareWarning, BarChart3, Shuffle, Star, Bell, Settings, ShieldCheck, ScrollText,
  LogOut, UserCircle, KeyRound, ChevronsLeft, ChevronsRight, Building2, UserCog } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { ROLE_LABEL } from './ui';

export const NAV = [
  { group: 'Overview', items: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, module: 'dashboard' },
    { to: '/reports', label: 'Reports', icon: BarChart3, module: 'reports' },
  ] },
  { group: 'Platform', items: [
    { to: '/companies', label: 'Companies', icon: Building2, module: 'companies' },
  ] },
  { group: 'People', items: [
    { to: '/customers', label: 'Customers', icon: Users, module: 'customers' },
    { to: '/professionals', label: 'Professionals', icon: HardHat, module: 'professionals' },
    { to: '/admins', label: 'Users', icon: ShieldCheck, module: 'admins' },
    { to: '/roles', label: 'Roles & Access', icon: UserCog, module: 'admins' },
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
  const { admin, logout, can, isSuper, allCompanies, companies, switchCompany } = useAuth();
  const company = admin.company;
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
          {company && !company.logoUrl
            ? <><b className="logo-full company-name">{company.name}</b><div className="logo-mini letter">{company.name[0]}</div></>
            : <><img className="logo-full" src={company?.logoUrl || '/logo.png'} alt={company?.name || 'CoreCraft'} />
              <div className={`logo-mini ${company && company.logoUrl !== '/logo.png' ? 'letter' : ''}`} aria-label={company?.name || 'CoreCraft'}>{company && company.logoUrl !== '/logo.png' ? company.name[0] : ''}</div></>}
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
            {isSuper ? (
              <select className="input company-switch" value={company?.id || ''} onChange={(e) => switchCompany(e.target.value)} title="Company">
                <option value="">All companies</option>
                {companies.map((c) => <option key={c._id} value={c._id}>{c.name}{c.isActive ? '' : ' (inactive)'}</option>)}
              </select>
            ) : <b className="company-tag">{company?.name}</b>}
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 600 }} title={admin.roleName}>{admin.name}</div>
            </div>
            <div className="avatar">{admin.name[0]}</div>
          </div>
        </header>
        <main className="content">
          {allCompanies && current?.module !== 'companies' && <div className="notice">Showing all companies (view only). Choose a company at the top to add or change records.</div>}
          <Outlet />
        </main>
      </div>
    </div>
  );
}

