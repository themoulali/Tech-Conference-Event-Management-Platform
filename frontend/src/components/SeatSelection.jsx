
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../lib/api';
import socket from '../lib/socket';
import useAuthStore from '../store/authStore';

function SeatSelection() {
  const { id: eventId } = useParams();
  const user = useAuthStore((state) => state.user);

  const [ticketTiers, setTicketTiers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [processingSeat, setProcessingSeat] = useState(null);
  const [activeHold, setActiveHold] = useState(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  const fetchSeats = useCallback(async () => {
    try {
      setError('');

      const response = await api.get(`/seats/${eventId}`);
      const tiers = response.data.ticketTiers || [];

      setTicketTiers(tiers);

      // Restore this attendee's active hold if one exists.
      const existingHold = tiers
        .flatMap((tier) =>
          tier.seats.map((seat) => ({
            ...seat,
            ticketTierId: tier._id,
            ticketTierName: tier.name,
          }))
        )
        .find(
          (seat) =>
            seat.status === 'held' &&
            seat.heldBy === user?.id &&
            seat.holdExpiresAt &&
            new Date(seat.holdExpiresAt).getTime() > Date.now()
        );

      if (existingHold) {
        setActiveHold({
          seatId: existingHold._id,
          seatNumber: existingHold.seatNumber,
          ticketTierName: existingHold.ticketTierName,
          holdExpiresAt: existingHold.holdExpiresAt,
        });
      }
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
    fetchSeats();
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
        updatedSeat.status !== 'held' &&
        activeHold?.seatId === updatedSeat.seatId
      ) {
        setActiveHold(null);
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
  }, [eventId, fetchSeats, activeHold?.seatId]);

  // Update the active hold countdown.
  useEffect(() => {
    if (!activeHold?.holdExpiresAt) {
      setRemainingSeconds(0);
      return;
    }

    const updateCountdown = () => {
      const remaining = Math.max(
        0,
        Math.ceil(
          (new Date(activeHold.holdExpiresAt).getTime() -
            Date.now()) /
            1000
        )
      );

      setRemainingSeconds(remaining);

      if (remaining === 0) {
        setActiveHold(null);
        fetchSeats();
      }
    };

    updateCountdown();

    const timer = setInterval(updateCountdown, 1000);

    return () => clearInterval(timer);
  }, [activeHold, fetchSeats]);

  const handleHoldSeat = async (seat, tier) => {
    if (activeHold) {
      setActionError('Release your current seat before holding another.');
      return;
    }

    try {
      setProcessingSeat(seat._id);
      setActionError('');

      const response = await api.post(
        `/seats/${eventId}/${seat._id}/hold`
      );

      const heldSeat = response.data.seat;

      setActiveHold({
        seatId: heldSeat._id,
        seatNumber: heldSeat.seatNumber,
        ticketTierName: tier.name,
        holdExpiresAt: heldSeat.holdExpiresAt,
      });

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

  const handleReleaseSeat = async () => {
    if (!activeHold) return;

    try {
      setProcessingSeat(activeHold.seatId);
      setActionError('');

      await api.delete(
        `/seats/${eventId}/${activeHold.seatId}/hold`
      );

      setActiveHold(null);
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

    return activeHold
      ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
      : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-200';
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

      {activeHold && (
        <div className="mt-6 rounded-xl border border-indigo-200 bg-indigo-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-bold text-indigo-900">
                Your seat is temporarily held
              </p>
              <p className="mt-1 text-sm text-indigo-700">
                {activeHold.ticketTierName} · {activeHold.seatNumber}
              </p>
            </div>

            <p className="text-2xl font-extrabold tabular-nums text-indigo-800">
              {formatCountdown(remainingSeconds)}
            </p>
          </div>

          <button
            onClick={handleReleaseSeat}
            disabled={Boolean(processingSeat)}
            className="mt-4 rounded-lg border border-indigo-300 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
          >
            Release seat
          </button>

          <p className="mt-3 text-xs text-indigo-600">
            Your hold expires automatically when the countdown reaches zero.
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
                  Boolean(activeHold) ||
                  Boolean(processingSeat);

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
