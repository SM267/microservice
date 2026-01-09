import express from "express";

import promClient from 'prom-client';
import promBundle from 'express-prom-bundle';



import mongoose from "mongoose";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import dotenv from "dotenv";

dotenv.config();

const app = express();


// Prometheus metrics setup
const register = new promClient.Registry();
promClient.collectDefaultMetrics({ register });

const metricsMiddleware = promBundle({
  includeMethod: true,
  includePath: true,
  includeStatusCode: true,
  includeUp: true,
  promClient: { collectDefaultMetrics: {} }
});

app.use(metricsMiddleware);




const PORT = process.env.PORT || 5004;
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/eventify-users";

app.set("trust proxy", 1);
app.use(helmet());
app.use(express.json({ limit: "10kb" }));
app.use(cors({ origin: "*", methods: ["GET", "POST", "DELETE", "PUT", "OPTIONS"] }));

const limiter = rateLimit({ windowMs: 60 * 1000, max: 100 });
app.use("/", limiter);

mongoose.set("strictQuery", true);
mongoose.connect(MONGO_URI)
  .then(() => console.log("✅ User Service: MongoDB connected"))
  .catch(err => {
    console.error("❌ User Service: MongoDB error:", err.message);
    process.exit(1);
  });

// User Profile Schema
const userProfileSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  name: { type: String, trim: true },
  phone: { type: String, trim: true },
  preferences: { type: Object, default: {} },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

const UserProfile = mongoose.model("UserProfile", userProfileSchema);
// Metrics endpoint for Prometheus
app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// Routes
app.get("/", (_req, res) => {
  res.json({ 
    ok: true, 
    service: "user-service",
    status: "running",
    port: PORT,
    endpoints: ["/health", "/profile", "/users"],
    time: new Date().toISOString() 
  });
});

app.get("/health", (_req, res) => {
  res.json({ 
    ok: true, 
    service: "user-service", 
    status: "running",
    port: PORT,
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    time: new Date().toISOString() 
  });
});

// Get user profile
app.get("/profile", async (req, res) => {
  try {
    const { email } = req.query;
    
    if (!email) {
      return res.status(400).json({ ok: false, error: "Email query param required" });
    }

    const profile = await UserProfile.findOne({ email: email.toLowerCase() }).lean();
    
    if (!profile) {
      return res.status(404).json({ ok: false, error: "Profile not found" });
    }

    res.json(profile);
  } catch (err) {
    console.error("GET /profile error:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// Create or update user profile
app.post("/profile", async (req, res) => {
  try {
    const { email, name, phone, preferences } = req.body;
    
    if (!email) {
      return res.status(400).json({ ok: false, error: "Email is required" });
    }

    const profile = await UserProfile.findOneAndUpdate(
      { email: email.toLowerCase() },
      {
        $set: {
          name,
          phone,
          preferences,
          updatedAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );

    res.json({ ok: true, profile });
  } catch (err) {
    console.error("POST /profile error:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// Get all users (admin)
app.get("/users", async (req, res) => {
  try {
    const users = await UserProfile.find().lean();
    res.json(users);
  } catch (err) {
    console.error("GET /users error:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// 404 handler - MUST BE LAST
app.use((_req, res) => res.status(404).json({ ok: false, error: "Not found" }));

app.listen(PORT, () => {
  console.log(`🚀 User Service listening on 0.0.0.0:${PORT}`);
});
