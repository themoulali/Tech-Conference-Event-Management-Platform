import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import useAuthStore from './store/authStore';
import Login from './pages/Login';
import Register from './pages/Register';
import AttendeeDashboard from './pages/AttendeeDashboard';
import EventDiscovery from './pages/EventDiscovery';
import EventDetails from './pages/EventDetails';
import BookingConfirmation from './pages/BookingConfirmation';
import OrganizerDashboard from './pages/OrganizerDashboard';
import OrganizerCheckIn from './pages/OrganizerCheckIn';
import MyTickets from './pages/MyTickets';

function HomeRedirect() {
  const user = useAuthStore((state) => state.user);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return user.role === 'organizer'
    ? <Navigate to="/organizer/dashboard" replace />
    : <Navigate to="/attendee/dashboard" replace />;
}

function Placeholder({ title }) {
  return (
    <main className="min-h-screen flex items-center justify-center">
      <h1 className="text-3xl font-bold">{title}</h1>
    </main>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />

      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route element={<ProtectedRoute allowedRoles={['attendee']} />}>
        <Route
          path="/attendee/dashboard"
          element={<AttendeeDashboard />}
        />
        <Route
          path="/events"
          element={<EventDiscovery />}
        />
        <Route
          path="/events/:id"
          element={<EventDetails />}
        />
        <Route
          path="/booking/confirmation"
          element={<BookingConfirmation />}
        />
        <Route
          path="/attendee/tickets"
          element={<MyTickets />}
        />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['organizer']} />}>
        <Route
          path="/organizer/dashboard"
          element={<OrganizerDashboard />}
        />
        <Route
          path="/organizer/events/:eventId/check-in"
          element={<OrganizerCheckIn />}
        />
      </Route>

      <Route path="/unauthorized" element={<Placeholder title="Access Denied" />} />
      <Route path="*" element={<Placeholder title="404 - Page Not Found" />} />
    </Routes>
  );
}

export default App;