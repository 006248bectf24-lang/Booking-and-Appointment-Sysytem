import { CheckCircle2, Mail, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  isStrongPassword,
  PasswordInput,
  PasswordStrengthChecklist,
} from '../components/PasswordInput';
import { useAuth } from '../context/AuthContext';
import { COMMON_TIMEZONES, detectBrowserTimezone } from '../data/timezones';
import { api, extractErrorMessage } from '../services/api';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [selectedRole, setSelectedRole] = useState<'CUSTOMER' | 'PROVIDER' | 'ADMIN'>('CUSTOMER');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRoleSelect = (role: 'CUSTOMER' | 'PROVIDER' | 'ADMIN') => {
    setSelectedRole(role);
    setEmail('');
    setPassword('');
    setError('');
  };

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

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="bg-white rounded-[2rem] border border-stone-200 shadow-xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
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
              Sign in as a Customer, Specialist Provider, or Platform Admin to access your
              booking dashboard.
            </p>
          </div>
        </div>

        <div className="md:col-span-7 p-8 sm:p-10 space-y-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Welcome back</h1>
            <p className="text-sm text-slate-500 mt-1">Sign in to manage your appointments.</p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(['CUSTOMER', 'PROVIDER', 'ADMIN'] as const).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => handleRoleSelect(role)}
                className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  selectedRole === role
                    ? 'bg-teal-900 text-white border-teal-900'
                    : 'bg-stone-50 text-slate-700 border-stone-200 hover:bg-teal-50 hover:text-teal-900'
                }`}
              >
                {role === 'CUSTOMER' ? 'Customer' : role === 'PROVIDER' ? 'Provider' : 'Admin'}
              </button>
            ))}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {selectedRole === 'CUSTOMER'
                  ? 'Customer Email'
                  : selectedRole === 'PROVIDER'
                    ? 'Provider Email'
                    : 'Admin Email'}
              </label>
              <input
                type="email"
                required
                autoComplete="off"
                placeholder="you@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <PasswordInput
              label="Password"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
            />

            <div className="flex justify-end">
              <Link
                to="/forgot-password"
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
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

          <p className="text-center text-xs text-slate-500 pt-2">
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
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<'CUSTOMER' | 'PROVIDER'>('CUSTOMER');
  const [timezone, setTimezone] = useState(detectBrowserTimezone());
  const [category, setCategory] = useState('Clinic');
  const [location, setLocation] = useState('Online');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isStrongPassword(password)) {
      setError(
        'Please choose a strong password with uppercase, lowercase, number, special character, and at least 8 characters.',
      );
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    setLoading(true);
    try {
      const user = await register({
        name,
        email,
        password,
        confirmPassword,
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
              Use your active Gmail or verified email address so booking confirmations and password
              reset links reach your inbox reliably.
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
                placeholder="Ayesha Khan"
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Active Email Address (e.g. Gmail)
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="yourname@gmail.com"
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Must be a real active email domain (used for reminders &amp; password recovery).
              </p>
            </div>

            <PasswordInput
              label="Password"
              value={password}
              onChange={setPassword}
              placeholder="e.g. MyBooking@2026"
              autoComplete="new-password"
            />

            <PasswordStrengthChecklist password={password} />

            <div>
              <PasswordInput
                label="Confirm Password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                placeholder="Re-enter your password"
                autoComplete="new-password"
              />
              {confirmPassword.length > 0 && (
                <p
                  className={`text-xs font-semibold mt-1 ${
                    passwordsMatch ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {passwordsMatch ? 'Passwords match' : 'Passwords do not match'}
                </p>
              )}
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

          <p className="text-center text-xs text-slate-500">
            Already have an account?{' '}
            <Link to="/login" className="text-teal-800 font-bold hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [emailConfigured, setEmailConfigured] = useState(true);
  const [devToken, setDevToken] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/auth/forgot-password', { email });
      setMessage(data.message);
      setEmailConfigured(Boolean(data.emailConfigured));
      if (data.devResetToken) setDevToken(data.devResetToken);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not process request'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white rounded-3xl border border-stone-200 p-8 space-y-5 shadow-lg">
        <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 text-teal-800 flex items-center justify-center">
          <Mail className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Forgot Password</h1>
          <p className="text-sm text-slate-500 mt-1">
            Enter your registered email address (e.g. your Gmail). We will send a reset link and
            token to your inbox.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
            {error}
          </div>
        )}

        {message && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-2">
            <div className="font-semibold">{message}</div>
            {!emailConfigured && devToken && (
              <div className="pt-2 border-t border-emerald-200 space-y-1.5">
                <p className="text-emerald-800">
                  SMTP is not configured in local dev yet, so you can open the reset link directly:
                </p>
                <Link
                  to={`/reset-password?token=${devToken}`}
                  className="inline-block px-4 py-2 rounded-xl bg-teal-900 text-white font-bold hover:bg-teal-800 transition"
                >
                  Open Reset Password Page →
                </Link>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Registered Email</label>
            <input
              type="email"
              required
              placeholder="yourname@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-2xl bg-teal-900 hover:bg-teal-800 text-white text-sm font-bold shadow-sm transition cursor-pointer"
          >
            {loading ? 'Sending Reset Email...' : 'Send Reset Link'}
          </button>
        </form>

        <p className="text-center text-xs text-slate-500">
          Remembered it?{' '}
          <Link to="/login" className="text-teal-800 font-bold hover:underline">
            Back to Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!isStrongPassword(newPassword)) {
      setError('Password must meet all strong password requirements.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New Password and Confirm Password do not match.');
      return;
    }

    setLoading(true);
    try {
      const { data } = await api.post('/auth/reset-password', {
        token,
        newPassword,
        confirmPassword,
      });
      setSuccessMsg(data.message);
    } catch (err) {
      setError(extractErrorMessage(err, 'Reset failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white rounded-3xl border border-stone-200 p-8 space-y-5 shadow-lg">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Set New Password</h1>
          <p className="text-sm text-slate-500 mt-1">
            Create a strong password to regain access to your account.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
            {error}
          </div>
        )}

        {successMsg ? (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm space-y-3 text-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="font-semibold">{successMsg}</p>
            <Link
              to="/login"
              className="inline-block w-full py-2.5 rounded-xl bg-teal-900 text-white text-xs font-bold hover:bg-teal-800 transition"
            >
              Sign In with New Password
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Reset Token</label>
              <input
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste reset token"
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <PasswordInput
              label="New Password"
              value={newPassword}
              onChange={setNewPassword}
              autoComplete="new-password"
            />

            <PasswordStrengthChecklist password={newPassword} />

            <div>
              <PasswordInput
                label="Confirm New Password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                autoComplete="new-password"
              />
              {confirmPassword.length > 0 && (
                <p
                  className={`text-xs font-semibold mt-1 ${
                    passwordsMatch ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {passwordsMatch ? 'Passwords match' : 'Passwords do not match'}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-2xl bg-teal-900 hover:bg-teal-800 text-white text-sm font-bold shadow-sm transition cursor-pointer"
            >
              {loading ? 'Resetting...' : 'Reset Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function ProfileSettingsPage() {
  const { user, refreshUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [timezone, setTimezone] = useState(user?.timezone || detectBrowserTimezone());
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');
    try {
      await api.patch('/auth/profile', { name, avatarUrl, timezone });
      if (refreshUser) await refreshUser();
      setMessage('Profile updated successfully.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update profile'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <div className="bg-white rounded-3xl border border-stone-200 p-8 space-y-5 shadow-lg">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Profile Settings</h1>
          <p className="text-sm text-slate-500 mt-1">
            Update your display name, avatar URL, and personal timezone.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
            {error}
          </div>
        )}
        {message && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Avatar URL</label>
            <input
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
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

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-2xl bg-teal-900 hover:bg-teal-800 text-white text-sm font-bold shadow-sm transition cursor-pointer"
          >
            {loading ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
}