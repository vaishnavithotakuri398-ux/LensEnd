import express from "express";
import cors from "cors";
import multer from "multer";
import { v4 as uuid } from "uuid";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 5000;
const DATA_FILE = path.join(__dirname, "data", "db.json");
const UPLOAD_DIR = path.join(__dirname, "uploads");

fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, JSON.stringify({ events: [] }, null, 2));

app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json({ limit: "2mb" }));
app.use("/uploads", express.static(UPLOAD_DIR));

const readDb = () => JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
const writeDb = (db) => fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => cb(null, `${uuid()}${path.extname(file.originalname).toLowerCase()}`)
});
const upload = multer({
  storage,
  limits: { fileSize: 15 *  1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(new Error("Only image files are allowed."));
  }
});

app.get("/api/health", (_req, res) => res.json({ status: "ok", app: "LensEnd API" }));

app.get("/api/events", (_req, res) => {
  const { events } = readDb();
  res.json(events.map(({ photos, ...event }) => ({ ...event, photoCount: photos.length })));
});

app.post("/api/events", (req, res) => {
  const { title, description = "", startAt, endAt, latitude, longitude, radiusMeters = 500 } = req.body;
  if (!title || !startAt || !endAt || latitude === undefined || longitude === undefined) {
    return res.status(400).json({ message: "Title, start/end time, latitude and longitude are required." });
  }
  if (new Date(endAt) <= new Date(startAt)) return res.status(400).json({ message: "End time must be after start time." });
  const event = {
    id: uuid(), title: String(title).trim(), description: String(description),
    startAt, endAt, latitude: Number(latitude), longitude: Number(longitude),
    radiusMeters: Math.max(25, Math.min(50000, Number(radiusMeters) || 500)),
    createdAt: new Date().toISOString(), photos: []
  };
  const db = readDb(); db.events.unshift(event); writeDb(db);
  res.status(201).json(event);
});

app.get("/api/events/:id", (req, res) => {
  const event = readDb().events.find((item) => item.id === req.params.id);
  if (!event) return res.status(404).json({ message: "Event not found." });
  res.json(event);
});

app.post("/api/events/:id/photos", upload.array("photos", 100), (req, res) => {
  const db = readDb();
  const event = db.events.find((item) => item.id === req.params.id);
  if (!event) return res.status(404).json({ message: "Event not found." });
  const metadata = JSON.parse(req.body.metadata || "[]");
  const added = [];
  for (const file of req.files || []) {
    const hash = crypto.createHash("sha256").update(fs.readFileSync(file.path)).digest("hex");
    if (event.photos.some((photo) => photo.hash === hash)) {
      fs.unlinkSync(file.path);
      continue;
    }
    const meta = metadata.find((item) => item.name === file.originalname) || {};
    const photo = {
      id: uuid(), filename: file.filename, originalName: file.originalname,
      url: `http://localhost:${PORT}/uploads/${file.filename}`,
      capturedAt: meta.capturedAt || null, latitude: meta.latitude ?? null,
      longitude: meta.longitude ?? null, hash, uploadedAt: new Date().toISOString()
    };
    event.photos.push(photo); added.push(photo);
  }
  writeDb(db);
  res.status(201).json({ added, total: event.photos.length });
});

app.delete("/api/events/:id/photos/:photoId", (req, res) => {
  const db = readDb();
  const event = db.events.find((item) => item.id === req.params.id);
  if (!event) return res.status(404).json({ message: "Event not found." });
  const index = event.photos.findIndex((photo) => photo.id === req.params.photoId);
  if (index < 0) return res.status(404).json({ message: "Photo not found." });
  const [photo] = event.photos.splice(index, 1);
  const diskPath = path.join(UPLOAD_DIR, photo.filename);
  if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
  writeDb(db);
  res.json({ message: "Photo deleted." });
});

app.use((err, _req, res, _next) => {
  res.status(400).json({ message: err.message || "Request failed." });
});

app.listen(PORT, () => console.log(`LensEnd API running at http://localhost:${PORT}`));
