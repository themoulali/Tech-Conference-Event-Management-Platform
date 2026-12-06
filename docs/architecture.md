# EventHub - System Architecture
## 1. Project Overview
EventHub is a full-stack conference and event management platform built using React, Node.js, Express.js, MongoDB Atlas, and Socket.IO.
The platform provides separate experiences for attendees and organizers.
### Attendee capabilities
- Register and log in.
- Discover published events.
- View event details and ticket availability.
- Select seats and temporarily hold them.
- Book tickets and receive QR tickets.
- View booking confirmation.
- View and cancel eligible bookings.
### Organizer capabilities
- Manage events.
- View dashboard analytics.
- View attendee rosters.
- Export attendee information as CSV.
- Create event announcements.
- Scan and validate QR tickets.
- Monitor check-in statistics.
---
## 2. Technology Architecture
| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | React 18 | User interface |
| Frontend tooling | Vite | Development and production build |
| Styling | Tailwind CSS | Responsive interface |
| Routing | React Router DOM | Page navigation and protected routes |
| State management | Zustand | Client-side state management |
| Data fetching | TanStack React Query | Server-state management |
| HTTP client | Axios | REST API communication |
| QR scanner | html5-qrcode | Camera-based QR scanning |
| Real-time client | Socket.IO Client | Live event updates |
| Backend | Node.js | Server runtime |
| API framework | Express.js | REST endpoints and middleware |
| Authentication | JWT and bcryptjs | Authentication and password hashing |
| Database | MongoDB Atlas | Persistent application data |
| ODM | Mongoose | Database models and operations |
| Real-time server | Socket.IO | Event rooms and live updates |
| QR generation | qrcode | QR image generation |
| Testing | Jest and Supertest | Backend integration testing |
---
## 3. High-Level System Architecture
```mermaid
flowchart TB
    A[Attendee Browser]
    O[Organizer Browser]
    subgraph Frontend["React 18 + Vite Frontend"]
        R[React Router]
        UI[Attendee and Organizer Pages]
        STATE[Zustand and React Query]
        AXIOS[Axios API Client]
        CLIENTSOCKET[Socket.IO Client]
        SCANNER[QR Camera Scanner]
    end
    subgraph Backend["Node.js + Express Backend"]
        API[Express REST API]
        AUTH[JWT Authentication and Role Middleware]
        ROUTES[API Routes]
        SERVICES[Business Services]
        SOCKET[Socket.IO Server]
    end
    DB[(MongoDB Atlas)]
    A --> R
    O --> R
    R --> UI
    UI --> STATE
    UI --> SCANNER
    STATE --> AXIOS
    UI --> CLIENTSOCKET
    AXIOS --> API
    API --> AUTH
    AUTH --> ROUTES
    ROUTES --> SERVICES
    SERVICES --> DB
    CLIENTSOCKET <--> SOCKET
    API --> DB
```
---
## 4. Authentication Flow
EventHub uses JWT-based authentication and role-based authorization.
```mermaid
sequenceDiagram
    actor User
    participant UI as React Frontend
    participant API as Express API
    participant Auth as Auth Middleware
    participant DB as MongoDB Atlas
    User->>UI: Submit login credentials
    UI->>API: POST /api/auth/login
    API->>DB: Find user by email
    DB-->>API: User record
    API->>API: Compare password using bcrypt
    API->>API: Generate JWT
    API-->>UI: Return token and user details
    UI->>UI: Store eventhub_token
    User->>UI: Request protected resource
    UI->>API: Request with Bearer JWT
    API->>Auth: Verify token and load user
    Auth->>DB: Retrieve user
    DB-->>Auth: User and role
    Auth-->>API: Authorized request
    API-->>UI: Protected resource response
```
---
## 5. Seat Reservation and Booking Flow
The seat reservation process uses temporary holds and database transactions to protect seat availability.
```mermaid
flowchart TD
    A[Attendee selects event] --> B[Load event seat map]
    B --> C[Select available seats]
    C --> D[Request temporary seat holds]
    D --> E{Hold successful?}
    E -->|No| F[Show unavailable seat]
    F --> B
    E -->|Yes| G[Start hold countdown]
    G --> H[Submit booking request]
    H --> I[Validate user, event and seat holds]
    I --> J[Start MongoDB transaction]
    J --> K[Create pending booking]
    K --> L[Process mock payment]
    L --> M{Payment successful?}
    M -->|No| N[Mark booking failed]
    N --> O[Release held seats]
    M -->|Yes| P[Confirm booking]
    P --> Q[Mark seats as booked]
    Q --> R[Generate QR tickets]
    R --> S[Return booking and tickets]
    S --> T[Display booking confirmation]
```
---
## 6. Frontend Application Structure
The frontend is a React application built with Vite.
Main responsibilities:
- `App.jsx`: Defines application routes and role-protected pages.
- `main.jsx`: Initializes the React application and router.
- `lib/api.js`: Configures Axios and attaches the JWT to API requests.
- `lib/socket.js`: Configures the Socket.IO client.
- `pages/`: Contains attendee and organizer screens.
- `components/`: Contains reusable interface components where applicable.
### Main application routes
| Route | Access |
|---|---|
| `/login` | Public |
| `/register` | Public |
| `/attendee/dashboard` | Attendee |
| `/events` | Attendee |
| `/events/:id` | Attendee |
| `/booking/confirmation` | Attendee |
| `/attendee/tickets` | Attendee |
| `/organizer/dashboard` | Organizer |
| `/organizer/events/:eventId/check-in` | Organizer |
---
## 7. Backend Application Structure
The backend uses Express.js and Mongoose.
| Directory | Responsibility |
|---|---|
| `config/` | Database configuration |
| `controllers/` | HTTP request handling |
| `middleware/` | Authentication, authorization and error handling |
| `models/` | MongoDB data models |
| `routes/` | REST API route definitions |
| `services/` | Booking, payment, ticket and check-in business logic |
| `tests/` | Jest and Supertest integration tests |
| `scripts/` | Backend utility scripts |
### Main API route groups
| Route prefix | Responsibility |
|---|---|
| `/api/auth` | Registration and login |
| `/api/events` | Event discovery and organizer event management |
| `/api/seats` | Seat maps, temporary holds and releases |
| `/api/bookings` | Booking, ticket retrieval and cancellation |
| `/api/organizer` | Organizer analytics, attendees, CSV and announcements |
| `/api/organizer` | Organizer check-in and check-in statistics |
| `/api/health` | Backend health check |
---
## 8. Real-Time Communication
Socket.IO provides real-time communication between the frontend and backend.
- Clients can join published event rooms.
- Seat availability updates can be shared with connected clients.
- Check-in updates are emitted to the corresponding event room.
- The frontend listens for real-time updates and refreshes relevant information.
Event room naming convention:
`event:<eventId>`
---
## 9. Ticket QR and Check-In Architecture
1. A successful booking creates confirmed tickets.
2. The ticket service generates a signed QR token for each ticket.
3. The QR code is generated as a PNG data URL.
4. Attendees can view QR tickets in booking confirmation and My Tickets.
5. Organizers scan the QR code using the camera scanner or enter the token manually.
6. The backend verifies the signed token and ticket details.
7. A valid ticket is marked as used.
8. Duplicate check-ins and invalid tickets are rejected.
9. Check-in statistics are updated and broadcast through Socket.IO.
---
## 10. Deployment Architecture
| Component | Hosting |
|---|---|
| React frontend | Vercel |
| Express backend | Render |
| Database | MongoDB Atlas |
| Real-time communication | Socket.IO on the Render backend |
### Production URLs
- Frontend: https://tech-conference-event-management-pl-nine.vercel.app
- Backend: https://tech-conference-event-management-platform.onrender.com
- Health check: https://tech-conference-event-management-platform.onrender.com/api/health
---
## 11. Security and Data Integrity
- Passwords are hashed using bcrypt.
- JWT authentication protects private API endpoints.
- Role-based middleware separates attendee and organizer permissions.
- Organizers can access only their own event management data.
- Seat holds are time-limited.
- Booking operations use MongoDB transactions.
- Database constraints and indexes help prevent duplicate seat bookings and tickets.
- QR tokens are signed and verified by the backend.
- Sensitive configuration values are stored in environment variables.
---
## 12. Implementation Notes
- Payment processing uses a development mock payment service; no real payment gateway is integrated.
- Announcements are stored with their recipient information; external email and SMS delivery are not implemented.
- QR check-in supports camera scanning and manual token entry.
- MongoDB Atlas provides persistent application data.
