# CloudPulse – API Uptime Monitoring & Incident Management

CloudPulse is a full-stack web application designed to monitor API availability, track response times, detect service failures, and manage incidents through a centralized dashboard.

It provides real-time service health information, monitoring history, analytics, and configurable monitoring settings.

## Features

### 1. Dashboard
- Centralized overview of monitored APIs.
- Total services and operational service statistics.
- Average response time.
- System health status.
- Recent incidents and service activity.

### 2. Service Management
- Add, edit, and delete monitored services.
- Support for Production, Staging, and Development environments.
- View individual service details.
- Manually trigger API health checks.
- Track service response times and status codes.

### 3. Automated API Monitoring
- Background API health checks.
- Configurable monitoring intervals.
- Request timeout configuration.
- Automatic service status updates.
- Failure detection and recovery tracking.

### 4. Incident Management
- Automatic incident creation when a monitored service fails.
- Incident severity classification.
- Resolve and reopen incidents.
- Add incident notes.
- View incident history.

### 5. Analytics
- Response-time trends.
- Uptime history.
- Incident frequency analysis.
- Service performance comparison.
- Daily, weekly, and monthly reporting.
- CSV export.

### 6. System Settings
- Configure background monitoring intervals.
- Configure HTTP request timeouts.
- Configure dashboard refresh intervals.
- Enable or disable automatic incident creation and resolution.
- View database and system diagnostics.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite 8, CSS |
| Backend | Node.js, Express.js 5 |
| Database | MongoDB Atlas |
| ODM | Mongoose |
| HTTP Requests | Axios, Fetch API |
| Testing | Node.js Test Runner, MongoDB Memory Server |
| Version Control | Git |

## Project Structure

```text
CloudPulse/
│
├── client/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── AnalyticsView.jsx
│   │   │   ├── Charts.jsx
│   │   │   ├── ConfirmModal.jsx
│   │   │   ├── Icons.jsx
│   │   │   ├── IncidentModal.jsx
│   │   │   ├── ServiceDetailView.jsx
│   │   │   ├── ServiceModal.jsx
│   │   │   └── SettingsView.jsx
│   │   ├── utils/
│   │   ├── api.js
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── index.css
│   │   └── main.jsx
│   └── package.json
│
├── server/
│   ├── models/
│   │   ├── CheckLog.js
│   │   ├── Incident.js
│   │   ├── Service.js
│   │   └── Settings.js
│   ├── routes/
│   │   ├── analyticsRoutes.js
│   │   ├── incidentRoutes.js
│   │   ├── serviceRoutes.js
│   │   └── settingsRoutes.js
│   ├── tests/
│   │   └── integration.test.js
│   ├── utils/
│   │   └── monitor.js
│   ├── server.js
│   └── package.json
│
├── .gitignore
└── README.md
```

## Installation and Setup

### Prerequisites

- Node.js (22.12 or later recommended)
- npm
- MongoDB Atlas account or a MongoDB instance
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/Vanthanaa/CloudPulse
cd CloudPulse
```

Replace the repository URL with your actual GitHub repository URL.

### 2. Install Backend Dependencies

```bash
cd server
npm install
```

### 3. Configure Backend Environment Variables

Create a `.env` file inside the `server` folder.

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
CORS_ORIGIN=http://localhost:5173
```

Replace the MongoDB connection string with your own MongoDB URI.

### 4. Start the Backend

From the `server` directory:

```bash
npm run dev
```

Backend URL:

`http://localhost:5000`

Health check:

`http://localhost:5000/api/health`

### 5. Install Frontend Dependencies

Open another terminal:

```bash
cd CloudPulse/client
npm install
```

### 6. Configure Frontend Environment

Optionally create a `.env` file inside the `client` folder:

```env
VITE_API_URL=http://localhost:5000
```

### 7. Start the Frontend

```bash
npm run dev
```

Open:

`http://localhost:5173`

## API Endpoints

All application endpoints are prefixed with `/api`.

### Health

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Check API and database health |

### Services

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/services` | Retrieve all services |
| GET | `/api/services/:id` | Retrieve service details |
| GET | `/api/services/:id/history` | Retrieve service monitoring history |
| POST | `/api/services` | Add a monitored service |
| PATCH | `/api/services/:id` | Update a service |
| POST | `/api/services/:id/check` | Trigger a manual health check |
| DELETE | `/api/services/:id` | Delete a service |

### Incidents

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/incidents` | Retrieve incidents |
| GET | `/api/incidents/:id` | Retrieve incident details |
| PATCH | `/api/incidents/:id/resolve` | Resolve an incident |
| PATCH | `/api/incidents/:id/reopen` | Reopen an incident |
| POST | `/api/incidents/:id/notes` | Add an incident note |

### Analytics

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/analytics` | Retrieve monitoring analytics |

Supported ranges include daily, weekly, and monthly.

### Settings

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/settings` | Retrieve monitoring settings |
| PATCH | `/api/settings` | Update monitoring settings |

## Testing

### Backend Tests

```bash
cd server
npm test
```

### Frontend Lint

```bash
cd client
npm run lint
```

### Production Build

```bash
cd client
npm run build
```

## Security Notes

- Keep MongoDB credentials inside environment variables.
- Never commit `.env` files to GitHub.
- Configure CORS appropriately for deployment.
- Use your own database connection string when running the project.

## Screenshots

Add screenshots of the following application pages here:

- Dashboard
- Services
- Service Details
- Incident Management
- Analytics
- Monitoring Settings

## Future Enhancements

- User authentication and role-based access control.
- Email and notification alerts.
- Advanced monitoring reports.
- Historical performance comparisons.
- Deployment with production monitoring infrastructure.

## Project Information

**Project Name:** CloudPulse  
**Project Type:** Full-Stack Web Application  
**Domain:** API Monitoring and Incident Management  
**Architecture:** MERN Stack

---

CloudPulse – Monitor APIs. Detect failures. Manage incidents.

### Activity 1 – Project Architecture Analysis

- **Task:** Used Code0 to analyse the existing CloudPulse MERN application architecture.
- **How Code0 helped:** Reviewed the React frontend, Express backend, MongoDB models, API communication, monitoring workflow, and incident management structure.
- **Independent verification:** Cross-checked the architecture findings against the actual source files, API routes, Mongoose models, and integration tests.
- **Outcome:** Improved understanding of full-stack application architecture, component responsibilities, backend organisation, and potential areas for improvement.

**Activity 2 – MongoDB Schema and Data Validation Review**

- **Task:** Used Code0 to review the four Mongoose models: Service, CheckLog, Incident, and Settings.
- **How Code0 helped:** Explained schema fields, validation rules, defaults, indexes, relationships, and data-retention policies. It also identified potential data-integrity and concurrency issues.
- **Independent verification:** Compared the findings with the actual Mongoose model definitions and their usage in backend routes and monitoring logic.
- **Outcome:** Improved understanding of MongoDB schema design and identified possible enhancements, including stronger field validation, incident uniqueness constraints, and improved database indexing.

**Activity 3 – API Validation, Error Handling and Security Review**

- **Task:** Used Code0 to inspect Express API routes, request validation, HTTP responses, database middleware, and security practices.
- **How Code0 helped:** Identified potential weaknesses involving inconsistent error responses, raw database error exposure, missing authentication, permissive CORS configuration, and server-side request forgery risks.
- **Independent verification:** Examined the corresponding Express route handlers, server middleware, and configuration to distinguish implemented protections from recommended improvements.
- **Outcome:** Improved understanding of REST API validation, HTTP status codes, database failure handling, and backend security considerations.

### Activity 4 – Monitoring and Incident Lifecycle Review

- **Task:** Used Code0 to analyse scheduled and manual API health checks, service status updates, check logs, incident creation, and recovery handling.
- **How Code0 helped:** Explained monitoring intervals, request timeouts, failure handling, concurrent checks, automatic incident management, and potential reliability weaknesses.
- **Independent verification:** Inspected `server/utils/monitor.js`, including the monitoring-cycle guard, Axios request handling, MongoDB updates, CheckLog creation, and incident operations.
- **Outcome:** Identified improvement areas involving overlapping manual checks, concurrent incident creation, database-write failures being treated as API failures, and missing reliability tests.

**Activity 5 – Integration Test Coverage and Resource Cleanup Review**

- **Task:** Used Code0 to review backend integration tests, package scripts, feature coverage, missing test cases, and test resource cleanup.
- **How Code0 helped:** Mapped existing tests to service management, monitoring, incident workflows, analytics, settings, and database health. Identified missing edge cases and potential test-isolation issues.
- **Independent verification:** Examined `server/tests/integration.test.js`, checked the test setup and cleanup hooks, and verified the existing test results.
- **Outcome:** Improved understanding of integration testing, test isolation, MongoDB Memory Server, error-case coverage, and the importance of reliable automated testing.

## Screenshots

### 1. Dashboard
![CloudPulse Dashboard](screenshots/dashboard.png)

### 2. Service Management
![Service Management](screenshots/services.png)

### 3. Add Service
![Add Service](screenshots/add-service.png)

### 4. Service Details
![Service Details](screenshots/service-detail.png)

### 5. Service Monitoring History
![Service History](screenshots/service-history.png)

### 6. Incident Management
![Incident Management](screenshots/incidents.png)

### 7. Analytics
![Analytics Dashboard](screenshots/analytics.png)

### 8. Monitoring Settings
![Monitoring Settings](screenshots/settings.png)
