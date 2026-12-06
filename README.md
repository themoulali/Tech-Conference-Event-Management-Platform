# EventHub - Tech Conference & Event Management Platform
A full-stack conference and event management platform built with the MERN stack. EventHub provides attendee ticket booking, temporary seat reservations, QR-based tickets, organizer analytics, and event check-in functionality.
## Live Application
| Service | URL |
|---|---|
| Frontend | https://tech-conference-event-management-pl-nine.vercel.app |
| Backend API | https://tech-conference-event-management-platform.onrender.com |
| API Health Check | https://tech-conference-event-management-platform.onrender.com/api/health |
| GitHub Repository | https://github.com/themoulali/Tech-Conference-Event-Management-Platform |
## Features
### Attendee Features
- User registration and login.
- JWT-based authentication.
- Browse published events and view event details.
- View event ticket availability.
- Select seats and temporarily hold them.
- Book multiple seats in a single booking.
- Mock payment processing.
- Generate QR tickets after successful bookings.
- View booking confirmation.
- Access My Tickets.
- View upcoming and past bookings.
- Cancel eligible bookings.
### Organizer Features
- Organizer authentication and protected dashboard.
- Manage and publish events.
- View event analytics and ticket sales.
- View attendee rosters.
- Export attendee information as CSV.
- Create event announcements.
- Scan tickets using a camera-based QR scanner.
- Manually enter QR tokens for check-in.
- View check-in statistics.
- Receive real-time check-in updates.
### Real-Time and Booking Features
- Temporary seat holds with a countdown.
- Seat availability updates using Socket.IO.
- MongoDB transactions for booking operations.
- Signed QR ticket tokens.
- Duplicate check-in prevention.
- Booking cancellation with seat availability restoration.
## Technology Stack
### Frontend
- React 18
- Vite
- JavaScript (ES6+)
- Tailwind CSS
- React Router DOM
- Zustand
- TanStack React Query
- Axios
- Socket.IO Client
- html5-qrcode
### Backend
- Node.js
- Express.js
- MongoDB Atlas
- Mongoose
- JSON Web Tokens (JWT)
- bcryptjs
- Socket.IO
- qrcode
### Testing and Tools
- Jest
- Supertest
- ESLint
- Git and GitHub
- Vercel
- Render
- MongoDB Atlas
## Project Structure
```text
EventHub 5/
├── backend/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── scripts/
│   ├── services/
│   ├── tests/
│   ├── app.js
│   └── server.js
│
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   ├── components/
│   │   └── lib/
│   ├── index.html
│   └── package.json
│
├── docs/
│   ├── architecture.md
│   ├── database-schema.md
│   └── testing-report.md
│
├── .gitignore
├── package.json
├── package-lock.json
└── vercel.json
```
## Getting Started
### Prerequisites
Install the following before running the project:
- Node.js and npm.
- MongoDB Atlas account or a compatible MongoDB database.
- Git.
### 1. Clone the repository
```powershell
git clone https://github.com/themoulali/Tech-Conference-Event-Management-Platform.git
cd Tech-Conference-Event-Management-Platform
```
### 2. Install dependencies
Run this command from the project root:
```powershell
npm install
```
### 3. Configure backend environment variables
Create a `.env` file inside the `backend` directory.
Use `backend/.env.example` as the configuration reference.
```env
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb+srv://YOUR_USERNAME:YOUR_PASSWORD@YOUR_CLUSTER/eventhub_task5?retryWrites=true&w=majority
JWT_SECRET=replace_with_a_long_random_secret
TICKET_QR_SECRET=replace_with_a_secure_random_secret
ORGANIZER_PASSWORD=replace_with_a_secure_password
```
Replace the example values with your own configuration.
Use strong, unique secrets. Never commit `.env` files or expose database credentials.
### 4. Configure frontend environment variables
For local development, the frontend uses the Vite development proxy configuration where applicable.
For production deployments, configure:
```env
VITE_API_URL=https://your-backend-domain
VITE_SOCKET_URL=https://your-backend-domain
```
For local development, the frontend defaults to the local API and Socket.IO configuration when production environment variables are absent.
### 5. Start the backend
Open a terminal at the project root:
```powershell
npm run dev:backend
```
The backend runs on:
```text
http://localhost:5000
```
Check the health endpoint:
```text
http://localhost:5000/api/health
```
### 6. Start the frontend
Open another terminal at the project root:
```powershell
npm run dev:frontend
```
The frontend runs at:
```text
http://localhost:5173
```
## Testing
Run backend integration tests from the project root:
```powershell
npm test
```
Run frontend lint:
```powershell
npm run lint --workspace frontend
```
Create a frontend production build:
```powershell
npm run build --workspace frontend
```
### Recorded Test Results
| Test Area | Result |
|---|---|
| Backend integration tests | 51/51 passed |
| Backend test suites | 4 passed |
| Frontend lint | Passed |
| Frontend production build | Passed |
| Responsive design audit | Passed |
| Production feature verification | 8 major feature areas passed |
See [Testing Report](docs/testing-report.md) for the detailed results.
## Database Documentation
EventHub uses MongoDB Atlas and Mongoose.
The database contains the following collections:
- Users
- Events
- Seats
- Bookings
- Tickets
- Announcements
For fields, relationships, indexes, and data integrity details, see [Database Schema](docs/database-schema.md).
## System Architecture
The application follows a client-server architecture:
1. React provides the attendee and organizer interfaces.
2. Axios communicates with the Express REST API.
3. JWT middleware authenticates protected requests.
4. Role-based authorization controls attendee and organizer access.
5. Mongoose manages MongoDB Atlas data.
6. Socket.IO provides real-time communication.
7. QR tokens support ticket verification and check-in.
See [System Architecture](docs/architecture.md) for architecture diagrams and detailed workflows.
## Deployment
| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | MongoDB Atlas |
The frontend uses environment variables to connect to the deployed backend API and Socket.IO server.
## Important Implementation Notes
- The payment service uses mock payment processing. No real payment gateway is integrated.
- Event announcements are stored with recipient information. External email and SMS delivery are not implemented.
- QR ticket verification is performed by the backend.
- Booking and cancellation operations use database transactions.
- Seat holds are temporary and expire automatically.
## Future Improvements
- Integrate a real payment gateway.
- Add email and SMS notifications.
- Add advanced event analytics and reporting.
- Add automated end-to-end browser testing.
- Improve event discovery with additional filters and recommendations.
## Author
 Shaik Moulali 
GitHub: https://github.com/themoulali
## License
This project was developed as a full-stack event management platform project.
