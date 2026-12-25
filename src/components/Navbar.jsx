import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Sparkles,
  Home,
  Search,
  BookOpen,
  Users,
  MessageSquare,
  PlusCircle,
  User,
  ShieldAlert,
  Menu,
  X,
  LogOut,
  LogIn,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/explore', label: 'Explore Characters', icon: Search },
  { to: '/anime', label: 'Anime Database', icon: BookOpen },
  { to: '/communities', label: 'Communities', icon: Users },
  { to: '/chats', label: 'Group Chats', icon: MessageSquare },
  { to: '/create', label: 'Create Character', icon: PlusCircle },
  { to: '/profile', label: 'My Profile', icon: User },
];

export default function Navbar() {
  const { user, logout, openAuthModal } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const linkClass = ({ isActive }) =>
    `flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition ${
      isActive
        ? 'bg-purple-500/20 text-purple-200 border border-purple-400/40 shadow-[0_0_20px_rgba(168,85,247,0.2)]'
        : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
    }`;

  return (
    <header className="sticky top-0 z-40 glass-nav">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-500 via-indigo-500 to-sky-400 flex items-center justify-center shadow-lg shadow-purple-500/30">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <span className="font-display text-xl font-bold tracking-tight neon-text">
            AnimeVerse
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-1 overflow-x-auto">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={linkClass}>
              <Icon className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">{label}</span>
            </NavLink>
          ))}
          {user?.role === 'admin' && (
            <NavLink to="/admin" className={linkClass}>
              <ShieldAlert className="w-4 h-4 text-sky-400 shrink-0" />
              <span className="whitespace-nowrap text-sky-200">Admin</span>
            </NavLink>
          )}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                to="/profile"
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition"
              >
                <div className="w-6 h-6 rounded-full bg-gradient-to-br from-purple-500 to-sky-400 flex items-center justify-center text-xs font-bold overflow-hidden">
                  {user.avatar_url ? (
                    <img src={user.avatar_url} alt={user.username} className="w-full h-full object-cover" />
                  ) : (
                    user.username[0]?.toUpperCase()
                  )}
                </div>
                <span className="text-sm font-medium text-slate-100">{user.username}</span>
                {user.role === 'admin' && (
                  <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/30">
                    Admin
                  </span>
                )}
              </Link>
              <button
                onClick={logout}
                className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-200 border border-white/10 transition"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => openAuthModal('login')}
              className="hidden sm:flex items-center gap-1.5 btn-primary text-white text-sm font-semibold px-4 py-2 rounded-xl"
            >
              <LogIn className="w-4 h-4" />
              Sign In
            </button>
          )}

          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden p-2 rounded-xl bg-white/5 border border-white/10 text-slate-200"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-white/10 bg-[#0b0817]/95 px-4 py-3 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={linkClass}
              onClick={() => setMobileOpen(false)}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </NavLink>
          ))}
          {user?.role === 'admin' && (
            <NavLink to="/admin" className={linkClass} onClick={() => setMobileOpen(false)}>
              <ShieldAlert className="w-4 h-4 text-sky-400" />
              <span className="text-sky-200">Admin Dashboard</span>
            </NavLink>
          )}
          <div className="pt-2 border-t border-white/10 flex items-center justify-between">
            {user ? (
              <>
                <span className="text-sm text-slate-300">Signed in as @{user.username}</span>
                <button
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                  }}
                  className="text-xs px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-200 border border-rose-400/30"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <button
                onClick={() => {
                  openAuthModal('login');
                  setMobileOpen(false);
                }}
                className="w-full btn-primary text-white text-sm font-semibold py-2 rounded-xl"
              >
                Sign In / Sign Up
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
