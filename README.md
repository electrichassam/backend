# Hassam Electric Store – Backend API Server

Standalone Node.js / Express.js REST API server connected to MongoDB Atlas.

## Features
- Full REST API with Express.js
- MongoDB Atlas integration with Mongoose ODM
- JWT Token authentication & bcrypt password hashing
- Comprehensive business logic for POS sales, purchases, inventory stock deduction, and double-entry ledgers
- Seed endpoint for rapid initialization

## Setup & Run

1. Install dependencies:
```bash
npm install
```

2. Configure environment:
Verify `.env`:
```env
PORT=5000
MONGODB_URI=your_mongodb_atlas_connection_string
JWT_SECRET=hassam_electric_store_secure_jwt_secret_key_2026_9876543210
FRONTEND_URL=http://localhost:3000
```

3. Run the server:
```bash
npm run dev
```
The backend API server will run at: `http://localhost:5000`

