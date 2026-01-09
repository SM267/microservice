import express from "express";
import mongoose from "mongoose";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import dotenv from "dotenv";
import crypto from "crypto";


import promClient from 'prom-client';
import promBundle from 'express-prom-bundle';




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






const PORT = process.env.PORT || 5001;
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/eventify-auth";

app.set("trust proxy", 1);
app.use(helmet());
app.use(express.json({ limit: "10kb" }));
app.use(cors({ origin: "*", methods: ["GET", "POST", "DELETE", "PUT", "OPTIONS"] }));

const limiter = rateLimit({ windowMs: 60 * 1000, max: 100 });
app.use("/", limiter);

mongoose.set("strictQuery", true);
mongoose.connect(MONGO_URI)
  .then(() => console.log("✅ Auth Service: MongoDB connected"))
  .catch(err => {
    console.error("❌ Auth Service: MongoDB error:", err.message);
    process.exit(1);
  });

// User Schema for authentication
const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  passwordHash: { type: String, required: true },
  name: { type: String, trim: true },
  createdAt: { type: Date, default: Date.now },
});

const User = mongoose.model("User", userSchema);

// Session Schema (simple token-based)
const sessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  token: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
});

const Session = mongoose.model("Session", sessionSchema);

// Helper functions
const hashPassword = (password) => crypto.createHash("sha256").update(password).digest("hex");
const generateToken = () => crypto.randomBytes(32).toString("hex");

// Metrics endpoint for Prometheus
app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// Routes
app.get("/", (_req, res) => {
  res.json({ 
    ok: true, 
    service: "auth-service",
    status: "running",
    port: PORT,
    endpoints: ["/health", "/register", "/login", "/verify", "/logout"],
    time: new Date().toISOString() 
  });
});

app.get("/health", (_req, res) => {
  res.json({ 
    ok: true, 
    service: "auth-service", 
    status: "running",
    port: PORT,
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    time: new Date().toISOString() 
  });
});

// Register new user
app.post("/register", async (req, res) => {
  try {
    const { email, password, name } = req.body;
    if (!email || !password) {
      return res.status(400).json({ ok: false, error: "Email and password required" });
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ ok: false, error: "User already exists" });
    }

    const passwordHash = hashPassword(password);
    const user = await User.create({ email: email.toLowerCase(), passwordHash, name });
    
    res.status(201).json({ ok: true, user: { id: user._id, email: user.email, name: user.name } });
  } catch (err) {
    console.error("POST /register error:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// Login
app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ ok: false, error: "Email and password required" });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user || user.passwordHash !== hashPassword(password)) {
      return res.status(401).json({ ok: false, error: "Invalid credentials" });
    }

    const token = generateToken();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
    
    await Session.create({ userId: user._id, token, expiresAt });
    
    res.json({
      ok: true,
      token,
      user: { id: user._id, email: user.email, name: user.name },
    });
  } catch (err) {
    console.error("POST /login error:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// Verify token
app.post("/verify", async (req, res) => {
  try {
    const { token } = req.body;
    if (!token) {
      return res.status(400).json({ ok: false, error: "Token required" });
    }

    const session = await Session.findOne({ token }).populate("userId");
    if (!session || session.expiresAt < new Date()) {
      return res.status(401).json({ ok: false, error: "Invalid or expired token" });
    }

    res.json({
      ok: true,
      user: {
        id: session.userId._id,
        email: session.userId.email,
        name: session.userId.name,
      },
    });
  } catch (err) {
    console.error("POST /verify error:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// Logout
app.post("/logout", async (req, res) => {
  try {
    const { token } = req.body;
    if (token) {
      await Session.deleteOne({ token });
    }
    res.json({ ok: true, message: "Logged out" });
  } catch (err) {
    console.error("POST /logout error:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// 404 handler - MUST BE LAST
app.use((_req, res) => res.status(404).json({ ok: false, error: "Not found" }));

app.listen(PORT, () => {
  console.log(`🚀 Auth Service listening on 0.0.0.0:${PORT}`);
});
