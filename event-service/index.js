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



const PORT = process.env.PORT || 5002;
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/eventify-events";

app.set("trust proxy", 1);
app.use(helmet());
app.use(express.json({ limit: "10kb" }));
app.use(cors({ origin: "*", methods: ["GET", "POST", "DELETE", "PUT", "OPTIONS"] }));

const limiter = rateLimit({ windowMs: 60 * 1000, max: 100 });
app.use("/", limiter);

mongoose.set("strictQuery", true);
mongoose.connect(MONGO_URI)
  .then(() => console.log("✅ Event Service: MongoDB connected"))
  .catch(err => {
    console.error("❌ Event Service: MongoDB error:", err.message);
    process.exit(1);
  });

// Event Schema
const eventSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, trim: true },
  date: { type: Date, required: true },
  location: { type: String, trim: true },
  price: { type: Number, default: 0, min: 0 },
  category: { type: String, trim: true },
  availableTickets: { type: Number, default: 100, min: 0 },
  imageUrl: { type: String, trim: true },
  createdAt: { type: Date, default: Date.now },
});

const Event = mongoose.model("Event", eventSchema);
// Metrics endpoint for Prometheus
app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// Routes
app.get("/", (_req, res) => {
  res.json({ 
    ok: true, 
    service: "event-service",
    status: "running",
    port: PORT,
    endpoints: ["/health", "/events", "/events/:id"],
    time: new Date().toISOString() 
  });
});

app.get("/health", (_req, res) => {
  res.json({ 
    ok: true, 
    service: "event-service", 
    status: "running",
    port: PORT,
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    time: new Date().toISOString() 
  });
});

// Get all events
app.get("/events", async (req, res) => {
  try {
    const { category, search } = req.query;
    let filter = {};
    
    if (category) filter.category = category;
    if (search) filter.title = { $regex: search, $options: "i" };
    
    const events = await Event.find(filter).sort({ date: 1 }).lean();
    res.json(events);
  } catch (err) {
    console.error("GET /events error:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// Get single event
app.get("/events/:id", async (req, res) => {
  try {
    const event = await Event.findById(req.params.id).lean();
    if (!event) {
      return res.status(404).json({ ok: false, error: "Event not found" });
    }
    res.json(event);
  } catch (err) {
    console.error("GET /events/:id error:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// Create event
app.post("/events", async (req, res) => {
  try {
    const event = await Event.create(req.body);
    res.status(201).json({ ok: true, event });
  } catch (err) {
    console.error("POST /events error:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// Update available tickets
app.put("/events/:id/tickets", async (req, res) => {
  try {
    const { quantity } = req.body;
    const event = await Event.findById(req.params.id);
    
    if (!event) {
      return res.status(404).json({ ok: false, error: "Event not found" });
    }
    
    event.availableTickets -= quantity;
    if (event.availableTickets < 0) {
      return res.status(400).json({ ok: false, error: "Not enough tickets" });
    }
    
    await event.save();
    res.json({ ok: true, event });
  } catch (err) {
    console.error("PUT /events/:id/tickets error:", err);
    res.status(500).json({ ok: false, error: "Server error" });
  }
});

// 404 handler - MUST BE LAST
app.use((_req, res) => res.status(404).json({ ok: false, error: "Not found" }));

app.listen(PORT, () => {
  console.log(`🚀 Event Service listening on 0.0.0.0:${PORT}`);
});
