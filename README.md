# SchoolPoint

SchoolPoint is a modern educational platform designed to simplify school management, academic performance tracking, and digital learning processes.

> **Status:** Active Development 🚧

---

## Overview

SchoolPoint provides a unified platform for:

- Student performance tracking
- Electronic journals and gradebooks
- Curriculum management
- Gamification and achievements
- User and role management
- Audit logging
- Administrative dashboard
- REST API for frontend applications

---

## Technology Stack

### Backend

- Java 21
- Spring Boot 3
- Spring Security
- Spring Data JPA
- PostgreSQL
- Flyway
- MapStruct
- Maven

### Frontend

- React
- TypeScript
- Material UI

### Infrastructure

- Docker
- Docker Compose

---

## Project Structure

```
SchoolPoint-Monorepo
│
├── backend/      # Spring Boot API
├── frontend/     # React application
└── README.md
```

---

## Current Modules

- Authentication
- User Management
- RBAC / Permissions
- Academic Performance
- Subjects
- Grade Scales
- Audit System
- Administration

---

## Getting Started

### Backend

```bash
cd backend
./mvnw spring-boot:run
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

---

## Roadmap

- [x] Authentication
- [x] RBAC
- [x] Audit System
- [x] Grade Management
- [ ] Learning Content
- [ ] Notifications
- [ ] Parent Portal
- [ ] Teacher Workspace
- [ ] Student Dashboard

---

## License

Private repository.
