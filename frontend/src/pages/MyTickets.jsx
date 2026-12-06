
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../lib/api';

function getEventStart(event) {
  if (!event?.date) return null;

  const dateText = String(event.date).slice(0, 10);
  const [year, month, day] = dateText.split('-').map(Number);
  const [hours = 0, minutes = 0] = (event.startTime || '00:00')
    .split(':')
    .map(Number);

  if (![year, month, day, hours, minutes].every(Number.isFinite)) {
    return null;
  }

  return new Date(year, month - 1, day, hours, minutes);
}

function formatDate(date) {
  if (!date) return 'Date not available';

  return new Date(date).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function getId(value) {
  if (!value) return '';
  return String(value._id || value.id || value);
}

function getSeatNumber(booking, ticket) {
  const matchingSeat = booking.seats?.find(
    (seat) => getId(seat.seat) === getId(ticket.seat)
  );

  return matchingSeat?.seatNumber || 'Not available';
}

function MyTickets() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeFilter = searchParams.get('filter') || 'all';

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancellingId, setCancellingId] = useState('');

  const fetchBookings = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await api.get('/bookings/my-tickets');
      setBookings(response.data.data || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Unable to load your tickets. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

    useEffect(() => {
        let isActive = true;

        api.get('/bookings/my-tickets')
            .then((response) => {
                if (isActive) {
                    setBookings(response.data.data || []);
                }
            })
            .catch((err) => {
                if (isActive) {
                    setError(
                        err.response?.data?.message ||
                        'Unable to load your tickets. Please try again.'
                    );
                }
            })
            .finally(() => {
                if (isActive) {
                    setLoading(false);
                }
            });

        return () => {
            isActive = false;
        };
    }, []);

  const filteredBookings = useMemo(() => {
    const now = new Date();

    return bookings.filter((booking) => {
      if (activeFilter === 'all') return true;
      if (booking.status !== 'confirmed') return false;

      const eventStart = getEventStart(booking.event);
      if (!eventStart) return false;

      return activeFilter === 'upcoming'
        ? eventStart > now
        : eventStart <= now;
    });
  }, [bookings, activeFilter]);

  const handleCancel = async (booking) => {
    const confirmed = window.confirm(
      `Are you sure you want to cancel booking ${booking.bookingReference}? This action cannot be undone.`
    );

    if (!confirmed) return;

    setCancellingId(booking._id);
    setError('');

    try {
      await api.patch(`/bookings/${booking._id}/cancel`);
      await fetchBookings();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Unable to cancel this booking. Please try again.'
      );
    } finally {
      setCancellingId('');
    }
  };

  const filters = [
    { label: 'All Tickets', value: 'all' },
    { label: 'Upcoming', value: 'upcoming' },
    { label: 'Past Events', value: 'past' },
  ];

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-slate-950 px-5 py-5 text-white sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div>
            <Link to="/attendee/dashboard" className="text-2xl font-bold text-indigo-400">
              EventHub<span className="text-white">.</span>
            </Link>
            <p className="mt-1 text-sm text-slate-400">Attendee Portal</p>
          </div>

          <Link
            to="/attendee/dashboard"
            className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-800"
          >
            Back to Dashboard
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        <div className="mb-7">
          <p className="text-sm font-medium text-indigo-600">Your account</p>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900">
            My Tickets
          </h1>
          <p className="mt-2 text-slate-600">
            View your bookings, access your QR tickets, and manage eligible cancellations.
          </p>
        </div>

        <div className="mb-6 flex flex-wrap gap-2">
          {filters.map((filter) => (
            <button
              key={filter.value}
              type="button"
              onClick={() => setSearchParams(
                filter.value === 'all' ? {} : { filter: filter.value }
              )}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                activeFilter === filter.value
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <p>{error}</p>
            <button
              type="button"
              onClick={fetchBookings}
              className="font-bold underline"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-16 text-center">
            <p className="font-medium text-slate-600">Loading your tickets...</p>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-16 text-center">
            <span className="text-5xl">🎟️</span>
            <h2 className="mt-4 text-xl font-bold text-slate-900">
              {activeFilter === 'upcoming'
                ? 'No upcoming events'
                : activeFilter === 'past'
                  ? 'No past events'
                  : 'No tickets yet'}
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              {activeFilter === 'all'
                ? 'Explore events and book your first ticket.'
                : 'Your bookings in this category will appear here.'}
            </p>
            <Link
              to="/events"
              className="mt-6 inline-flex rounded-lg bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700"
            >
              Explore Events
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {filteredBookings.map((booking) => {
              const event = booking.event;
              const eventStart = getEventStart(event);
              const canCancel =
                booking.status === 'confirmed' &&
                eventStart &&
                eventStart > new Date() &&
                booking.tickets?.length > 0 &&
                booking.tickets.every(
                  (ticket) => ticket.status === 'valid' && !ticket.checkedInAt
                );

              return (
                <article
                  key={booking._id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 p-5 sm:p-6">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
                        {event?.category || 'Event'}
                      </p>
                      <h2 className="mt-1 text-xl font-bold text-slate-900">
                        {event?.title || 'Event details unavailable'}
                      </h2>
                      <p className="mt-2 text-sm text-slate-500">
                        {formatDate(event?.date)}
                        {event?.startTime ? ` · ${event.startTime}` : ''}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {event?.venue || 'Venue not available'}
                        {event?.location ? ` · ${event.location}` : ''}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold capitalize ${
                        booking.status === 'confirmed'
                          ? 'bg-emerald-100 text-emerald-700'
                          : booking.status === 'cancelled'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {booking.status}
                    </span>
                  </div>

                  <div className="grid gap-4 bg-slate-50 px-5 py-4 text-sm sm:grid-cols-3 sm:px-6">
                    <div>
                      <p className="text-slate-500">Booking reference</p>
                      <p className="mt-1 font-bold text-indigo-700">
                        {booking.bookingReference}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Tickets</p>
                      <p className="mt-1 font-semibold text-slate-900">
                        {booking.tickets?.length || 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Total paid</p>
                      <p className="mt-1 font-bold text-slate-900">
                        {booking.currency === 'INR' ? '₹' : `${booking.currency || ''} `}
                        {Number(booking.totalAmount || 0).toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-4 p-5 sm:p-6">
                    {booking.tickets?.map((ticket) => (
                      <div
                        key={ticket.id || ticket._id}
                        className="flex flex-col items-center gap-4 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-start"
                      >
                        {ticket.qrCodeDataUrl ? (
                          <img
                            src={ticket.qrCodeDataUrl}
                            alt={`QR code for ticket ${ticket.ticketCode}`}
                            className="h-36 w-36 rounded-lg border border-slate-200 object-contain"
                          />
                        ) : (
                          <div className="flex h-36 w-36 items-center justify-center rounded-lg bg-slate-100 text-center text-sm text-slate-500">
                            QR code unavailable
                          </div>
                        )}

                        <div className="min-w-0 flex-1 text-center sm:text-left">
                          <p className="font-bold text-slate-900">
                            Ticket {ticket.ticketCode}
                          </p>
                          <p className="mt-2 text-sm text-slate-600">
                            Seat: {getSeatNumber(booking, ticket)}
                          </p>
                          <p className="mt-1 text-sm text-slate-600">
                            Ticket status:{' '}
                            <span className="font-semibold capitalize">
                              {ticket.status}
                            </span>
                          </p>
                          {ticket.checkedInAt && (
                            <p className="mt-1 text-sm text-emerald-700">
                              Checked in: {new Date(ticket.checkedInAt).toLocaleString('en-IN')}
                            </p>
                          )}
                          {ticket.status === 'valid' && (
                            <p className="mt-2 text-xs text-slate-500">
                              Present this QR code at the event entrance.
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {canCancel && (
                    <div className="flex justify-end border-t border-slate-100 px-5 py-4 sm:px-6">
                      <button
                        type="button"
                        onClick={() => handleCancel(booking)}
                        disabled={cancellingId === booking._id}
                        className="rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {cancellingId === booking._id
                          ? 'Cancelling...'
                          : 'Cancel Booking'}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

export default MyTickets;