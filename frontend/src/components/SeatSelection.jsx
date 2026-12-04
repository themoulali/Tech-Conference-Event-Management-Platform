import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../lib/api';
import socket from '../lib/socket';
import useAuthStore from '../store/authStore';

function SeatSelection({ event }) {
  const { id: eventId } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);

  const [ticketTiers, setTicketTiers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [processingSeat, setProcessingSeat] = useState(null);
  const [activeHolds, setActiveHolds] = useState([]);
  const [currentTime, setCurrentTime] = useState(0);
  const [bookingProcessing, setBookingProcessing] = useState(false);
  const [bookingError, setBookingError] = useState('');

  const MAX_SEATS_PER_BOOKING = 6;

  const fetchSeats = useCallback(async () => {
    try {
      const response = await api.get(`/seats/${eventId}`);
      const tiers = response.data.ticketTiers || [];

      setError('');
      setTicketTiers(tiers);

      // Restore all active holds belonging to this attendee.
      const existingHolds = tiers.flatMap((tier) =>
        tier.seats
          .filter(
            (seat) =>
              seat.status === 'held' &&
              seat.heldBy === user?.id &&
              seat.holdExpiresAt &&
              new Date(seat.holdExpiresAt).getTime() > Date.now()
          )
          .map((seat) => ({
            seatId: seat._id,
            seatNumber: seat.seatNumber,
            ticketTierId: tier._id,
            ticketTierName: tier.name,
            price: tier.price,
            holdExpiresAt: seat.holdExpiresAt,
          }))
      );

    setActiveHolds(existingHolds);

    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Unable to load seat availability.'
      );
    } finally {
      setLoading(false);
    }
  }, [eventId, user?.id]);

  useEffect(() => {
    const loadSeats = async () => {
      await fetchSeats();
    };

    loadSeats();
  }, [fetchSeats]);

  // Listen for real-time seat changes in this event room.
  useEffect(() => {
    const handleSeatUpdated = (updatedSeat) => {
      if (updatedSeat.eventId !== eventId) return;

      setTicketTiers((currentTiers) =>
        currentTiers.map((tier) => ({
          ...tier,
          seats: tier.seats.map((seat) =>
            seat._id === updatedSeat.seatId
              ? {
                  ...seat,
                  status: updatedSeat.status,
                  holdExpiresAt: updatedSeat.holdExpiresAt,
                  heldBy: updatedSeat.heldBy,
                }
              : seat
          ),
        }))
      );

      if (
        updatedSeat.status !== 'held' ||
        updatedSeat.heldBy !== user?.id
      ) {
        setActiveHolds((current) =>
          current.filter((hold) => hold.seatId !== updatedSeat.seatId)
        );
      }
    };

    const handleSeatsRefreshed = (data) => {
      if (data.eventId === eventId) {
        fetchSeats();
      }
    };

    socket.on('seat-updated', handleSeatUpdated);
    socket.on('seats-refreshed', handleSeatsRefreshed);

    return () => {
      socket.off('seat-updated', handleSeatUpdated);
      socket.off('seats-refreshed', handleSeatsRefreshed);
    };
  }, [eventId, fetchSeats, user?.id]);

  // Keep independent countdowns for all selected seats.
  useEffect(() => {
    if (activeHolds.length === 0) return undefined;

    const updateCountdown = () => {
      const now = Date.now();
      setCurrentTime(now);

      const hasExpired = activeHolds.some(
        (hold) => new Date(hold.holdExpiresAt).getTime() <= now
      );

      if (hasExpired) {
        setActiveHolds((current) =>
          current.filter(
            (hold) => new Date(hold.holdExpiresAt).getTime() > now
          )
        );

        fetchSeats();
      }
    };

    updateCountdown();

    const timer = setInterval(updateCountdown, 1000);

    return () => clearInterval(timer);
  }, [activeHolds, fetchSeats]);

  const handleHoldSeat = async (seat, tier) => {
    if (activeHolds.length >= MAX_SEATS_PER_BOOKING) {
      setActionError('You can select a maximum of 6 seats per booking.');
      return;
    }

    if (activeHolds.some((hold) => hold.seatId === seat._id)) {
      return;
    }

    try {
      setProcessingSeat(seat._id);
      setActionError('');
      setBookingError('');

      const response = await api.post(
        `/seats/${eventId}/${seat._id}/hold`
      );

      const heldSeat = response.data.seat;

      setActiveHolds((current) => [
        ...current,
        {
          seatId: heldSeat._id,
          seatNumber: heldSeat.seatNumber,
          ticketTierId: tier._id,
          ticketTierName: tier.name,
          price: tier.price,
          holdExpiresAt: heldSeat.holdExpiresAt,
        },
      ]);

      setTicketTiers((currentTiers) =>
        currentTiers.map((currentTier) => ({
          ...currentTier,
          seats: currentTier.seats.map((currentSeat) =>
            currentSeat._id === heldSeat._id
              ? {
                ...currentSeat,
                status: 'held',
                holdExpiresAt: heldSeat.holdExpiresAt,
                heldBy: user?.id,
              }
              : currentSeat
          ),
        }))
      );
    } catch (err) {
      setActionError(
        err.response?.data?.message || 'Unable to hold this seat.'
      );

      await fetchSeats();
    } finally {
      setProcessingSeat(null);
    }
  };

  const handleReleaseSeat = async (hold) => {
    if (!hold) return;

    try {
      setProcessingSeat(hold.seatId);
      setActionError('');

      await api.delete(
        `/seats/${eventId}/${hold.seatId}/hold`
      );

      setActiveHolds((current) =>
        current.filter((item) => item.seatId !== hold.seatId)
      );

      await fetchSeats();
    } catch (err) {
      setActionError(
        err.response?.data?.message || 'Unable to release this seat.'
      );

      await fetchSeats();
    } finally {
      setProcessingSeat(null);
    }
  };

  const handleBooking = async (simulatePaymentFailure = false) => {
    if (
      activeHolds.length === 0 ||
      bookingProcessing
    ) {
      return;
    }

    if (activeHolds.length > MAX_SEATS_PER_BOOKING) {
      setBookingError('A maximum of 6 seats can be booked at once.');
      return;
    }

    const now = Date.now();

    const expired = activeHolds.some(
      (hold) =>
        new Date(hold.holdExpiresAt).getTime() <= now
    );

    if (expired) {
      setBookingError(
        'One or more seat holds have expired. Please select your seats again.'
      );
      setActiveHolds((current) =>
        current.filter(
          (hold) =>
            new Date(hold.holdExpiresAt).getTime() > now
        )
      );
      await fetchSeats();
      return;
    }

    try {
      setBookingProcessing(true);
      setBookingError('');
      setActionError('');

      const response = await api.post('/bookings', {
        eventId,
        seatIds: activeHolds.map((hold) => hold.seatId),
        paymentMethod: 'mock',
        simulatePaymentFailure,
      });

      const result = response.data.data;

      navigate('/booking/confirmation', {
        state: {
          booking: result.booking,
          tickets: result.tickets,
          event: {
            _id: event?._id,
            title: event?.title,
            date: event?.date,
            startTime: event?.startTime,
            venue: event?.venue,
            location: event?.location,
          },
        },
      });
    } catch (err) {
      const status = err.response?.status;

      setBookingError(
        err.response?.data?.message ||
        'Unable to complete your booking. Please try again.'
      );

      if (status === 402 || status === 409) {
        setActiveHolds([]);
        await fetchSeats();
      }
    } finally {
      setBookingProcessing(false);
    }
  };

  const formatCountdown = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const remaining = seconds % 60;

    return `${String(minutes).padStart(2, '0')}:${String(
      remaining
    ).padStart(2, '0')}`;
  };

  const getSeatStyle = (seat) => {
    if (seat.status === 'booked') {
      return 'cursor-not-allowed border-slate-300 bg-slate-300 text-slate-600';
    }

    if (seat.status === 'held') {
      return seat.heldBy === user?.id
        ? 'border-indigo-600 bg-indigo-600 text-white'
        : 'cursor-not-allowed border-amber-300 bg-amber-100 text-amber-800';
    }

    return 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-200';
  };

  if (loading) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <p className="font-medium text-slate-600">
          Loading seat availability...
        </p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="rounded-2xl border border-red-200 bg-white p-8 text-center">
        <p className="text-red-600">{error}</p>
        <button
          onClick={fetchSeats}
          className="mt-4 rounded-lg bg-indigo-600 px-5 py-2 font-semibold text-white"
        >
          Retry
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Select Your Seats
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Choose an available seat from your preferred ticket category.
          </p>
        </div>

        <button
          onClick={fetchSeats}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Refresh seats
        </button>
      </div>

      <div className="mt-6 flex flex-wrap gap-4 text-sm">
        <span className="flex items-center gap-2">
          <span className="h-4 w-4 rounded border border-emerald-300 bg-emerald-50" />
          Available
        </span>

        <span className="flex items-center gap-2">
          <span className="h-4 w-4 rounded border border-amber-300 bg-amber-100" />
          Held by another attendee
        </span>

        <span className="flex items-center gap-2">
          <span className="h-4 w-4 rounded border border-indigo-600 bg-indigo-600" />
          Your hold
        </span>

        <span className="flex items-center gap-2">
          <span className="h-4 w-4 rounded border border-slate-300 bg-slate-300" />
          Booked
        </span>
      </div>

      {actionError && (
        <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {actionError}
        </div>
      )}

      {activeHolds.length > 0 && (
        <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-bold text-emerald-900">
              Booking Summary
            </h3>

            <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-800">
              {activeHolds.length}/6 seats selected
            </span>
          </div>

          <p className="mt-3 text-sm text-emerald-900">
            <strong>Event:</strong> {event?.title}
          </p>

          <div className="mt-4 space-y-3">
            {activeHolds.map((hold) => {
              const seconds = Math.max(
                0,
                Math.ceil(
                  (new Date(hold.holdExpiresAt).getTime() -
                    currentTime) / 1000
                )
              );

              return (
                <div
                  key={hold.seatId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-white p-3"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {hold.seatNumber}
                    </p>
                    <p className="text-sm text-slate-600">
                      {hold.ticketTierName} · ₹{hold.price}
                    </p>
                    <p className="text-xs font-medium text-indigo-700">
                      Hold expires in {formatCountdown(seconds)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleReleaseSeat(hold)}
                    disabled={Boolean(processingSeat) || bookingProcessing}
                    className="rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    Release
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-emerald-200 pt-4 text-lg font-bold text-emerald-900">
            <span>Total</span>
            <span>
              ₹{activeHolds.reduce(
                (total, hold) => total + Number(hold.price),
                0
              )}
            </span>
          </div>

          {bookingError && (
            <p className="mt-4 rounded-lg bg-red-100 p-3 text-sm text-red-700">
              {bookingError}
            </p>
          )}

          <button
            type="button"
            onClick={() => handleBooking(false)}
            disabled={
              bookingProcessing ||
              activeHolds.length === 0 ||
              activeHolds.some(
                (hold) =>
                  new Date(hold.holdExpiresAt).getTime() <= currentTime
              )
            }
            className="mt-5 w-full rounded-lg bg-indigo-600 px-5 py-3 font-bold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {bookingProcessing
              ? 'Processing payment...'
              : `Pay ₹${activeHolds.reduce(
                (total, hold) => total + Number(hold.price),
                0
              )} & Confirm Booking`}
          </button>

          <button
            type="button"
            onClick={() => handleBooking(true)}
            disabled={bookingProcessing || activeHolds.length === 0}
            className="mt-3 w-full rounded-lg border border-red-300 bg-white px-5 py-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            Test Failed Payment
          </button>

          <p className="mt-3 text-xs leading-5 text-emerald-800">
            Demo payment only. All selected seats are booked together.
            Failed payment should release all seats in this booking attempt.
          </p>
        </div>
      )}

      <div className="mt-8 space-y-8">
        {ticketTiers.map((tier) => (
          <div key={tier._id}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {tier.name}
                </h3>
                <p className="text-sm text-slate-500">
                  ₹{tier.price} per ticket
                </p>
              </div>

              <p className="text-sm font-semibold text-slate-600">
                {tier.seats.filter(
                  (seat) => seat.status === 'available'
                ).length}{' '}
                available
              </p>
            </div>

            <div className="grid grid-cols-4 gap-3 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
              {tier.seats.map((seat) => {
                const isOwnHold =
                  seat.status === 'held' &&
                  seat.heldBy === user?.id;

                const disabled =
                  seat.status !== 'available' ||
                  activeHolds.length >= MAX_SEATS_PER_BOOKING ||
                  Boolean(processingSeat) ||
                  bookingProcessing;

                return (
                  <button
                    key={seat._id}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleHoldSeat(seat, tier)}
                    title={`${seat.seatNumber} — ${seat.status}`}
                    className={`rounded-lg border px-2 py-3 text-xs font-bold transition ${getSeatStyle(
                      seat
                    )} ${
                      processingSeat === seat._id
                        ? 'animate-pulse'
                        : ''
                    }`}
                  >
                    {isOwnHold ? '✓' : seat.seatNumber.split('-')[1]}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <p className="mt-8 rounded-lg bg-slate-50 p-4 text-sm leading-6 text-slate-600">
        <strong>Important:</strong> A seat is reserved temporarily for two
        minutes when you select it. Complete the booking before the timer
        expires. A temporary hold is not a confirmed ticket.
      </p>
    </section>
  );
}

export default SeatSelection;
