import { DateTime } from 'luxon';
import { useEffect, useState } from 'react';
import { StatusBadge } from '../components/StatusBadge';
import { api, extractErrorMessage } from '../services/api';

export function AdminDashboardPage() {
  const [tab, setTab] = useState<'providers' | 'bookings' | 'users' | 'emails'>('providers');
  const [stats, setStats] = useState<any>({});
  const [providers, setProviders] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [emails, setEmails] = useState<any[]>([]);
  const [feedback, setFeedback] = useState<string>('');

  const loadAll = async () => {
    try {
      const [sRes, pRes, bRes, uRes, eRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/providers'),
        api.get('/admin/bookings'),
        api.get('/admin/users'),
        api.get('/admin/emails'),
      ]);
      setStats(sRes.data.stats || {});
      setProviders(pRes.data.providers || []);
      setBookings(bRes.data.bookings || []);
      setUsers(uRes.data.users || []);
      setEmails(eRes.data.emails || []);
    } catch (err) {
      setFeedback(extractErrorMessage(err, 'Failed to load admin data'));
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleApproval = async (providerId: string, approvalStatus: 'APPROVED' | 'REJECTED') => {
    await api.patch(`/admin/providers/${providerId}/approval`, { approvalStatus });
    await loadAll();
  };

  const handleToggleUser = async (userId: string, currentActive: boolean) => {
    await api.patch(`/admin/users/${userId}`, { isActive: !currentActive });
    await loadAll();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin Control Center</h1>
        <p className="text-sm text-slate-500">
          Approve service providers, audit platform bookings, manage users, and inspect email logs.
        </p>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-sm">
          {feedback}
        </div>
      )}

      {/* Platform KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-stone-200 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Total Users</div>
          <div className="text-3xl font-extrabold text-slate-900 mt-1">{stats.totalUsers ?? 0}</div>
        </div>
        <div className="bg-white p-5 rounded-3xl border border-stone-200 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Pending Approvals</div>
          <div className="text-3xl font-extrabold text-amber-600 mt-1">
            {stats.pendingProviders ?? 0}
          </div>
        </div>
        <div className="bg-white p-5 rounded-3xl border border-stone-200 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Approved Providers</div>
          <div className="text-3xl font-extrabold text-emerald-700 mt-1">
            {stats.approvedProviders ?? 0}
          </div>
        </div>
        <div className="bg-gradient-to-br from-teal-900 to-emerald-800 text-white p-5 rounded-3xl shadow-sm">
          <div className="text-xs font-semibold text-teal-100">Total Bookings</div>
          <div className="text-3xl font-extrabold mt-1">
            {stats.totalBookings ?? 0}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['providers', 'Providers Approval'],
            ['bookings', 'All Bookings'],
            ['users', 'Users'],
            ['emails', 'Notification Logs'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-5 py-2 rounded-full text-sm font-bold transition cursor-pointer ${
              tab === k
                ? 'bg-teal-900 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-stone-200 hover:border-teal-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'providers' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-400 border-b border-slate-200 bg-slate-50">
              <tr>
                <th className="p-4">Provider</th>
                <th className="p-4">Category</th>
                <th className="p-4">Timezone</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {providers.map((p) => (
                <tr key={p._id}>
                  <td className="p-4">
                    <div className="font-semibold text-slate-900">{p.displayName}</div>
                    <div className="text-xs text-slate-500">{p.userId?.email}</div>
                  </td>
                  <td className="p-4">{p.category}</td>
                  <td className="p-4 text-xs text-slate-600">{p.timezone}</td>
                  <td className="p-4">
                    <StatusBadge status={p.approvalStatus} />
                  </td>
                  <td className="p-4 text-right space-x-2">
                    {p.approvalStatus !== 'APPROVED' && (
                      <button
                        onClick={() => handleApproval(p._id, 'APPROVED')}
                        className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                      >
                        Approve
                      </button>
                    )}
                    {p.approvalStatus !== 'REJECTED' && (
                      <button
                        onClick={() => handleApproval(p._id, 'REJECTED')}
                        className="px-3 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
                      >
                        Reject
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'bookings' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-400 border-b border-slate-200 bg-slate-50">
              <tr>
                <th className="p-4">UTC Start</th>
                <th className="p-4">Customer</th>
                <th className="p-4">Provider</th>
                <th className="p-4">Service</th>
                <th className="p-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bookings.map((b) => (
                <tr key={b._id}>
                  <td className="p-4 text-xs font-mono">
                    {DateTime.fromISO(b.startTimeUtc).toUTC().toFormat('yyyy-MM-dd HH:mm')}Z
                  </td>
                  <td className="p-4">{b.customerId?.name}</td>
                  <td className="p-4">{b.providerId?.displayName}</td>
                  <td className="p-4">{b.serviceNameSnapshot}</td>
                  <td className="p-4">
                    <StatusBadge status={b.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'users' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-400 border-b border-slate-200 bg-slate-50">
              <tr>
                <th className="p-4">Name</th>
                <th className="p-4">Email</th>
                <th className="p-4">Role</th>
                <th className="p-4">Timezone</th>
                <th className="p-4">Active</th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u._id}>
                  <td className="p-4 font-medium">{u.name}</td>
                  <td className="p-4 text-slate-600">{u.email}</td>
                  <td className="p-4 text-xs font-semibold">{u.role}</td>
                  <td className="p-4 text-xs text-slate-500">{u.timezone}</td>
                  <td className="p-4">{u.isActive ? 'Active' : 'Disabled'}</td>
                  <td className="p-4 text-right">
                    <button
                      onClick={() => handleToggleUser(u._id, u.isActive)}
                      className="px-3 py-1 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-50"
                    >
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'emails' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          {emails.length === 0 ? (
            <p className="text-sm text-slate-500">No email notifications recorded yet.</p>
          ) : (
            emails.map((em) => (
              <div key={em._id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <span className="font-bold text-slate-900">
                    [{em.type}] {em.subject}
                  </span>
                  <span className="text-slate-500">
                    To: {em.to} · {em.status} ·{' '}
                    {DateTime.fromISO(em.sentAt).toFormat('MMM dd HH:mm')}
                  </span>
                </div>
                <pre className="text-slate-600 whitespace-pre-wrap font-sans">{em.bodyText}</pre>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
