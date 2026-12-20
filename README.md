# AI-Powered Winter Travel Connection Risk Assistant (RailGuard Winter)

A complete, full-stack, deployment-ready AWS serverless application that helps railway passengers avoid missing connecting trains during winter fog and unexpected delays.

It includes **Amazon Cognito authentication**, **strict multi-user journey isolation**, a **modular Railway API provider with caching, retries, stale-data detection & rate-limit budgets**, a **deterministic connection risk calculation engine**, **Amazon Bedrock AI explanations** (with rule-based fallback), **alternative connection recommendations**, **Amazon EventBridge automated monitoring**, and **deduplicated Amazon SNS + in-app alerts**.

> **Data Honesty Guarantee:** Every status record, recommendation, and alert visibly distinguishes **`LIVE`**, **`SAMPLE DATA`**, **`STALE`**, and **`UNAVAILABLE`**. Sample data is never presented as live railway information.

---

## Architecture Overview

```text
Passenger Browser (React 18 + Vite + Tailwind CSS + AWS Amplify Auth)
   │  1. Sign Up / OTP Verify / Login / Reset Password
   ▼
Amazon Cognito User Pool (issues JWT with `sub` claim)
   │  2. Authorization: Bearer <JWT>
   ▼
Amazon API Gateway (HTTP API v2 + Cognito JWT Authorizer)
   ▼
AWS Lambda (Node.js 20, ARM64)
   ├── Extracts verified Cognito `sub` claim (never trusts frontend userId!)
   ├── Train Data Service (TRAIN_DATA_PROVIDER=mock | railway_api)
   │     ├── MockTrainProvider (SAMPLE DATA)
   │     ├── RailwayApiProvider (generic | rapidapi_irctc, retries + backoff)
   │     └── Cache & Rate-Limit Budget (TTL, stale detection, daily limit)
   ├── Deterministic Risk Engine (src/riskEngine/riskCalculator.js)
   ├── Amazon DynamoDB (PK: userId = Cognito sub, SK: journeyId, GSI: StatusIndex)
   └── Amazon Bedrock Converse API (with Rule-Based Fallback)

Automated Monitoring Flow:
Amazon EventBridge (default: every 10 min, configurable)
   ▼
monitorConnections Lambda
   ├── Queries active journeys across all users via StatusIndex GSI
   ├── Deduplicates train+date API lookups & enforces maxRequestsPerRun
   ├── Updates DynamoDB + RiskHistory + lastSuccessfulUpdateAt
   └── Dispatches deduplicated Amazon SNS SMS / Topic + In-App Alerts
```

---

## Authentication & Authorization Flow (Section 12)

### On AWS (`AUTH_MODE=cognito`)
1. Deployed via [template.yaml](file:///d:/AWS_project/winter-travel-assistant/infrastructure/template.yaml): creates `WinterTravelUserPool` and `WinterTravelUserPoolClient` with email OTP verification and strong password policy (min 8 chars, upper, lower, number).
2. React frontend uses **AWS Amplify Auth** (`aws-amplify/auth`) when `VITE_COGNITO_USER_POOL_ID` and `VITE_COGNITO_CLIENT_ID` are set.
3. API Gateway HTTP API enforces `CognitoJwtAuthorizer` on all private routes (`/journeys`, `/risk`, `/notifications`, `/monitor/run`, `/auth/profile`). Only `/health` and `/system/status` are public.
4. Lambda handlers strictly extract `event.requestContext.authorizer.jwt.claims.sub` as `userId`. Client-supplied `userId` / `passengerId` fields are ignored for ownership.
5. Passwords are **never** stored in DynamoDB.

### Local Mock Mode (`AUTH_MODE=mock`, zero AWS credentials)
- Uses local `/auth/register`, `/auth/verify-email`, `/auth/resend-otp`, `/auth/login`, `/auth/forgot-password`, `/auth/reset-password`, and `/auth/profile` endpoints.
- Issues HMAC-SHA256 signed JWTs verified on every protected endpoint.
- Stores salted `crypto.scryptSync` password hashes in memory only (never plaintext).
- Displays a clearly labeled **Local Dev Mode OTP** during sign-up and password reset.
- Pre-seeded demo account: **`demo@railguard.dev`** / **`Winter@2026`** (owns 5 seeded sample journeys demonstrating LOW, MEDIUM, HIGH, overnight, and completed history records).

---

## Real-Time Railway Data Integration (Section 13)

Configure via backend environment variables:

```env
TRAIN_DATA_PROVIDER=mock          # 'mock' (default) or 'railway_api'
ALLOW_MOCK_FALLBACK=false         # explicit opt-in only; keeps failures honest as UNAVAILABLE

RAILWAY_API_PROVIDER_TYPE=generic # 'generic' or 'rapidapi_irctc'
RAILWAY_API_URL=https://...       # documented third-party live running-status endpoint
RAILWAY_API_KEY=...               # NEVER expose in React or VITE_* variables!
RAILWAY_API_HOST=...              # optional X-RapidAPI-Host header
RAILWAY_API_TIMEOUT_MS=8000
RAILWAY_API_MAX_RETRIES=2
RAILWAY_API_MAX_REQUESTS_PER_RUN=25
RAILWAY_API_DAILY_LIMIT=100

TRAIN_CACHE_TTL_SECONDS=300
STALE_THRESHOLD_MINUTES=30
```

- **No NTES scraping or undocumented endpoints.** Only connect documented APIs (e.g., licensed Indian Railway / RapidAPI IRCTC live running-status APIs).
- **Normalized fields returned:** `trainNumber`, `trainName`, `journeyDate`, `currentStation`, `lastReportedStation`, `scheduledArrival`, `expectedArrival`, `scheduledDeparture`, `expectedDeparture`, `delayMinutes`, `runningStatus`, `isCancelled`, `isDiverted`, `disruptionStatus`, `lastUpdated`, `lastSuccessfulUpdateAt`, `dataSource` (`LIVE` | `SAMPLE` | `STALE` | `UNAVAILABLE`).
- Handles HTTP `401`/`403` auth errors (no retry), HTTP `429` rate limits (no retry), HTTP `5xx` (exponential backoff), timeouts, invalid JSON, and schema mismatches.

---

## Running Locally (No AWS or Railway API Credentials Required)

### 1. Install Dependencies
```powershell
cd d:\AWS_project\winter-travel-assistant\backend
npm install

cd ..\frontend
npm install
```

### 2. Start Backend (Local Lambda + API Gateway v2 Emulator)
```powershell
cd d:\AWS_project\winter-travel-assistant\backend
npm start
# http://localhost:3001
```

### 3. Start Frontend
```powershell
cd d:\AWS_project\winter-travel-assistant\frontend
npm run dev
# http://localhost:5173 (proxies /api -> http://localhost:3001)
```

Sign in with **`demo@railguard.dev`** / **`Winter@2026`** (or click **Auto-fill** on the Login page), or click **Create an account** to test full Sign Up → Email OTP → Login → Forgot Password → Isolation!

---

## Running Tests & Build Checks

```powershell
# Run all backend, risk engine, auth, user isolation, and railway API tests
cd d:\AWS_project\winter-travel-assistant\backend
npm test

# Build frontend for production
cd d:\AWS_project\winter-travel-assistant\frontend
npm run build
```

---

## Deploying to AWS (SAM + Cognito + Amplify)

### 1. Deploy Backend + Cognito + DynamoDB + EventBridge + SNS
```bash
cd winter-travel-assistant/infrastructure
sam validate --lint
sam build
sam deploy --guided
```
Copy these SAM stack outputs:
- `ApiBaseUrl`
- `CognitoUserPoolId`
- `CognitoClientId`

### 2. Deploy Frontend with AWS Amplify Hosting
1. Connect the repository to **AWS Amplify Hosting** (`frontend/amplify.yml` is preconfigured).
2. Add environment variables in Amplify:
   - `VITE_API_BASE_URL` = `ApiBaseUrl`
   - `VITE_COGNITO_USER_POOL_ID` = `CognitoUserPoolId`
   - `VITE_COGNITO_CLIENT_ID` = `CognitoClientId`
   - `VITE_AWS_REGION` = your AWS region (e.g., `ap-south-1`)
3. Deploy, then restrict `CorsAllowedOrigin` in SAM to your Amplify domain.
4. For SMS alerts, verify recipient phone numbers in the **Amazon SNS SMS Sandbox** (or request production SMS access).

---

## Kaggle Train Information Dataset (Local Lookup)

The project includes the uploaded `train_info.csv` file at `backend/data/train_info.csv` (11,113 rows; fields: train number, train name, source station, destination station, and operating day).

- `GET /trains/search?q=<number-or-name-or-station>` searches the local dataset.
- `GET /trains/<trainNumber>` returns an exact train record.
- The Add Journey form provides a dataset lookup action that can fill train name and listed origin/destination fields.
- Risk analysis includes a dataset check for train presence, listed origin/destination consistency, and the weekday recorded in the CSV.

**Data limitation:** this CSV is a static train-info reference. It does not contain station-by-station stop times, historical delay labels, or live running status, so it cannot train or provide a delay-prediction model. The existing connection-risk calculation and mock/live railway status provider are unchanged. Verify actual schedules with a current authoritative timetable before travel.
