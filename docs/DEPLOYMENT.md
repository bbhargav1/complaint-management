# Reproducible Deployment Guide

## 1. Database (MongoDB Atlas)
1. Create a free MongoDB Atlas M0 cluster at <https://www.mongodb.com/atlas>.
2. Create a database user and add your backend host IP (or `0.0.0.0/0` if using dynamic PaaS IPs) to Network Access.
3. Copy the connection URI (`mongodb+srv://<user>:<password>@<cluster>/complaint_management?retryWrites=true&w=majority`).

## 2. Backend Deployment (Render / Railway / Fly.io)
1. Point the service root directory to `backend`.
2. Build command: `npm install`
3. Start command: `npm start`
4. Set environment variables (see `backend/.env.example`):
   - `NODE_ENV=production`
   - `PORT=5000`
   - `MONGODB_URI=<your-mongodb-atlas-uri>`
   - `USE_IN_MEMORY_DB=false`
   - `JWT_SECRET=<random-64-char-hex-secret>`
   - `CORS_ORIGIN=https://<your-frontend-domain>`
   - `MAX_FILE_SIZE_BYTES=5242880`
   - `UPLOAD_DIR=./uploads`
5. Seed fictional demo data once (optional):
   ```bash
   npm run seed
   ```
6. Verify health endpoint: `GET https://<your-backend-domain>/api/health`

## 3. Frontend Deployment (Vercel)
1. Import the repository in Vercel and set the Root Directory to `frontend`.
2. Framework Preset: **Next.js**.
3. Set environment variable (see `frontend/.env.example`):
   - `NEXT_PUBLIC_API_URL=https://<your-backend-domain>/api`
4. Deploy. Vercel runs `npm run build` automatically.
5. Update `CORS_ORIGIN` on the backend to match the deployed Vercel URL.
