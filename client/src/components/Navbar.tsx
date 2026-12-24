import { Globe, LogOut, ShieldCheck, Sparkles, User as UserIcon } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import logoSvg from '../assets/logo.svg';
import { useAuth } from '../context/AuthContext';
import { COMMON_TIMEZONES } from '../data/timezones';

export function Navbar() {
  const { user, timezone, setTimezone, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const navLinkClass = (path: string) =>
    `text-sm font-semibold px-3.5 py-2 rounded-full transition-all ${
      location.pathname === path
        ? 'bg-teal-900 text-white shadow-sm'
        : 'text-slate-600 hover:text-teal-900 hover:bg-teal-50/80'
    }`;

  return (
    <header className="sticky top-0 z-30 glass-panel border-b border-stone-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-18 flex items-center justify-between gap-4">
        <div className="flex items-center gap-7">
          <Link to="/" className="flex items-center gap-2.5 group">
            <img
              src={logoSvg}
              alt="AppointFlow"
              className="w-9 h-9 rounded-xl shadow-sm group-hover:scale-105 transition-transform"
            />
            <div className="leading-tight">
              <span className="font-bold text-slate-900 text-lg tracking-tight block">
                Appoint<span className="text-teal-700">Flow</span>
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-widest text-amber-700 hidden sm:block">
                Concierge Booking
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1.5">
            <Link to="/" className={navLinkClass('/')}>
              Explore Providers
            </Link>
            {user?.role === 'CUSTOMER' && (
              <Link to="/my-bookings" className={navLinkClass('/my-bookings')}>
                My Bookings
              </Link>
            )}
            {user?.role === 'PROVIDER' && (
              <Link to="/provider/dashboard" className={navLinkClass('/provider/dashboard')}>
                Provider Studio
              </Link>
            )}
            {user?.role === 'ADMIN' && (
              <Link to="/admin" className={navLinkClass('/admin')}>
                Admin Console
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="hidden sm:flex items-center gap-1.5 bg-stone-100/90 hover:bg-stone-100 px-3 py-1.5 rounded-full border border-stone-200/90 transition">
            <Globe className="w-3.5 h-3.5 text-teal-700" />
            <select
              aria-label="Display Timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none max-w-[175px] cursor-pointer"
            >
              {!COMMON_TIMEZONES.some((t) => t.value === timezone) && (
                <option value={timezone}>{timezone}</option>
              )}
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>

          {user ? (
            <div className="flex items-center gap-2">
              <Link
                to="/profile"
                className="flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-stone-200 bg-white hover:border-teal-300 text-sm font-semibold text-slate-800 shadow-xs transition"
              >
                {user.role === 'ADMIN' ? (
                  <ShieldCheck className="w-4 h-4 text-teal-700" />
                ) : (
                  <UserIcon className="w-4 h-4 text-teal-700" />
                )}
                <span className="hidden sm:inline">{user.name}</span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200/70">
                  {user.role}
                </span>
              </Link>
              <button
                onClick={handleLogout}
                title="Sign out"
                className="p-2 rounded-full text-slate-500 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="text-sm font-semibold text-slate-700 hover:text-teal-800 px-3.5 py-2 rounded-full hover:bg-stone-100 transition"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-1.5 text-sm font-semibold bg-gradient-to-r from-teal-700 to-emerald-700 hover:from-teal-800 hover:to-emerald-800 text-white px-4 py-2 rounded-full shadow-sm hover:shadow transition"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" /> Get Started
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
