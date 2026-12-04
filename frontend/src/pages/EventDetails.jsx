import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../lib/api';
import socket from '../lib/socket';
import SeatSelection from '../components/SeatSelection';

function EventDetails() {
  const { id } = useParams();

  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    const fetchEvent = async () => {
      try {
        setLoading(true);
        setError('');

        const response = await api.get(`/events/${id}`, {
          signal: controller.signal,
        });

        setEvent(response.data.event);
      } catch (err) {
        if (err.code !== 'ERR_CANCELED') {
          setError(
            err.response?.data?.message ||
            'Unable to load this event.'
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchEvent();

    return () => controller.abort();
  }, [id]);

  useEffect(() => {
    if (!event?._id) return;

    socket.connect();
    socket.emit('join-event', event._id);

    return () => {
      socket.emit('leave-event', event._id);
      socket.disconnect();
    };
  }, [event?._id]);

  const formatDate = (date) =>
    new Date(date).toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100">
        <p className="font-semibold text-slate-600">Loading event details...</p>
      </main>
    );
  }

  if (error || !event) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 px-5">
        <div className="w-full max-w-lg rounded-2xl bg-white p-8 text-center shadow-sm">
          <span className="text-5xl">😕</span>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            Event unavailable
          </h1>
          <p className="mt-3 text-slate-500">
            {error || 'We could not find this event.'}
          </p>
          <Link
            to="/events"
            className="mt-6 inline-block rounded-lg bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700"
          >
            Browse Events
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100">
      <header className="bg-slate-950 px-5 py-6 text-white sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <Link to="/attendee/dashboard" className="text-2xl font-bold text-indigo-400">
            EventHub<span className="text-white">.</span>
          </Link>
          <Link
            to="/events"
            className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-800"
          >
            ← Browse Events
          </Link>
        </div>
      </header>

      <section className="bg-gradient-to-br from-indigo-700 to-violet-800 px-5 py-16 text-white sm:px-8">
        <div className="mx-auto max-w-7xl">
          <span className="inline-block rounded-full bg-white/15 px-4 py-2 text-sm font-semibold">
            {event.category}
          </span>

          <h1 className="mt-5 max-w-4xl text-3xl font-extrabold sm:text-5xl">
            {event.title}
          </h1>

          <div className="mt-6 flex flex-wrap gap-x-8 gap-y-4 text-indigo-100">
            <p>📅 {formatDate(event.date)}</p>
            <p>🕐 {event.startTime} – {event.endTime}</p>
            <p>📍 {event.venue}, {event.location}</p>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-8">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-2xl font-bold text-slate-900">
              About this event
            </h2>
            <p className="mt-5 whitespace-pre-line leading-7 text-slate-600">
              {event.description}
            </p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-2xl font-bold text-slate-900">
              Ticket options
            </h2>
            <p className="mt-2 text-slate-500">
              Choose the ticket type that suits you.
            </p>

            <div className="mt-6 space-y-4">
              {event.ticketTiers?.map((tier) => (
                <article
                  key={tier._id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 p-5"
                >
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      {tier.name}
                    </h3>
                    <p className="mt-1 text-sm text-slate-500">
                      {tier.availableSeats} seats remaining
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-2xl font-extrabold text-indigo-700">
                      {tier.price === 0 ? 'Free' : `₹${tier.price}`}
                    </p>
                    <p className="text-xs text-slate-400">per ticket</p>
                  </div>
                </article>
              ))}
            </div>
          </section>
          <SeatSelection event={event} />

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-2xl font-bold text-slate-900">
              Event location
            </h2>
            <p className="mt-4 text-slate-600">
              📍 {event.venue}
            </p>
            <p className="mt-1 text-slate-500">{event.location}</p>
          </section>
        </div>

        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">
            Event summary
          </h2>

          <div className="mt-5 space-y-4 text-sm">
            <div>
              <p className="text-slate-500">Date</p>
              <p className="mt-1 font-semibold text-slate-800">
                {formatDate(event.date)}
              </p>
            </div>

            <div>
              <p className="text-slate-500">Time</p>
              <p className="mt-1 font-semibold text-slate-800">
                {event.startTime} – {event.endTime}
              </p>
            </div>

            <div>
              <p className="text-slate-500">Organizer</p>
              <p className="mt-1 font-semibold text-slate-800">
                {event.organizer?.name || 'Event Organizer'}
              </p>
            </div>

            <div>
              <p className="text-slate-500">Seats available</p>
              <p className="mt-1 font-semibold text-slate-800">
                {event.availableSeats} / {event.capacity}
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-xl bg-indigo-50 p-4">
            <p className="text-sm font-medium text-indigo-700">
              Ticket prices start from
            </p>
            <p className="mt-1 text-3xl font-extrabold text-indigo-800">
              ₹{event.ticketTiers?.length
                ? Math.min(...event.ticketTiers.map((tier) => tier.price))
                : event.price}
            </p>
          </div>

          <div className="mt-6 rounded-lg bg-indigo-50 p-4 text-center">
            <p className="text-sm font-semibold text-indigo-800">
              Select an available seat to continue with booking.
            </p>
          </div>
          <p className="mt-3 text-center text-xs text-slate-400">
            Ticket booking will be available in the next development phase.
          </p>
        </aside>
      </div>
    </main>
  );
}

export default EventDetails;