import { ArrowRight, Clock, MapPin, Search, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, extractErrorMessage } from '../services/api';

interface ServiceSummary {
  _id: string;
  name: string;
  durationMinutes: number;
  bufferMinutes: number;
  price: number;
}

interface ProviderCard {
  _id: string;
  displayName: string;
  category: string;
  bio: string;
  location: string;
  photoUrl?: string;
  timezone: string;
  services: ServiceSummary[];
}

export function DirectoryPage() {
  const [providers, setProviders] = useState<ProviderCard[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/providers/categories')
      .then((res) => setCategories(res.data.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const timer = setTimeout(() => {
      api
        .get('/providers', {
          params: {
            ...(search.trim() ? { search: search.trim() } : {}),
            ...(selectedCategory !== 'ALL' ? { category: selectedCategory } : {}),
          },
        })
        .then((res) => {
          if (active) setProviders(res.data.providers || []);
        })
        .catch((err) => {
          if (active) setError(extractErrorMessage(err, 'Failed to load providers'));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, selectedCategory]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Hero Banner */}
      <section className="rounded-3xl bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-600 text-white p-8 sm:p-10 shadow-lg mb-8">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold mb-4">
            <Sparkles className="w-3.5 h-3.5" /> Timezone-Smart Appointment Booking
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-3">
            Book verified clinics, tutors, salons, and consultants in seconds.
          </h1>
          <p className="text-indigo-100 text-sm sm:text-base mb-6">
            Real-time slot computation in your local timezone, temporary 5-minute holds, zero
            double-bookings, and instant calendar (.ics & Google Calendar) sync.
          </p>

          {/* Search Bar */}
          <div className="flex flex-col sm:flex-row gap-2 bg-white p-2 rounded-2xl shadow-md">
            <div className="flex-1 flex items-center gap-2 px-3">
              <Search className="w-5 h-5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by provider name, specialty, or location..."
                className="w-full py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Category Filters */}
      <div className="flex flex-wrap items-center gap-2 mb-6">
        <button
          onClick={() => setSelectedCategory('ALL')}
          className={`px-4 py-1.5 rounded-full text-sm font-medium border transition ${
            selectedCategory === 'ALL'
              ? 'bg-indigo-600 text-white border-indigo-600'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          All Categories
        </button>
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium border transition ${
              selectedCategory === cat
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 mb-6 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-sm">
          {error}
        </div>
      )}

      {/* Provider Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : providers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <p className="text-slate-600 font-medium mb-1">No matching providers found</p>
          <p className="text-sm text-slate-400">
            Try clearing your search or selecting another category.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {providers.map((provider) => (
            <div
              key={provider._id}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition flex flex-col overflow-hidden"
            >
              <div className="p-6 flex-1 flex flex-col">
                <div className="flex items-start gap-4 mb-4">
                  <img
                    src={
                      provider.photoUrl ||
                      `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(provider.displayName)}`
                    }
                    alt={provider.displayName}
                    className="w-16 h-16 rounded-2xl object-cover border border-slate-200 bg-slate-100 shrink-0"
                  />
                  <div>
                    <span className="inline-block text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 mb-1.5">
                      {provider.category}
                    </span>
                    <h2 className="text-lg font-bold text-slate-900 leading-snug">
                      {provider.displayName}
                    </h2>
                  </div>
                </div>

                <p className="text-sm text-slate-600 line-clamp-2 mb-4 flex-1">
                  {provider.bio || 'Experienced service provider ready for online bookings.'}
                </p>

                <div className="space-y-1.5 text-xs text-slate-500 mb-4">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span className="truncate">{provider.location}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Schedule timezone: {provider.timezone}</span>
                  </div>
                </div>

                {provider.services.length > 0 && (
                  <div className="border-t border-slate-100 pt-3 space-y-1.5 mb-4">
                    {provider.services.slice(0, 2).map((srv) => (
                      <div key={srv._id} className="flex items-center justify-between text-xs">
                        <span className="text-slate-700 font-medium truncate pr-2">{srv.name}</span>
                        <span className="text-slate-500 shrink-0">
                          {srv.durationMinutes}m · <strong>${srv.price}</strong>
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <Link
                  to={`/providers/${provider._id}`}
                  className="mt-auto inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
                >
                  View Profile & Book <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
