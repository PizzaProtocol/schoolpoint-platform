<p align="center">
  <img src="docs/images/Logo.png" alt="SchoolPoint Logo" width="180">
</p>

<h1 align="center">SchoolPoint</h1>

<p align="center">
A modern educational platform for school management, academic performance tracking,
gamification, and digital learning.
</p>

<p align="center">

![Java](https://img.shields.io/badge/Java-21-orange)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-3.4-6DB33F)
![React](https://img.shields.io/badge/React-19-61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1)
![Docker](https://img.shields.io/badge/Docker-Ready-2496ED)
![License](https://img.shields.io/badge/License-Private-red)

</p>

<p align="center">
🚧 <strong>Project Status:</strong> Active Development
</p>

---

# Overview

SchoolPoint is a modular educational platform designed to support the digital transformation of schools.

The platform provides a unified ecosystem for administrators, teachers, students, and parents by combining academic management, secure authentication, role-based access control, audit logging, and gamification.

Its architecture is built with scalability, maintainability, and long-term extensibility in mind.

---

# Goals

- Modern school management
- Secure role-based architecture
- High-performance REST API
- Modular and scalable design
- Gamified educational experience
- Clean and maintainable codebase

---

# Key Features

- 📚 Academic performance tracking
- 📝 Electronic journals and gradebooks
- 🏆 Gamification and achievement system
- 👨‍🏫 Teacher workspace
- 👨‍🎓 Student portal
- 👨‍👩‍👧 Parent portal
- 🔐 Authentication & Authorization
- 🛡 Role-Based Access Control (RBAC)
- 📋 Audit logging
- ⚙️ Administration dashboard
- 🌐 REST API
- 📊 Grade scales and subject management

---

# Technology Stack

| Layer | Technologies |
|--------|--------------|
| **Backend** | Java 21, Spring Boot 3, Spring Security, Spring Data JPA, MapStruct |
| **Frontend** | React, TypeScript, Material UI |
| **Database** | PostgreSQL, Flyway |
| **Build Tools** | Maven, npm |
| **Infrastructure** | Docker, Docker Compose |
| **Version Control** | Git, GitHub |

---

# Project Structure

```text
SchoolPoint-Monorepo/
│
├── backend/                 # Spring Boot backend
├── frontend/                # React frontend
├── docs/
│   └── images/
│       └── logo.svg
│
├── README.md
└── .gitignore
```

---

# Architecture

SchoolPoint follows a modular and domain-driven architecture.

Current modules include:

- Authentication
- User Management
- Role & Permission Management (RBAC)
- Workspace Management
- Administration
- Navigation
- Academic Performance
- Subjects
- Grade Scales
- Audit System

The architecture is designed to allow independent growth of business domains while maintaining clear boundaries between modules.

---

# Getting Started

## Requirements

- Java 21
- Node.js 22+
- PostgreSQL 17+
- Maven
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

## Docker

```bash
docker compose up -d
```

---

# Roadmap

## ✅ Completed

- Authentication
- Authorization (RBAC)
- User Management
- Audit System
- Grade Management
- Subject Management
- Administration Panel
- Navigation System

---

## 🚧 In Progress

- Learning Content
- Curriculum Management
- Achievement System Improvements
- Notification System

---

## 📅 Planned Features

- Parent Portal
- Teacher Workspace
- Student Dashboard
- Mobile Application
- Reports & Analytics
- AI-powered Educational Assistant

---

# Documentation

Project documentation is located inside the **docs/** directory.

Documentation includes:

- Architecture
- API Specifications
- Database Design
- Development Guides
- Product Documentation

---

# Development Principles

SchoolPoint follows several engineering principles:

- Clean Architecture
- SOLID Principles
- RESTful API Design
- Secure-by-Default
- Domain-Oriented Design
- Testability
- Scalability
- Maintainability

---

# Development Status

SchoolPoint is under active development.

The project continues to evolve with new modules, architectural improvements, and enhanced user experience.

---

# License

This repository is currently private.

All rights reserved.

---

<p align="center">
Built with ❤️ using Java, Spring Boot and React.
</p>

