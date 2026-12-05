
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api';
import useAuthStore from '../store/authStore';

const formatCurrency = (amount = 0) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);

const formatDate = (date) => {
  if (!date) return '—';

  return new Date(date).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
};

function MetricCard({ title, value, description, icon }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <span className="text-2xl">{icon}</span>
      </div>
      <p className="mt-4 text-2xl font-bold text-slate-900 sm:text-3xl">
        {value}
      </p>
      <p className="mt-2 text-sm text-slate-500">{description}</p>
    </article>
  );
}

function OrganizerDashboard() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [analytics, setAnalytics] = useState(null);
  const [attendees, setAttendees] = useState([]);

  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [sendingAnnouncement, setSendingAnnouncement] = useState(false);

  const [pageError, setPageError] = useState('');
  const [dashboardError, setDashboardError] = useState('');
  const [announcementSuccess, setAnnouncementSuccess] = useState('');
  const [announcementError, setAnnouncementError] = useState('');

  const [announcementForm, setAnnouncementForm] = useState({
    title: '',
    message: '',
  });

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  useEffect(() => {
    let active = true;

    const loadEvents = async () => {
      setLoadingEvents(true);
      setPageError('');

      try {
        const response = await api.get('/events/organizer/my-events');

        if (!active) return;

        const eventList = response.data.events || [];
        setEvents(eventList);

        if (eventList.length > 0) {
          setSelectedEventId(eventList[0]._id);
        }
      } catch (error) {
        if (active) {
          setPageError(
            error.response?.data?.message || 'Unable to load your events.'
          );
        }
      } finally {
        if (active) setLoadingEvents(false);
      }
    };

    loadEvents();

    return () => {
      active = false;
    };
  }, []);

  const loadDashboard = useCallback(async () => {
    if (!selectedEventId) {
      setAnalytics(null);
      setAttendees([]);
      return;
    }

    setLoadingDashboard(true);
    setDashboardError('');
    setAnnouncementSuccess('');
    setAnnouncementError('');

    try {
      const [dashboardResponse, attendeeResponse] = await Promise.all([
        api.get(`/organizer/events/${selectedEventId}/dashboard`),
        api.get(`/organizer/events/${selectedEventId}/attendees`),
      ]);

      setAnalytics(dashboardResponse.data.data);
      setAttendees(attendeeResponse.data.attendees || []);
    } catch (error) {
      setAnalytics(null);
      setAttendees([]);
      setDashboardError(
        error.response?.data?.message ||
          'Unable to load dashboard information. Please try again.'
      );
    } finally {
      setLoadingDashboard(false);
    }
  }, [selectedEventId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadDashboard();
    }, 0);

    return () => clearTimeout(timer);
  }, [loadDashboard]);

  const handleExport = async () => {
    if (!selectedEventId) return;

    setExporting(true);

    try {
      const response = await api.get(
        `/organizer/events/${selectedEventId}/attendees/export`,
        { responseType: 'blob' }
      );

      const blob = new Blob([response.data], {
        type: 'text/csv;charset=utf-8;',
      });

      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = downloadUrl;
      link.download = `eventhub-attendees-${selectedEventId}.csv`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(downloadUrl);
    } catch {
      setDashboardError('Unable to export the attendee CSV.');
    } finally {
      setExporting(false);
    }
  };

  const handleAnnouncementChange = (event) => {
    setAnnouncementForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  };

  const handleAnnouncementSubmit = async (event) => {
    event.preventDefault();

    if (!selectedEventId) return;

    setSendingAnnouncement(true);
    setAnnouncementError('');
    setAnnouncementSuccess('');

    try {
      const response = await api.post(
        `/organizer/events/${selectedEventId}/announcements`,
        announcementForm
      );

      const recipientCount = response.data.data.recipientCount;

      setAnnouncementSuccess(
        `Announcement saved successfully for ${recipientCount} confirmed attendee(s).`
      );

      setAnnouncementForm({
        title: '',
        message: '',
      });
    } catch (error) {
      setAnnouncementError(
        error.response?.data?.message || 'Unable to save the announcement.'
      );
    } finally {
      setSendingAnnouncement(false);
    }
  };

  const selectedEvent = events.find(
    (item) => item._id === selectedEventId
  );

  const eventData = analytics?.event;
  const summary = analytics?.analytics;

  const soldPercentage = Math.min(
    100,
    Math.max(0, Number(summary?.soldPercentage || 0))
  );

  return (
    <div className="min-h-screen bg-slate-100 md:flex">
      <aside className="flex w-full flex-col bg-slate-950 text-white md:min-h-screen md:w-64">
        <div className="border-b border-slate-800 px-6 py-6">
          <h1 className="text-2xl font-bold text-indigo-400">
            EventHub<span className="text-white">.</span>
          </h1>
          <p className="mt-1 text-sm text-slate-400">Organizer Portal</p>
        </div>

        <nav className="flex gap-2 overflow-x-auto p-4 md:flex-1 md:flex-col">
          <button
            type="button"
            className="flex shrink-0 items-center gap-3 rounded-lg bg-indigo-600 px-4 py-3 text-left text-sm font-medium text-white md:w-full"
          >
            <span>📊</span>
            Dashboard
          </button>

          <button
            type="button"
            onClick={() => navigate('/events')}
            className="flex shrink-0 items-center gap-3 rounded-lg px-4 py-3 text-left text-sm font-medium text-slate-400 transition hover:bg-slate-800 hover:text-white md:w-full"
          >
            <span>🔍</span>
            Explore Events
          </button>
        </nav>

        <div className="border-t border-slate-800 p-4">
          <div className="mb-4">
            <p className="font-semibold text-white">
              {user?.name || 'Organizer'}
            </p>
            <p className="break-all text-xs text-slate-400">
              {user?.email}
            </p>
          </div>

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
              Organizer Dashboard
            </p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
              Welcome, {user?.name || 'Organizer'}!
            </h2>
            <p className="mt-2 text-slate-500">
              Monitor event performance and manage your attendees.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <p className="text-xs text-slate-500">Your role</p>
            <p className="font-semibold capitalize text-slate-800">
              {user?.role || 'Organizer'}
            </p>
          </div>
        </header>

        {pageError && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {pageError}
          </div>
        )}

        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <label
            htmlFor="event-selector"
            className="mb-2 block text-sm font-semibold text-slate-700"
          >
            Select an event
          </label>

          {loadingEvents ? (
            <p className="text-sm text-slate-500">Loading your events...</p>
          ) : events.length === 0 ? (
            <div>
              <p className="text-sm text-slate-500">
                You haven't created any events yet.
              </p>
            </div>
          ) : (
            <select
              id="event-selector"
              value={selectedEventId}
              onChange={(event) => setSelectedEventId(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:max-w-xl"
            >
              {events.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.title} ({item.status})
                </option>
              ))}
            </select>
          )}
        </section>

        {selectedEventId && (
          <div className="mb-6">
            <button
              type="button"
              onClick={() =>
                navigate(`/organizer/events/${selectedEventId}/check-in`)
              }
              className="rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              📷 Open QR Check-in
            </button>
          </div>
        )}

        {loadingDashboard && (
          <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Loading event analytics...
          </div>
        )}

        {dashboardError && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {dashboardError}
            <button
              type="button"
              onClick={loadDashboard}
              className="ml-3 font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        {!loadingEvents && events.length === 0 && !pageError && (
          <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center">
            <span className="text-4xl">🎟️</span>
            <h3 className="mt-4 text-lg font-bold text-slate-800">
              No events to display
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              Create an event to start viewing organizer analytics.
            </p>
          </section>
        )}

        {summary && !loadingDashboard && (
          <>
            <section className="mb-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                title="Total Revenue"
                value={formatCurrency(summary.revenue)}
                description="From confirmed, successful bookings"
                icon="💰"
              />

              <MetricCard
                title="Confirmed Bookings"
                value={summary.confirmedBookings}
                description="Successful attendee bookings"
                icon="🎫"
              />

              <MetricCard
                title="Tickets Sold"
                value={summary.ticketsSold}
                description="Total seats booked"
                icon="📈"
              />

              <MetricCard
                title="Remaining Seats"
                value={summary.remainingSeats}
                description={`Event capacity: ${eventData.capacity}`}
                icon="🪑"
              />
            </section>

            <section className="mb-8 grid gap-6 xl:grid-cols-2">
              <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-lg font-bold text-slate-900">
                  Ticket Sales Overview
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Percentage of event capacity sold
                </p>

                <div className="mt-6 flex items-end justify-between gap-4">
                  <p className="text-4xl font-bold text-indigo-700">
                    {soldPercentage.toFixed(2)}%
                  </p>
                  <p className="text-sm text-slate-500">
                    {summary.ticketsSold} of {eventData.capacity} tickets
                  </p>
                </div>

                <div
                  className="mt-4 h-4 overflow-hidden rounded-full bg-slate-100"
                  role="progressbar"
                  aria-label="Ticket sales percentage"
                  aria-valuenow={soldPercentage}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all duration-500"
                    style={{ width: `${soldPercentage}%` }}
                  />
                </div>

                <div className="mt-5 flex justify-between text-sm text-slate-500">
                  <span>Sold: {summary.ticketsSold}</span>
                  <span>Available: {summary.remainingSeats}</span>
                </div>
              </article>

              <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h3 className="text-lg font-bold text-slate-900">
                  Revenue Summary
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Confirmed booking revenue for this event
                </p>

                <p className="mt-7 text-3xl font-bold text-emerald-700">
                  {formatCurrency(summary.revenue)}
                </p>

                <div className="mt-5 rounded-xl bg-emerald-50 p-4">
                  <p className="text-sm text-emerald-800">
                    Revenue is calculated from bookings with confirmed status
                    and successful payment.
                  </p>
                </div>

                <p className="mt-4 text-sm text-slate-500">
                  {summary.confirmedBookings} confirmed booking(s)
                </p>
              </article>
            </section>

            <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xl font-bold text-slate-900">
                    Attendee Roster
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Confirmed attendees for {eventData.title}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleExport}
                  disabled={exporting}
                  className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {exporting ? 'Exporting...' : '↓ Export CSV'}
                </button>
              </div>

              {attendees.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 px-5 py-10 text-center">
                  <p className="font-semibold text-slate-700">
                    No confirmed attendees yet
                  </p>
                  <p className="mt-2 text-sm text-slate-500">
                    Attendees will appear here after successful bookings.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                        <th className="px-3 py-3 font-semibold">Attendee</th>
                        <th className="px-3 py-3 font-semibold">Booking Ref</th>
                        <th className="px-3 py-3 font-semibold">Seats</th>
                        <th className="px-3 py-3 font-semibold">Tickets</th>
                        <th className="px-3 py-3 font-semibold">Amount</th>
                        <th className="px-3 py-3 font-semibold">Confirmed</th>
                      </tr>
                    </thead>

                    <tbody>
                      {attendees.map((attendee) => (
                        <tr
                          key={attendee.bookingReference}
                          className="border-b border-slate-100 last:border-0"
                        >
                          <td className="px-3 py-4">
                            <p className="font-semibold text-slate-800">
                              {attendee.name}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {attendee.email}
                            </p>
                          </td>

                          <td className="px-3 py-4 font-medium text-slate-700">
                            {attendee.bookingReference}
                          </td>

                          <td className="px-3 py-4 text-slate-600">
                            {attendee.seatNumbers.join(', ')}
                          </td>

                          <td className="px-3 py-4 text-slate-600">
                            {attendee.ticketCount}
                          </td>

                          <td className="px-3 py-4 font-semibold text-slate-800">
                            {formatCurrency(attendee.totalAmount)}
                          </td>

                          <td className="px-3 py-4 text-slate-600">
                            {formatDate(attendee.confirmedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-xl font-bold text-slate-900">
                Send Event Announcement
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Save an announcement for confirmed attendees of this event.
              </p>

              {announcementSuccess && (
                <div className="mt-5 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
                  {announcementSuccess}
                </div>
              )}

              {announcementError && (
                <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {announcementError}
                </div>
              )}

              <form
                onSubmit={handleAnnouncementSubmit}
                className="mt-5 space-y-4"
              >
                <div>
                  <label
                    htmlFor="announcement-title"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Announcement Title
                  </label>
                  <input
                    id="announcement-title"
                    name="title"
                    type="text"
                    maxLength={120}
                    required
                    value={announcementForm.title}
                    onChange={handleAnnouncementChange}
                    placeholder="Example: Important event update"
                    className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="announcement-message"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Message
                  </label>
                  <textarea
                    id="announcement-message"
                    name="message"
                    value={announcementForm.message}
                    onChange={handleAnnouncementChange}
                    maxLength={2000}
                    required
                    placeholder="Write your announcement..."
                    rows={4}
                    className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                  <p className="mt-1 text-right text-xs text-slate-400">
                    {announcementForm.message.length}/2000 characters
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={sendingAnnouncement}
                  className="rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {sendingAnnouncement
                    ? 'Saving announcement...'
                    : 'Save Announcement'}
                </button>
              </form>

              <p className="mt-4 text-xs text-slate-500">
                Note: This feature records the announcement and its intended
                recipients in EventHub. It does not send email or SMS messages.
              </p>
            </section>
          </>
        )}

        {selectedEvent && !summary && !loadingDashboard && !dashboardError && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
            Select an event to view its dashboard.
          </div>
        )}

        <footer className="mt-8 text-center text-xs text-slate-400">
          EventHub Organizer Portal
        </footer>
      </main>
    </div>
  );
}

export default OrganizerDashboard;
