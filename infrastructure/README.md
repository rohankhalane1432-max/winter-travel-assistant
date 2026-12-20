# AWS Infrastructure & Deployment Guide

This folder contains the AWS SAM (Serverless Application Model) template that provisions the full serverless architecture for **AI-Powered Winter Travel Connection Risk Assistant**.

## Resources Provisioned
- **Amazon Cognito User Pool & SPA Client** (`WinterTravelUserPool`, `WinterTravelUserPoolClient`) with email OTP verification and strong password policy.
- **Amazon API Gateway (HTTP API v2)** with **Cognito JWT Authorizer** protecting all private endpoints (only `/health` and `/system/status` are public).
- **AWS Lambda (Node.js 20, ARM64)** for all journey, risk, alternative, notification, profile, system status, and monitoring handlers.
- **Amazon DynamoDB** tables (user-isolated via `userId` = Cognito `sub`):
  - `WinterTravelJourneys-{stage}` (PK: `userId`, SK: `journeyId`, GSI: `StatusIndex` for cross-user EventBridge monitoring)
  - `WinterTravelNotifications-{stage}` (PK: `userId`, SK: `notificationId`, GSI: `DedupeIndex`)
  - `WinterTravelRiskHistory-{stage}` (PK: `journeyId`, SK: `recordedAt`)
- **Amazon EventBridge** scheduled rule running every `MonitorIntervalMinutes` minutes (default `10`).
- **Amazon SNS Topic** for connection risk alerts and SMS publishing.
- **IAM Roles** scoped per function with least-privilege DynamoDB, SNS, and Amazon Bedrock `bedrock:InvokeModel` permissions.

## Deploy Commands
```bash
cd infrastructure
sam validate --lint
sam build
sam deploy --guided
```

Save the outputs into **AWS Amplify Hosting** environment variables:
- `VITE_API_BASE_URL` ← `ApiBaseUrl`
- `VITE_COGNITO_USER_POOL_ID` ← `CognitoUserPoolId`
- `VITE_COGNITO_CLIENT_ID` ← `CognitoClientId`
- `VITE_AWS_REGION` ← your deployment region (e.g., `ap-south-1`)

## Switching to Live Railway Data
1. Obtain a documented Indian Railway API key (e.g., RapidAPI IRCTC / licensed railway API provider).
2. Deploy with:
   - `TrainDataProvider=railway_api`
   - `RailwayApiProviderType=generic` or `rapidapi_irctc`
   - `RailwayApiUrl=https://...`
   - `RailwayApiKey=<secret>`
   - `RailwayApiHost=<optional-rapidapi-host>`
   - `AllowMockFallback=false` (recommended in production so failures show `UNAVAILABLE` honestly)
3. Tune `MonitorIntervalMinutes`, `RailwayApiMaxRequestsPerRun`, and `RailwayApiDailyLimit` to stay within your provider quota.

## Cleanup
```bash
sam delete --stack-name winter-travel-assistant
```
