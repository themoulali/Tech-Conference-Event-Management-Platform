
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../store/authStore';

function AttendeeDashboard() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const menuItems = [
    { label: 'Dashboard', icon: '🏠', active: true },
    { label: 'Explore Events', icon: '🔍', active: false, path: '/events' },
    { label: 'My Tickets', icon: '🎟️' },
    { label: 'Past Events', icon: '📅' },
    { label: 'My Profile', icon: '👤' },
  ];

  return (
    <div className="min-h-screen bg-slate-100 md:flex">
      {/* Sidebar */}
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
              disabled={!item.active && !item.path}
              className={`flex shrink-0 items-center gap-3 rounded-lg px-4 py-3 text-left text-sm font-medium transition md:w-full ${
                item.active
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span>{item.icon}</span>
              {item.label}
              {!item.active && (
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

      {/* Main Content */}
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

        {/* Summary Cards */}
        <section className="mb-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <p className="font-medium text-slate-500">My Tickets</p>
              <span className="text-2xl">🎟️</span>
            </div>
            <p className="text-3xl font-bold text-slate-900">0</p>
            <p className="mt-2 text-sm text-slate-500">
              Your confirmed bookings
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <p className="font-medium text-slate-500">Upcoming Events</p>
              <span className="text-2xl">📅</span>
            </div>
            <p className="text-3xl font-bold text-slate-900">0</p>
            <p className="mt-2 text-sm text-slate-500">
              Events you're attending
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:col-span-2 xl:col-span-1">
            <div className="mb-4 flex items-center justify-between">
              <p className="font-medium text-slate-500">Past Events</p>
              <span className="text-2xl">🏆</span>
            </div>
            <p className="text-3xl font-bold text-slate-900">0</p>
            <p className="mt-2 text-sm text-slate-500">
              Events you've attended
            </p>
          </div>
        </section>

        {/* Upcoming Events */}
        <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h3 className="text-xl font-bold text-slate-900">
              Upcoming Events
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Keep track of your upcoming conferences.
            </p>
          </div>

          <div className="rounded-xl border border-dashed border-slate-300 px-5 py-12 text-center">
            <span className="text-4xl">📅</span>
            <h4 className="mt-4 font-semibold text-slate-800">
              No upcoming events yet
            </h4>
            <p className="mt-2 text-sm text-slate-500">
              Your booked events will appear here.
            </p>
          </div>
        </section>

        {/* Profile */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-xl font-bold text-slate-900">
            My Profile
          </h3>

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
