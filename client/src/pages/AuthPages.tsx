import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { COMMON_TIMEZONES, detectBrowserTimezone } from '../data/timezones';
import { api, extractErrorMessage } from '../services/api';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const user = await login(email, password);
      if (user.role === 'PROVIDER') navigate('/provider/dashboard');
      else if (user.role === 'ADMIN') navigate('/admin');
      else navigate('/');
    } catch (err) {
      setError(extractErrorMessage(err, 'Login failed'));
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="bg-white rounded-[2rem] border border-stone-200 shadow-xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left Editorial Photo Panel */}
        <div className="hidden md:block md:col-span-5 relative bg-teal-950 text-white">
          <img
            src="/images/hero-lounge.jpg"
            alt="AppointFlow Lounge"
            className="w-full h-full object-cover opacity-75"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-teal-950 via-teal-950/50 to-transparent p-8 flex flex-col justify-end space-y-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Sparkles className="w-3.5 h-3.5" /> AppointFlow Concierge
            </span>
            <h2 className="text-2xl font-bold font-display leading-snug">
              Every appointment synchronized across timezones.
            </h2>
            <p className="text-xs text-teal-100 leading-relaxed">
              Sign in as a Customer, Specialist Provider, or Platform Admin to explore the live
              booking workflow.
            </p>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="md:col-span-7 p-8 sm:p-10 space-y-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Welcome back</h1>
            <p className="text-sm text-slate-500 mt-1">Sign in to manage your appointments.</p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>
            <div className="flex justify-end">
              <Link to="/forgot-password" className="text-xs font-semibold text-teal-700 hover:underline">
                Forgot password?
              </Link>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-2xl bg-teal-900 hover:bg-teal-800 text-white text-sm font-bold shadow-sm transition cursor-pointer"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="pt-4 border-t border-stone-100">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              Quick Demo Accounts (Seeded)
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('customer@appointflow.dev', 'Customer123!')}
                className="px-2.5 py-2 rounded-xl bg-stone-100 hover:bg-teal-50 hover:text-teal-900 text-xs font-bold text-slate-700 transition cursor-pointer"
              >
                Customer
              </button>
              <button
                type="button"
                onClick={() => fillDemo('dr.sara@appointflow.dev', 'Provider123!')}
                className="px-2.5 py-2 rounded-xl bg-stone-100 hover:bg-teal-50 hover:text-teal-900 text-xs font-bold text-slate-700 transition cursor-pointer"
              >
                Provider
              </button>
              <button
                type="button"
                onClick={() => fillDemo('admin@appointflow.dev', 'Admin123!')}
                className="px-2.5 py-2 rounded-xl bg-stone-100 hover:bg-teal-50 hover:text-teal-900 text-xs font-bold text-slate-700 transition cursor-pointer"
              >
                Admin
              </button>
            </div>
          </div>

          <p className="text-center text-xs text-slate-500">
            New here?{' '}
            <Link to="/register" className="text-teal-800 font-bold hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'CUSTOMER' | 'PROVIDER'>('CUSTOMER');
  const [timezone, setTimezone] = useState(detectBrowserTimezone());
  const [category, setCategory] = useState('Clinic');
  const [location, setLocation] = useState('Online');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const user = await register({
        name,
        email,
        password,
        role,
        timezone,
        ...(role === 'PROVIDER'
          ? { providerDetails: { displayName: name, category, location } }
          : {}),
      });
      navigate(user.role === 'PROVIDER' ? '/provider/dashboard' : '/');
    } catch (err) {
      setError(extractErrorMessage(err, 'Registration failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="bg-white rounded-[2rem] border border-stone-200 shadow-xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <div className="hidden md:block md:col-span-5 relative bg-teal-950 text-white">
          <img
            src="/images/provider-salon.jpg"
            alt="Studio space"
            className="w-full h-full object-cover opacity-75"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-teal-950 via-teal-950/50 to-transparent p-8 flex flex-col justify-end space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Join AppointFlow
            </span>
            <h2 className="text-2xl font-bold font-display leading-snug">
              Book top specialists or launch your studio calendar.
            </h2>
            <p className="text-xs text-teal-100 leading-relaxed">
              Your timezone preferences travel with you automatically on every booking and
              reminder.
            </p>
          </div>
        </div>

        <div className="md:col-span-7 p-8 sm:p-10 space-y-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Create your account</h1>
            <p className="text-sm text-slate-500 mt-1">Join as a customer or service provider.</p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {(['CUSTOMER', 'PROVIDER'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  className={`py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    role === r
                      ? 'bg-teal-900 text-white border-teal-900 shadow-xs'
                      : 'bg-white text-slate-600 border-stone-200 hover:border-teal-300'
                  }`}
                >
                  {r === 'CUSTOMER' ? 'Book Appointments' : 'Offer Services'}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Timezone</label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
              >
                {!COMMON_TIMEZONES.some((t) => t.value === timezone) && (
                  <option value={timezone}>{timezone}</option>
                )}
                {COMMON_TIMEZONES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {role === 'PROVIDER' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
                  <input
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Location</label>
                  <input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-2xl bg-teal-900 hover:bg-teal-800 text-white text-sm font-bold shadow-sm transition cursor-pointer"
            >
              {loading ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [devToken, setDevToken] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data } = await api.post('/auth/forgot-password', { email });
    setMessage(data.message);
    if (data.devResetToken) setDevToken(data.devResetToken);
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white rounded-3xl border border-stone-200 p-8 space-y-4 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Forgot Password</h1>
        {message && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs space-y-1">
            <div>{message}</div>
            {devToken && (
              <div>
                Dev Reset Link:{' '}
                <Link to={`/reset-password?token=${devToken}`} className="underline font-bold">
                  Reset Now
                </Link>
              </div>
            )}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="email"
            required
            placeholder="Your account email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
          />
          <button className="w-full py-2.5 rounded-xl bg-teal-900 text-white text-sm font-semibold">
            Send Reset Link
          </button>
        </form>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [status, setStatus] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/auth/reset-password', { token, newPassword });
      setStatus(data.message);
    } catch (err) {
      setStatus(extractErrorMessage(err, 'Reset failed'));
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white rounded-3xl border border-stone-200 p-8 space-y-4 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Reset Password</h1>
        {status && <div className="p-3 rounded-xl bg-stone-100 text-xs">{status}</div>}
        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            required
            placeholder="Reset token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            placeholder="New password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm"
          />
          <button className="w-full py-2.5 rounded-xl bg-teal-900 text-white text-sm font-semibold">
            Update Password
          </button>
        </form>
      </div>
    </div>
  );
}

export function ProfileSettingsPage() {
  const { user, refreshMe, setTimezone } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [tz, setTz] = useState(user?.timezone || 'UTC');
  const [saved, setSaved] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.patch('/auth/profile', { name, avatarUrl, timezone: tz });
    setTimezone(tz);
    await refreshMe();
    setSaved('Profile updated successfully.');
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-10">
      <form
        onSubmit={handleSave}
        className="bg-white rounded-3xl border border-stone-200 p-8 space-y-4 shadow-sm"
      >
        <h1 className="text-xl font-bold text-slate-900">Account Settings</h1>
        {saved && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
            {saved}
          </div>
        )}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Avatar URL</label>
          <input
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            className="w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Personal Timezone
          </label>
          <select
            value={tz}
            onChange={(e) => setTz(e.target.value)}
            className="w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm"
          >
            {COMMON_TIMEZONES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <button className="px-6 py-2.5 rounded-full bg-teal-900 hover:bg-teal-800 text-white text-sm font-semibold">
          Save Changes
        </button>
      </form>
    </div>
  );
}
