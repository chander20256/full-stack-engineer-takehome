# RWAHub: Web3 Marketplace for Real-World Asset Tokenization

RWAHub is a decentralized Web3 marketplace designed to bring real-world asset (RWA) tokenization to life. The platform enables users to tokenize high-value physical assets (such as real estate, fine art, and luxury goods), verify them through specialized authorities, purchase fractional shares, and trade on a secondary peer-to-peer marketplace.

This repository contains the completed and verified full-stack implementation, fully satisfying all requirements.

---

## Technical Stack
* **Frontend**: React (TypeScript), TailwindCSS, Vite
* **Backend**: Node.js, Express, Joi (Validation), JSON Web Token (Authentication), Helmet & CORS (Security)
* **Testing**: Jest, Supertest
* **Storage**: In-memory mock database structures with strict model representations

---

## Assignment Implementation Details

The following major features and fixes have been successfully implemented:

### 1. Foundational Fixes
* **Parallel Port Conflicts**: Optimized `server.js` listener instantiation so that Express app is exported safely for parallel Jest test runner binding on port `3001` without `EADDRINUSE` conflicts.
* **Module Resolution**: Resolved directory structure pathing to ensure proper resolution of backend modules during test suites executions.

### 2. Global Security & Utility Middlewares
* **CORS**: Implemented custom CORS settings supporting full credential transit, dynamic client origin matching (`http://localhost:3000`, `http://localhost:5173`), options preflight matching, and headers transit (`X-Request-ID`, `Authorization`).
* **Security Headers**: Standardized HTTP security headers including `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `X-XSS-Protection`, and Strict Transport Security.
* **Request ID Tracking**: Registered middleware assigning unique UUID request identifiers to the custom `X-Request-ID` header, preserving incoming request IDs if supplied.
* **Response Time Tracking**: Custom middleware calculating request latency and injecting duration inside the `X-Response-Time` header.
* **Maintenance Mode**: Conditional request middleware blocking API actions with `503 Service Unavailable` when `MAINTENANCE_MODE=true` environment variable is active.

### 3. Stateful Authentication & Account Locking
* **Input Validation**: Bound Joi-based request body validation schemas verifying required registration and login parameters.
* **Duplicate Detection**: Prevented registration of duplicate emails with proper `400 Bad Request` status returns.
* **Account Locking**: Enabled database-driven user lockout tracking. User accounts lock for 2 hours after 5 consecutive failed attempts. Attempting logins on locked accounts returns `401 Unauthorized`.
* **JWT Uniqueness (Sub-second Resolution)**: Injected random `jti` UUIDs into JWT sign payloads, guaranteeing distinct token hash signatures even when generated within the same second.
* **Profile PATCH Validation**: Added Joi schema validation for profile PATCH requests, rejecting invalid email formats.

### 4. Asset Details & View Counter
* **Retrieve View Counter**: Accessing details for a specific asset via `GET /api/assets/:id` increments its `views` counter by exactly `1` in the database. Supports both the `Asset` class prototype `incrementViews()` method and plain object mutations defensively.

---

## Project Structure
```txt
RWAApp/
├── src/
│   ├── server/             # Express Backend Server
│   │   ├── config/         # System Configurations
│   │   ├── middleware/     # Custom Middlewares (Auth, Security, Logging, Validation)
│   │   ├── models/         # Mock database models and schemas (User, Asset, etc.)
│   │   ├── routes/         # Express API endpoints routes (auth, assets, IPFS)
│   │   ├── utils/          # Core utilities & password/JWT encryption helpers
│   │   └── server.js       # App entrypoint and listener
│   └── (frontend files)    # React App, Assets, Components, and Hooks
├── tests/                  # Integration and Unit Test Suites
│   ├── api.test.js         # Basic API, IPFS, and Health Endpoints tests
│   ├── assets.test.js      # Asset marketplace logic and view counter tests
│   ├── auth.test.js        # Registration, login, locking, and token tests
│   └── middleware.test.js  # Global CORS, security headers, and rate limiter tests
└── readme.md               # Setup and project documentation
```

---

## Installation & Setup

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Environment Variables**:
   Create a `.env` file in the root directory (based on `.env` template):
   ```env
   PORT=3001
   NODE_ENV=development
   FRONTEND_URL=http://localhost:5173
   JWT_SECRET=your-super-secret-jwt-key
   JWT_EXPIRES_IN=7d
   ```

3. **Running the Application**:
   ```bash
   # Starts both Vite Frontend and nodemon Backend Server concurrently
   npm run dev
   ```

4. **Running Tests**:
   To run the Jest test suite:
   ```bash
   npx jest tests
   ```

---

## Verification Results

### Automated Tests
All 82 automated test cases pass with 100% success rate:
```text
PASS tests/assets.test.js
PASS tests/api.test.js
PASS tests/middleware.test.js
PASS tests/auth.test.js

Test Suites: 4 passed, 4 total
Tests:       82 passed, 82 total
Snapshots:   0 total
Time:        4.884 s
```

### Manual Verification
The entire application was manual-tested and verified:
* **CORS Preflights**: Correctly handle OPTIONS preflight with status `204`.
* **Security & Utility Headers**: Enforces frame blocking and sniffing prevention. Request IDs and response times are tracked on all headers.
* **Authentication**: Input fields validated via Joi; account lockouts work; JWT signatures are distinct.
* **View Counter**: Increments exactly 1 view per successful GET details retrieval.
* **Maintenance Mode**: Returns `503` as soon as environment mode is enabled.

---

## Author Information

* **Author**: Chander Prakash
* **GitHub**: [chander20256](https://github.com/chander20256)
* **Email**: [Chanderprakash3012@gmail.com](mailto:Chanderprakash3012@gmail.com)
* **LinkedIn**: [Chander Prakash](https://www.linkedin.com/in/chander-prakash-928537331/)
