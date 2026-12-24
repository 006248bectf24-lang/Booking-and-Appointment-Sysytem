import {
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Globe2,
  Lock,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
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

function getProviderImage(provider: ProviderCard): string {
  if (provider.photoUrl && provider.photoUrl.trim()) return provider.photoUrl;
  const cat = provider.category.toLowerCase();
  if (cat.includes('clinic') || cat.includes('health') || cat.includes('med')) {
    return '/images/provider-clinic.jpg';
  }
  if (cat.includes('salon') || cat.includes('beauty') || cat.includes('spa')) {
    return '/images/provider-salon.jpg';
  }
  if (cat.includes('tutor') || cat.includes('coach') || cat.includes('consult')) {
    return '/images/provider-tutor.jpg';
  }
  return '/images/hero-lounge.jpg';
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-12">
      {/* Editorial Split Hero */}
      <section className="relative rounded-[2rem] overflow-hidden bg-gradient-to-br from-teal-950 via-teal-900 to-emerald-900 text-white shadow-2xl border border-teal-800/60">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
          <div className="lg:col-span-7 p-8 sm:p-12 lg:pr-8 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-sm text-xs font-semibold text-amber-200">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Precision Scheduling · Zero Double-Bookings
            </div>

            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.12] text-white">
              Effortless appointments, crafted around{' '}
              <span className="text-teal-300 italic font-normal">your time.</span>
            </h1>

            <p className="text-teal-100/90 text-sm sm:text-base max-w-xl leading-relaxed">
              Discover verified clinics, tutors, salons, and specialists. View live availability
              in your local timezone, hold slots with atomic locks, and sync straight to your
              calendar.
            </p>

            {/* Elevated Search Bar */}
            <div className="flex flex-col sm:flex-row gap-2 bg-white p-2 rounded-2xl shadow-xl max-w-xl">
              <div className="flex-1 flex items-center gap-2.5 px-3">
                <Search className="w-5 h-5 text-teal-700 shrink-0" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search doctors, tutors, salons, or city..."
                  className="w-full py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-bold text-slate-700 transition"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-teal-200">
              <span className="flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-300" /> 5-Min Slot Hold Guarantee
              </span>
              <span className="flex items-center gap-1.5">
                <Globe2 className="w-3.5 h-3.5 text-emerald-300" /> UTC &amp; DST-Safe
              </span>
              <span className="flex items-center gap-1.5">
                <CalendarCheck2 className="w-3.5 h-3.5 text-teal-300" /> .ics &amp; Google Sync
              </span>
            </div>
          </div>

          {/* Right Photographic Showcase */}
          <div className="lg:col-span-5 relative h-72 sm:h-96 lg:h-full min-h-[380px]">
            <img
              src="/images/hero-lounge.jpg"
              alt="Modern luxury consultation lounge"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-teal-950/90 via-teal-950/20 to-transparent" />

            {/* Floating Glass Highlight Card */}
            <div className="absolute bottom-5 left-5 right-5 sm:left-auto sm:right-6 sm:w-72 glass-panel rounded-2xl p-4 shadow-xl border border-white/60 text-slate-900">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-teal-800">
                  Live Slot Protection
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Active
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-800 leading-snug">
                MongoDB transactions &amp; unique slot locks prevent double bookings even under
                20+ simultaneous clicks.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Step Visual Experience Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            step: '01',
            title: 'Browse Verified Specialists',
            desc: 'Every provider is admin-verified with transparent durations, buffers, and upfront pricing.',
            icon: ShieldCheck,
          },
          {
            step: '02',
            title: 'Pick Time in Your Zone',
            desc: 'Schedules automatically adapt to your IANA timezone with zero DST surprises.',
            icon: Globe2,
          },
          {
            step: '03',
            title: 'Hold, Confirm & Sync',
            desc: 'Lock your slot for 5 minutes, receive email reminders (24h & 1h), and export .ics.',
            icon: CalendarCheck2,
          },
        ].map((item) => (
          <div
            key={item.step}
            className="bg-white/90 rounded-2xl border border-stone-200/90 p-5 flex items-start gap-4 shadow-2xs hover:shadow-sm transition"
          >
            <div className="w-11 h-11 rounded-2xl bg-teal-50 border border-teal-200/70 text-teal-800 flex items-center justify-center shrink-0">
              <item.icon className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-amber-700">
                Step {item.step}
              </div>
              <h3 className="font-bold text-slate-900 text-sm mt-0.5">{item.title}</h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.desc}</p>
            </div>
          </div>
        ))}
      </section>

      {/* Directory Section */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-teal-700">
              Curated Directory
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 font-display mt-1">
              Available Specialists &amp; Studios
            </h2>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSelectedCategory('ALL')}
              className={`px-4 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                selectedCategory === 'ALL'
                  ? 'bg-teal-900 text-white border-teal-900 shadow-xs'
                  : 'bg-white text-slate-700 border-stone-200 hover:border-teal-400'
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-teal-900 text-white border-teal-900 shadow-xs'
                    : 'bg-white text-slate-700 border-stone-200 hover:border-teal-400'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 text-rose-700 border border-rose-200 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-96 rounded-3xl bg-white border border-stone-200 animate-pulse"
              />
            ))}
          </div>
        ) : providers.length === 0 ? (
          <div className="bg-white rounded-3xl border border-stone-200 p-12 text-center">
            <p className="text-slate-800 font-bold mb-1">No matching providers found</p>
            <p className="text-sm text-slate-500">
              Try clearing your search or selecting another category.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {providers.map((provider) => {
              const imgUrl = getProviderImage(provider);
              return (
                <div
                  key={provider._id}
                  className="group bg-white rounded-3xl border border-stone-200/90 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col overflow-hidden"
                >
                  {/* Full-Bleed Editorial Photo Header */}
                  <div className="relative h-52 overflow-hidden bg-stone-100">
                    <img
                      src={imgUrl}
                      alt={provider.displayName}
                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/15 to-transparent" />
                    <div className="absolute top-3.5 left-3.5 flex items-center gap-2">
                      <span className="px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-white/90 text-teal-900 backdrop-blur-sm shadow-xs">
                        {provider.category}
                      </span>
                    </div>
                    <div className="absolute top-3.5 right-3.5">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-950/80 text-emerald-200 backdrop-blur-sm">
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Verified
                      </span>
                    </div>
                    <div className="absolute bottom-3.5 left-4 right-4 text-white">
                      <h3 className="text-lg font-bold leading-snug drop-shadow-xs">
                        {provider.displayName}
                      </h3>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-5 flex-1 flex flex-col">
                    <p className="text-sm text-slate-600 line-clamp-2 mb-4 leading-relaxed">
                      {provider.bio || 'Experienced service provider ready for online bookings.'}
                    </p>

                    <div className="space-y-1.5 text-xs text-slate-500 mb-4">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                        <span className="truncate">{provider.location}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>Schedule timezone: {provider.timezone}</span>
                      </div>
                    </div>

                    {provider.services.length > 0 && (
                      <div className="border-t border-stone-100 pt-3.5 space-y-2 mb-5">
                        {provider.services.slice(0, 2).map((srv) => (
                          <div
                            key={srv._id}
                            className="flex items-center justify-between text-xs bg-stone-50/90 px-3 py-2 rounded-xl border border-stone-200/60"
                          >
                            <span className="text-slate-800 font-semibold truncate pr-2">
                              {srv.name}
                            </span>
                            <span className="text-teal-800 font-bold shrink-0">
                              {srv.durationMinutes}m · ${srv.price}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <Link
                      to={`/providers/${provider._id}`}
                      className="mt-auto inline-flex items-center justify-center gap-2 w-full py-3 px-4 rounded-2xl bg-teal-900 hover:bg-teal-800 text-white text-sm font-semibold shadow-xs transition"
                    >
                      Explore Schedule &amp; Book <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Provider Onboarding Visual Callout */}
      <section className="rounded-3xl overflow-hidden bg-white border border-stone-200 shadow-sm grid grid-cols-1 md:grid-cols-12 items-center">
        <div className="md:col-span-5 h-56 md:h-full min-h-[240px]">
          <img
            src="/images/provider-salon.jpg"
            alt="Luxury studio interior"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="md:col-span-7 p-8 sm:p-10 space-y-4">
          <span className="text-xs font-bold uppercase tracking-widest text-amber-700">
            For Clinics, Tutors &amp; Studios
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 font-display">
            Manage your services, breaks, and policies in one studio.
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
            Define multiple daily working ranges, automatic buffer times, holiday exceptions, and
            cancellation cutoffs. Every appointment includes automated reminders and instant
            calendar sync.
          </p>
          <div className="pt-1">
            <Link
              to="/register"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white text-sm font-semibold shadow-sm transition"
            >
              Join as a Provider <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
