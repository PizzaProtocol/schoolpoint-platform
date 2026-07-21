# SchoolPoint

> Modern educational platform for school management, academic performance tracking, gamification, and digital learning.

> **Status:** 🚧 Active Development

---

## Overview

SchoolPoint is a modern educational platform designed to simplify school management and improve the educational experience for students, teachers, parents, and administrators.

The platform combines traditional school management with modern digital tools, including academic performance tracking, role-based access control, audit logging, and gamification.

---

## Key Features

- 📚 Academic performance tracking
- 📝 Electronic journals and gradebooks
- 🏆 Gamification and achievements
- 👨‍🏫 Teacher workspace
- 👨‍🎓 Student portal
- 👨‍👩‍👧 Parent portal
- 🔐 Authentication & Authorization
- 🛡 Role-Based Access Control (RBAC)
- 📋 Audit logging
- ⚙️ Administration dashboard
- 🌐 REST API

---

# Technology Stack

## Backend

- Java 21
- Spring Boot 3
- Spring Security
- Spring Data JPA
- PostgreSQL
- Flyway
- MapStruct
- Maven

## Frontend

- React
- TypeScript
- Material UI

## Infrastructure

- Docker
- Docker Compose
- GitHub

---

# Project Structure

```text
SchoolPoint-Monorepo
│
├── backend/              # Spring Boot backend
├── frontend/             # React application
├── README.md
└── .gitignore
```

---

# Architecture

SchoolPoint follows a modular architecture.

Current modules include:

- Authentication
- User Management
- RBAC / Permissions
- Academic Performance
- Subjects
- Grade Scales
- Audit System
- Administration
- Navigation
- Workspace Management

---

# Getting Started

## Requirements

- Java 21
- Node.js 22+
- PostgreSQL
- Docker (optional)

---

## Backend

```bash
cd backend
./mvnw spring-boot:run
```

---

## Frontend

```bash
cd frontend
npm install
npm run dev
```

---

# Roadmap

## Core Platform

- [x] Authentication
- [x] Authorization (RBAC)
- [x] User Management
- [x] Audit System
- [x] Grade Management
- [x] Subject Management
- [x] Administration Panel

## In Progress

- [ ] Learning Content
- [ ] Curriculum Management
- [ ] Notifications
- [ ] Achievement System improvements

## Planned

- [ ] Parent Portal
- [ ] Teacher Workspace
- [ ] Student Dashboard
- [ ] Mobile Application
- [ ] Analytics & Reports

---

# Documentation

Project documentation will be available in the `docs/` directory.

---

# Development Status

SchoolPoint is currently under active development.

The architecture, APIs, and user experience continue to evolve as new functionality is implemented.

---

# License

Private repository.
