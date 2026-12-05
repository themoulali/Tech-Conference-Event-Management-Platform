
import { useCallback, useEffect, useRef, useState } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../lib/api';
import socket from '../lib/socket';

function OrganizerCheckIn() {
  const { eventId } = useParams();
  const navigate = useNavigate();

  const scannerRef = useRef(null);
  const processingRef = useRef(false);

  const [event, setEvent] = useState(null);
  const [counts, setCounts] = useState({
    checkedInCount: 0,
    validTicketCount: 0,
    remainingCheckIns: 0,
  });
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [scanMessage, setScanMessage] = useState('');
  const [scanError, setScanError] = useState('');
  const [manualToken, setManualToken] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [scannerPaused, setScannerPaused] = useState(false);

  const loadStats = useCallback(async () => {
    try {
      const response = await api.get(
        `/organizer/events/${eventId}/check-in/stats`
      );

      const data = response.data.data;

      setEvent(data.event);
      setCounts(data.counts);
      setPageError('');
    } catch (error) {
      setPageError(
        error.response?.data?.message ||
          'Unable to load check-in information.'
      );
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  const submitCheckIn = useCallback(async (qrToken) => {
    if (!qrToken || processingRef.current) return;

    processingRef.current = true;
    setSubmitting(true);
    setScanMessage('');
    setScanError('');

    try {
      const response = await api.post(
        `/organizer/events/${eventId}/check-in`,
        { qrToken }
      );

      const data = response.data.data;

      if (data.counts) {
        setCounts(data.counts);
      } else {
        await loadStats();
      }

      setScanMessage(
        data.message || 'Ticket successfully checked in.'
      );
      setManualToken('');
    } catch (error) {
      setScanError(
        error.response?.data?.message ||
          'Unable to check in this ticket.'
      );
    } finally {
      processingRef.current = false;
      setSubmitting(false);
    }
  }, [eventId, loadStats]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadStats();
    }, 0);

    return () => clearTimeout(timer);
  }, [loadStats]);

  // Receive check-in count changes from other organizer devices.
  useEffect(() => {
    socket.connect();
    socket.emit('join-event', eventId);

    const handleCheckInUpdate = (data) => {
      if (data?.counts) {
        setCounts(data.counts);
      } else {
        loadStats();
      }
    };

    socket.on('check-in-updated', handleCheckInUpdate);

    return () => {
      socket.off('check-in-updated', handleCheckInUpdate);
      socket.emit('leave-event', eventId);
      socket.disconnect();
    };
  }, [eventId, loadStats]);

  // Start the camera QR scanner.
  useEffect(() => {
    if (loading || pageError) return undefined;

    const scanner = new Html5QrcodeScanner(
      'eventhub-qr-reader',
      {
        fps: 10,
        qrbox: { width: 250, height: 250 },
        rememberLastUsedCamera: true,
      },
      false
    );

    scannerRef.current = scanner;

    scanner.render(
      (decodedText) => {
        if (processingRef.current) return;

        // Pause after a scan to prevent repeated submissions.
        try {
          scanner.pause(true);
          setScannerPaused(true);
        } catch {
          // The manual entry option remains available.
        }

        submitCheckIn(decodedText);
      },
      () => {
        // Ignore normal camera frames where no QR code is detected.
      }
    );

    return () => {
      scannerRef.current = null;
      scanner.clear().catch(() => {
        // The scanner may already have been cleared.
      });
    };
  }, [loading, pageError, submitCheckIn]);

  const resumeScanner = () => {
    try {
      scannerRef.current?.resume();
      setScannerPaused(false);
      setScanMessage('');
      setScanError('');
    } catch {
      setScanError('Unable to restart the camera. Refresh this page.');
    }
  };

  const handleManualSubmit = async (formEvent) => {
    formEvent.preventDefault();

    const token = manualToken.trim();

    if (!token) {
      setScanError('Please enter a QR ticket token.');
      return;
    }

    await submitCheckIn(token);
  };

  const checkedInPercentage = counts.validTicketCount > 0
    ? Math.round(
        (counts.checkedInCount / counts.validTicketCount) * 100
      )
    : 0;

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100">
        <p className="text-slate-600">Loading check-in dashboard...</p>
      </main>
    );
  }

  if (pageError) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 p-5">
        <section className="w-full max-w-lg rounded-2xl bg-white p-8 text-center shadow-sm">
          <p className="text-red-600">{pageError}</p>
          <button
            type="button"
            onClick={() => navigate('/organizer/dashboard')}
            className="mt-5 rounded-lg bg-indigo-600 px-5 py-3 font-semibold text-white"
          >
            Back to Dashboard
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 p-4 sm:p-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-indigo-600">
              EventHub Organizer Portal
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
              QR Ticket Check-in
            </h1>
            <p className="mt-2 text-slate-500">
              {event?.title || 'Event check-in'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/organizer/dashboard')}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            ← Back to Dashboard
          </button>
        </header>

        <section className="mb-8 grid gap-4 sm:grid-cols-3">
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Valid Tickets</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {counts.validTicketCount}
            </p>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Checked-in Attendees</p>
            <p className="mt-2 text-3xl font-bold text-emerald-600">
              {counts.checkedInCount}
            </p>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Remaining Check-ins</p>
            <p className="mt-2 text-3xl font-bold text-indigo-600">
              {counts.remainingCheckIns}
            </p>
          </article>
        </section>

        <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Attendance Progress
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {checkedInPercentage}% of valid tickets checked in
              </p>
            </div>
            <span className="text-2xl">📊</span>
          </div>

          <div className="h-4 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${checkedInPercentage}%` }}
            />
          </div>
        </section>

        <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">
            Scan Attendee QR Code
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Allow camera access and position the attendee's ticket QR code
            inside the scanning area.
          </p>

          <div className="mx-auto mt-6 max-w-xl">
            <div id="eventhub-qr-reader" />
          </div>

          {scannerPaused && (
            <button
              type="button"
              onClick={resumeScanner}
              className="mt-4 w-full rounded-lg bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700"
            >
              Scan Next Ticket
            </button>
          )}
        </section>

        <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">
            Manual QR Token Entry
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            If the camera is unavailable, paste the ticket QR token here.
          </p>

          <form onSubmit={handleManualSubmit} className="mt-5 space-y-4">
            <textarea
              value={manualToken}
              onChange={(event) => setManualToken(event.target.value)}
              rows={4}
              required
              placeholder="Paste the QR ticket token..."
              className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-slate-900 px-5 py-3 font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {submitting ? 'Checking ticket...' : 'Verify & Check In'}
            </button>
          </form>
        </section>

        {scanMessage && (
          <div
            role="status"
            className="mb-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-800"
          >
            ✓ {scanMessage}
          </div>
        )}

        {scanError && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700"
          >
            {scanError}
          </div>
        )}

        <footer className="text-center text-xs text-slate-400">
          EventHub — Organizer Check-in System
        </footer>
      </div>
    </main>
  );
}

export default OrganizerCheckIn;