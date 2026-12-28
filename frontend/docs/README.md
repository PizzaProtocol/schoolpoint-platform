# SchoolPoint Frontend

A production-ready React frontend for the SchoolPoint management system built with modern technologies and best practices.

## Tech Stack

- **React 19+** - UI library
- **TypeScript** - Type safety
- **Vite** - Build tool and dev server
- **React Router** - Client-side routing
- **TanStack Query** - Data fetching and caching
- **Axios** - HTTP client
- **Material UI (MUI)** - UI component library
- **React Hook Form** - Form management
- **Zod** - Schema validation

## Project Structure

```
src/
├── app/
│   ├── layouts/          # Layout components (AuthLayout, MainLayout)
│   ├── providers/        # Context providers (AuthProvider, ThemeProvider)
│   └── router/           # Router configuration
├── features/            # Feature-based modules
│   ├── auth/            # Authentication feature
│   ├── dashboard/       # Dashboard feature
│   ├── users/           # Users management feature
│   └── settings/        # Settings feature
├── shared/              # Shared utilities and components
│   ├── api/             # API client and endpoints
│   ├── hooks/           # Custom React hooks
│   ├── types/           # TypeScript type definitions
│   └── ui/              # Shared UI components
└── main.tsx             # Application entry point
```

## Getting Started

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Installation

1. Install dependencies:
```bash
npm install
```

2. Create environment file:
```bash
cp .env.example .env
```

3. Configure API base URL in `.env`:
```
VITE_API_BASE_URL=http://localhost:8080
```

### Development

Start the development server:
```bash
npm run dev
```

The application will be available at `http://localhost:3000`

### Build

Build for production:
```bash
npm run build
```

### Preview

Preview production build:
```bash
npm run preview
```

## Features

### Authentication Flow

- Login with username and password
- JWT token storage and management
- Automatic token injection in API requests
- 401 error handling with automatic logout
- Required password change flow

### Protected Routes

- Route protection based on authentication status
- Password change requirement enforcement
- Automatic redirects for unauthorized access

### Pages

- **Login** (`/login`) - User authentication
- **Change Password** (`/change-password-required`) - Mandatory password change
- **Dashboard** (`/dashboard`) - Main dashboard with statistics
- **Users** (`/users`) - User management
- **Settings** (`/settings`) - Application settings

### Password Validation

- Minimum 8 characters
- At least 1 digit
- At least 1 uppercase letter
- At least 1 special character
- Password confirmation matching

## API Integration

The application uses a centralized Axios client with:

- Automatic JWT token injection
- Request/response interceptors
- 401 error handling
- TanStack Query integration for data fetching

## Architecture Principles

- **Feature-Based Architecture** - Code organized by features
- **SOLID Principles** - Single responsibility, dependency inversion
- **DRY** - Don't repeat yourself
- **Clean Architecture** - Separation of concerns
- **Type Safety** - Strict TypeScript configuration
- **Production Ready** - Error handling, validation, loading states

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `VITE_API_BASE_URL` | Backend API base URL | `http://localhost:8080` |
| `VITE_PDF_DETECTOR_URL` | Optional explicit detector endpoint override. Empty = same-origin backend proxy paths `/api/detect-fields` / `/api/detect-text` in all modes (browser never calls detector directly) | empty |

## Browser Support

- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)
