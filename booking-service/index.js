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






const PORT = process.env.PORT || 5003;
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/eventify-bookings";
const EVENT_SERVICE_URL = process.env.EVENT_SERVICE_URL || "http://localhost:5002";

app.set("trust proxy", 1);
app.use(helmet());
app.use(express.json({ limit: "10kb" }));
app.use(cors({ origin: "*", methods: ["GET", "POST", "DELETE", "PUT", "OPTIONS"] }));

const limiter = rateLimit({ windowMs: 60 * 1000, max: 100 });
app.use("/", limiter);

mongoose.set("strictQuery", true);
mongoose.connect(MONGO_URI)
  .then(() => console.log("✅ Booking Service: MongoDB connected"))
  .catch(err => {
    console.error("❌ Booking Service: MongoDB error:", err.message);
    process.exit(1);
  });

// Booking Schema
const bookingSchema = new mongoose.Schema({
  eventId: { type: String, required: true, trim: true },
  eventTitle: { type: String, required: true, trim: true, maxlength: 200 },
  userEmail: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
    maxlength: 200,
    validate: {
      validator: v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
      message: "Invalid email format",
    },
  },
  quantity: { type: Number, default: 1, min: 1, max: 10 },
  status: { type: String, enum: ["confirmed", "cancelled"], default: "confirmed" },
  totalPrice: { type: Number, default: 0 },
}, { timestamps: true });

const Booking = mongoose.model("Booking", bookingSchema);

// Helper functions
const sanitizeTitle = s => (s || "").toString().trim().slice(0, 200);
const clampQty = q => {
  const n = Number(q);
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(10, Math.trunc(n)));
};
// Metrics endpoint for Prometheus
app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// Routes
app.get("/", (_req, res) => {
  res.json({ 
    ok: true, 
    service: "booking-service",
    status: "running",
    port: PORT,
    endpoints: ["/health", "/book", "/bookings", "/booking/:id", "/cancel"],
    time: new Date().toISOString() 
  });
});

app.get("/health", (_req, res) => {
  res.json({ 
    ok: true, 
    service: "booking-service", 
    status: "running",
    port: PORT,
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    time: new Date().toISOString() 
  });
});

// Create booking
app.post("/book", async (req, res) => {
  try {
    const { eventId, eventTitle, userEmail, quantity = 1, totalPrice = 0 } = req.body;
    
    if (!eventId || !eventTitle || !userEmail) {
      return res.status(400).json({
        ok: false,
        error: "eventId, eventTitle, and userEmail are required",
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail)) {
      return res.status(400).json({ ok: false, error: "Invalid email" });
    }

    const booking = await Booking.create({
      eventId,
      eventTitle: sanitizeTitle(eventTitle),
      userEmail: userEmail.toLowerCase().trim(),
      quantity: clampQty(quantity),
      totalPrice,
    });

    res.status(201).json({ ok: true, booking });
  } catch (err) {
    console.error("POST /book error:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// Get bookings by user
app.get("/bookings", async (req, res) => {
  try {
    const userEmail = (req.query.userEmail || "").toLowerCase().trim();
    
    if (!userEmail) {
      return res.status(400).json({ ok: false, error: "userEmail query param is required" });
    }

    const list = await Booking.find({ userEmail }).sort({ createdAt: -1 }).lean();
    const shaped = list.map(({ _id, eventId, eventTitle, userEmail, quantity, status, totalPrice, createdAt }) => ({
      _id,
      eventId,
      eventTitle,
      userEmail,
      quantity,
      status,
      totalPrice,
      date: createdAt,
      createdAt,
    }));

    res.json(shaped);
  } catch (err) {
    console.error("GET /bookings error:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// Cancel booking by ID
app.delete("/booking/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const doc = await Booking.findByIdAndUpdate(
      id,
      { $set: { status: "cancelled" } },
      { new: true }
    );

    if (!doc) return res.status(404).json({ ok: false, error: "Booking not found" });
    res.json({ ok: true, booking: doc });
  } catch (err) {
    console.error("DELETE /booking/:id error:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// Cancel booking (alternative)
app.post("/cancel", async (req, res) => {
  try {
    const bookingId = (req.body?.bookingId || req.body?._id || req.body?.id || "").toString().trim();
    const userEmail = (req.body?.userEmail || "").toLowerCase().trim();
    const eventTitle = sanitizeTitle(req.body?.eventTitle);

    let filter = null;
    if (bookingId) {
      filter = { _id: bookingId };
    } else if (userEmail && eventTitle) {
      filter = { userEmail, eventTitle, status: { $ne: "cancelled" } };
    } else {
      return res.status(400).json({
        ok: false,
        error: "Provide bookingId or (userEmail and eventTitle) to cancel",
      });
    }

    const doc = await Booking.findOneAndUpdate(
      filter,
      { $set: { status: "cancelled" } },
      { new: true }
    );

    if (!doc) return res.status(404).json({ ok: false, error: "Booking not found" });
    res.json({ ok: true, booking: doc });
  } catch (err) {
    console.error("POST /cancel error:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// 404 handler - MUST BE LAST
app.use((_req, res) => res.status(404).json({ ok: false, error: "Not found" }));

app.listen(PORT, () => {
  console.log(`🚀 Booking Service listening on 0.0.0.0:${PORT}`);
});
