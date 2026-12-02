import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';

const categories = [
  'All',
  'Technology',
  'Workshop',
  'Conference',
  'Networking',
  'Career',
  'Other',
];

function EventDiscovery() {
  const [events, setEvents] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    const fetchEvents = async () => {
      try {
        setLoading(true);
        setError('');

        const params = {};
        if (search.trim()) params.search = search.trim();
        if (category !== 'All') params.category = category;

        const response = await api.get('/events', {
          params,
          signal: controller.signal,
        });

        setEvents(response.data.events || []);
      } catch (err) {
        if (err.code !== 'ERR_CANCELED') {
          setError(
            err.response?.data?.message ||
            'Unable to load events. Please try again.'
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    const timeout = setTimeout(fetchEvents, 300);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [search, category]);

  const formatDate = (date) =>
    new Date(date).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

  return (
    <main className="min-h-screen bg-slate-100">
      <header className="bg-slate-950 px-5 py-6 text-white sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <Link to="/attendee/dashboard" className="text-2xl font-bold text-indigo-400">
            EventHub<span className="text-white">.</span>
          </Link>
          <Link
            to="/attendee/dashboard"
            className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-800"
          >
            Back to Dashboard
          </Link>
        </div>
      </header>

      <section className="bg-gradient-to-r from-indigo-700 to-violet-700 px-5 py-14 text-white sm:px-8">
        <div className="mx-auto max-w-7xl">
          <p className="text-sm font-semibold uppercase tracking-widest text-indigo-200">
            Discover • Connect • Experience
          </p>
          <h1 className="mt-3 text-3xl font-extrabold sm:text-5xl">
            Discover Amazing Events
          </h1>
          <p className="mt-4 max-w-2xl text-indigo-100">
            Find conferences, workshops and networking opportunities.
            Your next great experience starts here.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
        <div className="mb-8 grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-[1fr_240px]">
          <div>
            <label htmlFor="event-search" className="mb-2 block text-sm font-semibold text-slate-700">
              Search events
            </label>
            <input
              id="event-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by event name or description..."
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div>
            <label htmlFor="event-category" className="mb-2 block text-sm font-semibold text-slate-700">
              Category
            </label>
            <select
              id="event-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            >
              {categories.map((item) => (
                <option key={item} value={item === 'All' ? 'All' : item}>
                  {item === 'All' ? 'All Categories' : item}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Upcoming Events</h2>
            <p className="mt-1 text-sm text-slate-500">
              Explore events published by our organizers.
            </p>
          </div>
          {!loading && !error && (
            <span className="rounded-full bg-indigo-100 px-4 py-2 text-sm font-semibold text-indigo-700">
              {events.length} {events.length === 1 ? 'event' : 'events'} found
            </span>
          )}
        </div>

        {loading && (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
            <p className="font-medium text-slate-600">Loading events...</p>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
            <p className="font-semibold text-red-700">{error}</p>
            <button
              type="button"
              onClick={() => {
                setSearch((value) => value);
                setCategory((value) => value);
              }}
              className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
            >
              Change filters to retry
            </button>
          </div>
        )}

        {!loading && !error && events.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <span className="text-5xl">📅</span>
            <h3 className="mt-4 text-xl font-bold text-slate-800">
              No events found
            </h3>
            <p className="mt-2 text-slate-500">
              Try another search term or choose a different category.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategory('All');
              }}
              className="mt-5 rounded-lg bg-indigo-600 px-5 py-2.5 font-semibold text-white hover:bg-indigo-700"
            >
              Clear filters
            </button>
          </div>
        )}

        {!loading && !error && events.length > 0 && (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => {
              const startingPrice =
                event.ticketTiers?.length > 0
                  ? Math.min(...event.ticketTiers.map((tier) => tier.price))
                  : event.price;

              return (
                <article
                  key={event._id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
                >
                  <div className="flex h-36 items-center justify-center bg-gradient-to-br from-indigo-600 to-violet-700">
                    <span className="text-6xl">🎤</span>
                  </div>

                  <div className="p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
                        {event.category}
                      </span>
                      <span className="text-sm font-semibold text-emerald-700">
                        {startingPrice === 0
                          ? 'Free'
                          : `From ₹${startingPrice}`}
                      </span>
                    </div>

                    <h3 className="mt-4 text-xl font-bold text-slate-900">
                      {event.title}
                    </h3>

                    <p className="mt-2 line-clamp-2 min-h-12 text-sm text-slate-500">
                      {event.description}
                    </p>

                    <div className="mt-5 space-y-2 text-sm text-slate-600">
                      <p>📅 {formatDate(event.date)}</p>
                      <p>📍 {event.venue}, {event.location}</p>
                      <p>🎟️ {event.availableSeats} seats available</p>
                    </div>

                    <Link
                      to={`/events/${event._id}`}
                      className="mt-6 block rounded-lg bg-indigo-600 px-4 py-3 text-center text-sm font-semibold text-white transition hover:bg-indigo-700"
                    >
                      View Event Details
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

export default EventDiscovery;