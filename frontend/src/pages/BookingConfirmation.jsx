import { Link, Navigate, useLocation } from 'react-router-dom';

function BookingConfirmation() {
  const { state } = useLocation();

  const booking = state?.booking;
  const tickets = state?.tickets || [];
  const event = state?.event;

  if (!booking || booking.status !== 'confirmed' || tickets.length === 0) {
    return <Navigate to="/events" replace />;
  }

  const formatDate = (date) => {
    if (!date) return 'Not available';

    return new Date(date).toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  return (
    <main className="min-h-screen bg-slate-100 px-5 py-10">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 text-4xl">
            ✓
          </div>

          <h1 className="mt-5 text-3xl font-extrabold text-slate-900">
            Booking Confirmed!
          </h1>

          <p className="mt-3 text-slate-600">
            Your payment was successful. Your tickets are ready.
          </p>
        </header>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-xl font-bold text-slate-900">
            Booking Details
          </h2>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <p className="text-sm text-slate-500">Booking reference</p>
              <p className="mt-1 font-bold text-indigo-700">
                {booking.bookingReference}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">Payment status</p>
              <p className="mt-1 font-bold text-emerald-700">
                {booking.paymentStatus}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">Event</p>
              <p className="mt-1 font-semibold text-slate-900">
                {event?.title || 'Event'}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">Event date</p>
              <p className="mt-1 font-semibold text-slate-900">
                {formatDate(event?.date)}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">Venue</p>
              <p className="mt-1 font-semibold text-slate-900">
                {event?.venue || 'Not available'}
              </p>
              <p className="text-sm text-slate-500">
                {event?.location}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">Total amount</p>
              <p className="mt-1 text-xl font-extrabold text-slate-900">
                {booking.currency === 'INR' ? '₹' : `${booking.currency} `}
                {booking.totalAmount}
              </p>
            </div>
          </div>
        </section>

        <section className="mt-8">
          <h2 className="mb-5 text-2xl font-bold text-slate-900">
            Your Tickets
          </h2>

          <div className="space-y-6">
            {tickets.map((ticket) => (
              <article
                key={ticket.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
                  <div className="rounded-xl border border-slate-200 bg-white p-3">
                    <img
                      src={ticket.qrCodeDataUrl}
                      alt={`QR ticket for seat ${ticket.seatNumber}`}
                      className="h-48 w-48 object-contain"
                    />
                  </div>

                  <div className="flex-1 text-center sm:text-left">
                    <p className="text-sm font-medium text-emerald-700">
                      Valid Ticket
                    </p>

                    <h3 className="mt-2 text-xl font-bold text-slate-900">
                      {event?.title || 'Event Ticket'}
                    </h3>

                    <div className="mt-4 space-y-2 text-sm text-slate-600">
                      <p>
                        <strong>Ticket code:</strong> {ticket.ticketCode}
                      </p>
                      <p>
                        <strong>Seat:</strong> {ticket.seatNumber}
                      </p>
                      <p>
                        <strong>Booking:</strong> {booking.bookingReference}
                      </p>
                    </div>
                  </div>
                </div>

                <p className="mt-5 rounded-lg bg-indigo-50 p-3 text-center text-sm text-indigo-800">
                  Present this QR code at the event entrance for check-in.
                </p>
              </article>
            ))}
          </div>
        </section>

        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <Link
            to="/events"
            className="rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700"
          >
            Explore More Events
          </Link>

          <Link
            to="/attendee/dashboard"
            className="rounded-lg border border-slate-300 bg-white px-6 py-3 font-semibold text-slate-700 hover:bg-slate-50"
          >
            Attendee Dashboard
          </Link>
        </div>

        <p className="mt-6 text-center text-xs text-slate-500">
          Keep your ticket QR code safe. Each ticket has its own unique code.
        </p>
      </div>
    </main>
  );
}

export default BookingConfirmation;