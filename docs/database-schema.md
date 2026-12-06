# EventHub - MongoDB Database Schema

## Overview

EventHub uses MongoDB Atlas with Mongoose for data persistence.

The database contains six primary collections:

1. Users
2. Events
3. Seats
4. Bookings
5. Tickets
6. Announcements

MongoDB ObjectId references connect related documents.

---

## 1. Users Collection

Model: `User.js`

Stores attendee and organizer account information.

| Field | Type | Rules |
|---|---|---|
| name | String | Required, trimmed |
| email | String | Required, unique, lowercase, trimmed |
| password | String | Required, excluded from queries by default |
| role | String | attendee or organizer; defaults to attendee |
| createdAt | Date | Mongoose timestamp |
| updatedAt | Date | Mongoose timestamp |

### Relationships

- One organizer can create multiple events.
- One attendee can have multiple bookings.
- Attendees can receive event announcements.

---

## 2. Events Collection

Model: `Event.js`

Stores conference and event information, organizer ownership, ticket tiers, and availability.

| Field | Type | Rules |
|---|---|---|
| title | String | Required, maximum 120 characters |
| description | String | Required, maximum 5000 characters |
| category | String | Technology, Workshop, Conference, Networking, Career, Other |
| date | Date | Required |
| startTime | String | Required, HH:mm format |
| endTime | String | Required, HH:mm format |
| venue | String | Required |
| location | String | Required |
| price | Number | Required, minimum 0 |
| capacity | Number | Required, minimum 1 |
| availableSeats | Number | Required, minimum 0 |
| ticketTiers | Array | Embedded ticket tier documents |
| organizer | ObjectId | Reference to User |
| status | String | draft, published, cancelled |
| createdAt | Date | Mongoose timestamp |
| updatedAt | Date | Mongoose timestamp |

### Embedded Ticket Tier

Each event can contain multiple ticket tiers.

| Field | Type | Rules |
|---|---|---|
| name | String | Required, maximum 60 characters |
| price | Number | Required, minimum 0 |
| capacity | Number | Required, minimum 1 |
| availableSeats | Number | Required, minimum 0 |

### Indexes

- `status + date + category`
- `organizer`

---

## 3. Seats Collection

Model: `Seat.js`

Stores individual seat availability and temporary reservations.

| Field | Type | Description |
|---|---|---|
| event | ObjectId | Reference to Event |
| ticketTier | ObjectId | Reference to embedded ticket tier |
| seatNumber | String | Seat identifier |
| status | String | available, held, booked |
| heldBy | ObjectId | User holding the seat |
| holdExpiresAt | Date | Temporary hold expiry |
| booking | ObjectId | Reference to Booking |
| createdAt | Date | Mongoose timestamp |
| updatedAt | Date | Mongoose timestamp |

### Indexes

- Unique compound index: `event + seatNumber`
- `status + holdExpiresAt` for expired hold lookup

### Seat lifecycle

`available -> held -> booked`

A temporary hold can expire and the seat can become available again.

---

## 4. Bookings Collection

Model: `Booking.js`

Stores attendee booking information, selected seats, payment status, and booking confirmation.

| Field | Type | Description |
|---|---|---|
| bookingReference | String | Required, unique booking reference |
| attendee | ObjectId | Reference to User |
| event | ObjectId | Reference to Event |
| seats | Array | Embedded booked seat details |
| totalAmount | Number | Required, minimum 0 |
| currency | String | Defaults to INR |
| status | String | pending, confirmed, failed, cancelled |
| paymentStatus | String | pending, succeeded, failed |
| paymentReference | String | Mock payment reference |
| paymentMethod | String | Defaults to mock |
| confirmedAt | Date | Booking confirmation timestamp |
| createdAt | Date | Mongoose timestamp |
| updatedAt | Date | Mongoose timestamp |

### Embedded Booking Seat

| Field | Type |
|---|---|
| seat | ObjectId reference to Seat |
| ticketTier | ObjectId |
| seatNumber | String |
| price | Number |

### Indexes

- `attendee + createdAt`
- `event + status`
- Unique `bookingReference`

### Payment note

The current implementation uses a mock payment service for development and demonstration. It does not process real payments.

---

## 5. Tickets Collection

Model: `Ticket.js`

Stores individual tickets generated after successful booking confirmation.

| Field | Type | Description |
|---|---|---|
| ticketCode | String | Required, unique ticket code |
| booking | ObjectId | Reference to Booking |
| attendee | ObjectId | Reference to User |
| event | ObjectId | Reference to Event |
| seat | ObjectId | Reference to Seat |
| ticketTier | ObjectId | Ticket tier reference |
| qrToken | String | Signed QR token, excluded from queries by default |
| status | String | valid, used, cancelled |
| issuedAt | Date | Ticket issue timestamp |
| checkedInAt | Date | Check-in timestamp |
| createdAt | Date | Mongoose timestamp |
| updatedAt | Date | Mongoose timestamp |

### Indexes

- Unique compound index: `event + seat`
- `attendee + createdAt`
- `booking`

### Ticket lifecycle

`valid -> used`

A ticket can also become `cancelled` when its booking is cancelled, subject to the cancellation rules.

---

## 6. Announcements Collection

Model: `Announcement.js`

Stores announcements created by event organizers and their attendee recipient references.

| Field | Type | Description |
|---|---|---|
| event | ObjectId | Reference to Event |
| organizer | ObjectId | Reference to User |
| title | String | Required, maximum 120 characters |
| message | String | Required, maximum 2000 characters |
| recipients | Array | User ObjectId references |
| sentAt | Date | Defaults to current date |
| createdAt | Date | Mongoose timestamp |
| updatedAt | Date | Mongoose timestamp |

### Index

- `event + sentAt`

### Announcement note

The application stores announcement content and recipient references. This implementation does not provide external email or SMS delivery.

---

## Entity Relationships

- User (organizer) -> Events: one-to-many
- User (attendee) -> Bookings: one-to-many
- User (attendee) -> Tickets: one-to-many
- Event -> Seats: one-to-many
- Event -> Bookings: one-to-many
- Event -> Tickets: one-to-many
- Event -> Announcements: one-to-many
- Booking -> Tickets: one-to-many
- Booking -> Seats: references selected seats
- Announcement -> Users: recipient references

Ticket tiers are embedded documents inside Event documents. Booking seat details are embedded inside Booking documents.

---

## Data Integrity

The application uses:

- Mongoose schema validation.
- MongoDB ObjectId references.
- Unique indexes to prevent duplicate seat numbers within an event.
- Unique ticket codes and booking references.
- Unique event-seat ticket combinations.
- MongoDB transactions for booking and cancellation operations.
- Atomic seat updates to prevent conflicting reservations.