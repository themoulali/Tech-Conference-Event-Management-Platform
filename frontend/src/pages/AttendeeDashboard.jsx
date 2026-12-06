
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../store/authStore';
import api from '../lib/api';

const getEventStart = (event) => {
  if (!event?.date) return null;

  const date = new Date(event.date);

  if (Number.isNaN(date.getTime())) return null;

  if (event.startTime) {
    const [hours, minutes] = event.startTime.split(':').map(Number);

    if (Number.isFinite(hours) && Number.isFinite(minutes)) {
      date.setHours(hours, minutes, 0, 0);
    }
  }

  return date;
};

const formatDate = (dateValue) => {
  if (!dateValue) return 'Date not available';

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) return 'Date not available';

  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const getEventId = (event) =>
  typeof event === 'object' ? event?._id || event?.id : event;

function AttendeeDashboard() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchBookings = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await api.get('/bookings/my-tickets');
      setBookings(response.data?.data || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Unable to load your booking information. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isActive = true;

    const loadBookings = async () => {
      try {
        const response = await api.get('/bookings/my-tickets');

        if (isActive) {
          setBookings(response.data?.data || []);
        }
      } catch (err) {
        if (isActive) {
          setError(
            err.response?.data?.message ||
            'Unable to load your booking information. Please try again.'
          );
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    };

    loadBookings();

    return () => {
      isActive = false;
    };
  }, []);

  const confirmedBookings = useMemo(
    () =>
      bookings.filter(
        (booking) =>
          booking.status === 'confirmed' &&
          booking.paymentStatus === 'succeeded'
      ),
    [bookings]
  );

  const { upcomingBookings, pastBookings, ticketCount } = useMemo(() => {
    const now = new Date();

    const upcoming = [];
    const past = [];
    let tickets = 0;

    confirmedBookings.forEach((booking) => {
      const event = booking.event;
      if (!event) return;

      const eventStart = getEventStart(event);

      if (!eventStart) return;

      tickets += booking.tickets?.length || booking.seats?.length || 0;

      if (eventStart > now) {
        upcoming.push(booking);
      } else {
        past.push(booking);
      }
    });

    return {
      upcomingBookings: upcoming,
      pastBookings: past,
      ticketCount: tickets,
    };
  }, [confirmedBookings]);

  const uniqueUpcomingEvents = useMemo(() => {
    const seen = new Set();

    return upcomingBookings.filter((booking) => {
      const eventId = getEventId(booking.event);

      if (!eventId || seen.has(String(eventId))) return false;

      seen.add(String(eventId));
      return true;
    });
  }, [upcomingBookings]);

  const menuItems = [
    { label: 'Dashboard', icon: '🏠', active: true },
    { label: 'Explore Events', icon: '🔍', path: '/events' },
    { label: 'My Tickets', icon: '🎟️', path: '/attendee/tickets' },
    {
      label: 'Past Events',
      icon: '📅',
      path: '/attendee/tickets?filter=past',
    },
    { label: 'My Profile', icon: '👤' },
  ];

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-100 md:flex">
      <aside className="flex w-full flex-col bg-slate-950 text-white md:min-h-screen md:w-64">
        <div className="border-b border-slate-800 px-6 py-6">
          <h1 className="text-2xl font-bold text-indigo-400">
            EventHub<span className="text-white">.</span>
          </h1>
          <p className="mt-1 text-sm text-slate-400">Attendee Portal</p>
        </div>

        <nav className="flex gap-2 overflow-x-auto p-4 md:flex-1 md:flex-col">
          {menuItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => item.path && navigate(item.path)}
              disabled={!item.path && !item.active}
              className={`flex shrink-0 items-center gap-3 rounded-lg px-4 py-3 text-left text-sm font-medium transition md:w-full ${
                item.active
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span>{item.icon}</span>
              {item.label}
              {!item.active && !item.path && (
                <span className="ml-auto text-xs text-slate-500">
                  Soon
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="border-t border-slate-800 p-4">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full rounded-lg bg-red-600 px-4 py-3 text-left text-sm font-semibold text-white transition hover:bg-red-700"
          >
            ↪ Sign Out
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-5 sm:p-8">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-500">
              Attendee Dashboard
            </p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
              Welcome, {user?.name || 'Attendee'}!
            </h2>
            <p className="mt-2 text-slate-500">
              Discover events and manage your conference experience.
            </p>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-700">
              {user?.name?.charAt(0)?.toUpperCase() || 'A'}
            </div>
            <div>
              <p className="font-semibold text-slate-800">
                {user?.name || 'Attendee'}
              </p>
              <p className="text-xs text-slate-500">Attendee</p>
            </div>
          </div>
        </header>

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p>{error}</p>
            <button
              type="button"
              onClick={fetchBookings}
              className="mt-2 font-semibold underline"
            >
              Try again
            </button>
          </div>
        )}

        <section className="mb-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <p className="font-medium text-slate-500">My Tickets</p>
              <span className="text-2xl">🎟️</span>
            </div>
            <p className="text-3xl font-bold text-slate-900">
              {loading ? '—' : ticketCount}
            </p>
            <p className="mt-2 text-sm text-slate-500">
              Tickets from confirmed bookings
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <p className="font-medium text-slate-500">Upcoming Events</p>
              <span className="text-2xl">📅</span>
            </div>
            <p className="text-3xl font-bold text-slate-900">
              {loading ? '—' : uniqueUpcomingEvents.length}
            </p>
            <p className="mt-2 text-sm text-slate-500">
              Events you're attending
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:col-span-2 xl:col-span-1">
            <div className="mb-4 flex items-center justify-between">
              <p className="font-medium text-slate-500">Past Events</p>
              <span className="text-2xl">🏆</span>
            </div>
            <p className="text-3xl font-bold text-slate-900">
              {loading ? '—' : pastBookings.length}
            </p>
            <p className="mt-2 text-sm text-slate-500">
              Past confirmed event bookings
            </p>
          </div>
        </section>

        <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-xl font-bold text-slate-900">
                Upcoming Events
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Keep track of your upcoming conferences.
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate('/attendee/tickets')}
              className="text-sm font-semibold text-indigo-600 hover:text-indigo-800"
            >
              View My Tickets →
            </button>
          </div>

          {loading ? (
            <div className="py-12 text-center text-slate-500">
              Loading your upcoming events...
            </div>
          ) : uniqueUpcomingEvents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 px-5 py-12 text-center">
              <span className="text-4xl">📅</span>
              <h4 className="mt-4 font-semibold text-slate-800">
                No upcoming events yet
              </h4>
              <p className="mt-2 text-sm text-slate-500">
                Your confirmed upcoming events will appear here.
              </p>
              <button
                type="button"
                onClick={() => navigate('/events')}
                className="mt-5 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Explore Events
              </button>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {uniqueUpcomingEvents.map((booking) => {
                const event = booking.event;
                const eventStart = getEventStart(event);

                return (
                  <div
                    key={getEventId(event)}
                    className="rounded-xl border border-slate-200 p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h4 className="font-bold text-slate-900">
                          {event.title || 'Untitled Event'}
                        </h4>
                        <p className="mt-1 text-sm text-slate-500">
                          {event.category || 'Conference'}
                        </p>
                      </div>
                      <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
                        Confirmed
                      </span>
                    </div>

                    <div className="mt-4 space-y-2 text-sm text-slate-600">
                      <p>📅 {formatDate(eventStart)}</p>
                      {event.startTime && <p>🕒 {event.startTime}</p>}
                      {event.venue && <p>📍 {event.venue}</p>}
                      {event.location && <p>🌍 {event.location}</p>}
                      <p>
                        🎟️ {booking.tickets?.length || booking.seats?.length || 0} ticket(s)
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate('/attendee/tickets')}
                      className="mt-5 w-full rounded-lg border border-indigo-200 px-4 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50"
                    >
                      View Booking & QR Tickets
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-xl font-bold text-slate-900">My Profile</h3>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <p className="text-sm text-slate-500">Full Name</p>
              <p className="mt-1 font-semibold text-slate-800">
                {user?.name || 'Not available'}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">Email Address</p>
              <p className="mt-1 break-all font-semibold text-slate-800">
                {user?.email || 'Not available'}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">Account Role</p>
              <p className="mt-1 font-semibold capitalize text-slate-800">
                {user?.role || 'Attendee'}
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

export default AttendeeDashboard;