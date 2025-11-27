// Load local .env first (for local testing)
require('dotenv').config();

// Firebase Params
const { defineString } = require("firebase-functions/params");
const MONGODB_URI_PARAM = defineString("MONGODB_URI");
const DB_NAME_PARAM = defineString("MONGODB_DB");

const functions = require("firebase-functions");
const admin = require("firebase-admin");
const express = require("express");
const cors = require("cors");
const { MongoClient, ObjectId } = require("mongodb");


admin.initializeApp();

// Use local env if exists, else Firebase Params at runtime


// --- MONGODB SINGLETON CONNECTION ---
let cachedClient = null;

async function getDb() {
  const uri = process.env.MONGODB_URI || MONGODB_URI_PARAM.value();
  const dbName = process.env.MONGODB_DB || DB_NAME_PARAM.value();

  if (cachedClient) {
    return cachedClient.db(dbName);
  }

  if (!uri) {
    throw new Error("Missing MongoDB URI. Provide it during deployment.");
  }

  const client = new MongoClient(uri);
  await client.connect();
  cachedClient = client;
  return client.db(dbName);
}

// --- EXPRESS APP ---
const app = express();
app.use(cors({ origin: true }));
app.use(express.json()); // parse JSON body

// Debug logging
app.use((req, res, next) => {
  console.log(`[Request] ${req.method} ${req.url}`);
  next();
});

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "ok", time: Date.now() });
});

// --- AUTH MIDDLEWARE ---
const verifyToken = async (req, res, next) => {
  const idToken = req.headers.authorization?.split('Bearer ')[1];
  if (!idToken) {
    return res.status(403).json({ error: 'Unauthorized' });
  }
  try {
    const decodedToken = await admin.auth().verifyIdToken(idToken);
    req.user = decodedToken;
    next();
  } catch (error) {
    console.error('Error verifying auth token', error);
    res.status(403).json({ error: 'Unauthorized' });
  }
};

// Create a router for API routes
const apiRouter = express.Router();

// GET /listings
apiRouter.get("/listings", async (req, res) => {
  try {
    const db = await getDb();
    const items = await db.collection("listings").find().sort({ createdAt: -1 }).toArray();
    res.json(items);
  } catch (err) {
    console.error(err);
    require('fs').writeFileSync('db_error.log', err.toString());
    res.status(500).json({ error: "Failed to fetch listings." });
  }
});

// GET /listings/:id
apiRouter.get("/listings/:id", async (req, res) => {
  const id = req.params.id;
  try {
    const db = await getDb();
    const item = await db.collection("listings").findOne({ _id: new ObjectId(id) });
    if (!item) return res.status(404).json({ error: "Listing not found." });
    res.json(item);
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: "Invalid id or failed to fetch listing." });
  }
});

// POST /listings (Protected)
apiRouter.post("/listings", verifyToken, async (req, res) => {
  const data = req.body;
  if (!data || !data.title) return res.status(400).json({ error: "Missing required field: title" });

  const doc = {
    title: data.title,
    description: data.description || "",
    price: data.price || 0,
    category: data.category || "General",
    contact: data.contact || "",
    images: data.images || [],
    createdAt: new Date(),
    sellerUid: req.user.uid,
    sellerEmail: req.user.email
  };

  try {
    const db = await getDb();
    const result = await db.collection("listings").insertOne(doc);
    res.status(201).json({ id: result.insertedId, ...doc });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to create listing." });
  }
});

// DELETE /listings/:id (Protected)
apiRouter.delete("/listings/:id", verifyToken, async (req, res) => {
  const id = req.params.id;
  try {
    const db = await getDb();
    const listing = await db.collection("listings").findOne({ _id: new ObjectId(id) });

    if (!listing) return res.status(404).json({ error: "Not found." });

    if (listing.sellerUid !== req.user.uid) {
      return res.status(403).json({ error: "You can only delete your own listings." });
    }

    const result = await db.collection("listings").deleteOne({ _id: new ObjectId(id) });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: "Invalid id or failed to delete." });
  }
});

// Mount the router at /api
app.use("/api", apiRouter);

// Export the Express app as a Firebase function
exports.api = functions.https.onRequest(app);
