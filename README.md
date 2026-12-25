# FOODLOOP — Turning Surplus Food Into Smiles

FoodLoop is a full-stack Indian food donation and rescue platform built with **React, TypeScript, Vite, Tailwind CSS**, and **Supabase** (PostgreSQL, Auth, Storage, Realtime, Row Level Security).

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env` and add your Supabase project details:
   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```
   > **Note:** Without Supabase keys, FoodLoop launches in **Demo Preview Mode** using clearly labeled sample Indian demonstration data. Maps are powered by free **OpenStreetMap + Leaflet** and require no API key or billing.
3. **Apply the Supabase SQL Schema:**
   Run `supabase/migrations/001_initial_schema.sql` in your Supabase SQL Editor. This creates all 15 tables, RBAC & RLS policies, status transition triggers, duplicate-request constraints, tamper-proof reward triggers, and storage buckets.
4. **Run the development server:**
   ```bash
   npm run dev
   ```
5. **Production build check:**
   ```bash
   npm run build
   ```
