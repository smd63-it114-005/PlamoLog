//This is the JavaScript code for the server

require('dotenv').config();
const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const userSchema = new mongoose.Schema({
	username: { type: String, required: true, unique: true, trim: true },
	email: { type: String, required: true, unique: true, lowercase: true, trim: true },
	passwordHash: { type: String, required: true },
	mfaCodeHash: { type: String, default: null },
	mfaExpires: { type: Date, default: null },
	createdAt: { type: Date, default: Date.now }
});
const User = mongoose.model('User', userSchema);

function authenticateToken(req, res, next) {
	const authHeader = req.headers['authorization'];
	const token = authHeader && authHeader.split(' ')[1];
	if (!token) return res.status(401).json({error: 'Access token required'});

	jwt.verify(token, process.env.JWT_SECRET, (err, payload) => {
		if (err) return res.status(403).json({error: 'Invalid or expired token'});
		req.user = payload;
		next();
	});
}

app.get('/api/health', (req, res) => {
	res.json({
		status: 'ok',
		service: 'PlamoLog Backend (VM2)',
		dbState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
	});
});


app.post('/api/auth/register', async (req, res) => {
	try {
		const { username, email, password } = req.body;
		if (!username || !email || !password) {
			return res.status(400).json({ error: 'Username, email, and password are required' });
		}
		if (typeof username !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
			return res.status(400).json({error: 'Invalid input format'});
		}
		const existing = await User.findOne({ $or: [{ email: email.toLowerCase() }, { username }] });
		if (existing) {
			return res.status(409).json({ error: 'Username or email already exists' });
		}
		const passwordHash = await bcrypt.hash(password, 12);
		const user = await User.create({ username, email, passwordHash });
		res.status(201).json({
			message: 'User registered successfully',
			user: { id: user.userId, username: user.username, email: user.email }
		});
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

app.post('/api/auth/login', async (req, res) => {
	try {
		const { email, password } = req.body;
		if(!email || !password) {
			return res.status(400).json({ error: 'Email and password are required' });
		}
		if (typeof email !== 'string' || typeof password !== 'string') {
			return res.status(400).json({error: 'Invalid input format'});
		}
		const user = await User.findOne({ email: email.toLowerCase() });
		if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
			return res.status(401).json({ error: 'Invalid email or password' });
		}
		const mfaCode = crypto.randomInt(100000, 999999).toString();
		user.mfaCodeHash = await bcrypt.hash(mfaCode, 10);
		user.mfaExpires = new Date(Date.now() + 5 * 60 * 1000);
		await user.save();
		console.log(`[MFA] Verification code issued for ${user.email}: ${mfaCode}`);
		res.json({
			mfaRequired: true,
			message: 'Verification code generated',
			email: user.email,
			demoCode: mfaCode
		});
		} catch (err) {
			res.status(500).json({ error: err.message });
		}
		});
		
app.post('/api/auth/verify-mfa', async (req, res) => {
	try {
		const { email, code } = req.body;
		if (!email || !code) {
			return res.status(400).json({ error: 'Email and verification code are required' });
		}
		if (typeof email !== 'string' || typeof code !== 'string') {
			return res.status(400).json({ error: 'Invalid input format' });
		}
		const user = await User.findOne({ email: email.toLowerCase() });
		if (!user || !user.mfaCodeHash || !user.mfaExpires) {
			return res.status(401).json({ error: 'No active verification code found. Please log in again.' });
		}
		if (new Date() > user.mfaExpires) {
			user.mfaCodeHash = null;
			user.mfaExpires = null;
			await user.save();
			return res.status(401).json({ error: 'Verification code expired. Please log in again.' });
		}
		const isValidCode = await bcrypt.compare(code.trim(), user.mfaCodeHash);
		if (!isValidCode) { 
			return res.status(401).json({ error: 'Invalid verification code.' });
		}
		user.mfaCodeHash = null;
		user.mfaExpires = null;
		await user.save();

		const token = jwt.sign(
		{ id: user.userID, username: user.username, email: user.email },
		process.env.JWT_SECRET,
		{ expiresIn: '2h' },
		);
		res.json({
			message: 'Login successful',
			token,
			user: { id: user.userID, username: user.username, email: user.email }
		}); 
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

app.get('/api/auth/me', authenticateToken, async (req, res) => {
	const user = await User.findOne({ $or: [{ userID: req.user.id }, { _id: mongoose.isValidObjectId(req.user.id) ? req.user.id : null }] }).select('-passwordHash');
	if (!user) return res.status(404).json({ error: 'User not found' });
	res.json({ user });
});


// --- Build Journals Schema & Endpoints ---
const journalSchema = new mongoose.Schema({
  kit: { type: mongoose.Schema.Types.ObjectId, ref: "Kit", required: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  authorUsername: { type: String, required: true },
  milestone: {
    type: String,
    enum: ["Unboxing & Prep", "Snap-Fit Assembly", "Panel Lining", "Decals & Markings", "Topcoat & Weathering", "Completed Showcase"],
    default: "Snap-Fit Assembly"
  },
  hoursSpent: { type: Number, default: 1, min: 0 },
  notes: { type: String, required: true, trim: true }
}, { timestamps: true });

const JournalEntry = mongoose.model("JournalEntry", journalSchema);

// Public READ: Fetch all journal entries populated with Kit details
app.get("/api/journals", async (req, res) => {
  try {
    const filter = req.query.kitId ? { kit: req.query.kitId } : {};
    const entries = await JournalEntry.find(filter)
      .populate("kit", "title manufacturer grade status")
      .sort({ createdAt: -1 });
    res.json(entries);
  } catch (err) {
    res.status(500).json({ error: "Failed to load build journals." });
  }
});

// Protected CREATE: Log a new build session (requires JWT)
app.post("/api/journals", authenticateToken, async (req, res) => {
  try {
    const { kitId, milestone, hoursSpent, notes } = req.body;
    if (!kitId || !notes) {
      return res.status(400).json({ error: "Kit selection and build notes are required." });
    }
    const entry = await JournalEntry.create({
      kit: kitId,
      author: req.user.userId || req.user.id || req.user._id,
      authorUsername: req.user.username || "Builder",
      milestone: milestone || "Snap-Fit Assembly",
      hoursSpent: Number(hoursSpent) || 0,
      notes
    });
    const populated = await entry.populate("kit", "title manufacturer grade status");
    res.status(201).json(populated);
  } catch (err) {
    console.error("Journal save error:", err.message);
    res.status(500).json({ error: err.message || "Failed to save journal entry." });
  }
});

// Protected DELETE: Remove a journal entry (requires JWT)
app.delete("/api/journals/:id", authenticateToken, async (req, res) => {
  try {
    const deleted = await JournalEntry.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: "Journal entry not found." });
    res.json({ message: "Journal entry deleted." });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete journal entry." });
  }
});


// --- Paints Inventory Schema & Endpoints ---
const paintSchema = new mongoose.Schema({
  brand: { type: String, required: true, trim: true },
  code: { type: String, required: true, trim: true },
  name: { type: String, required: true, trim: true },
  type: {
    type: String,
    enum: ["Lacquer", "Acrylic", "Enamel", "Surfacer / Primer", "Topcoat", "Panel Line Accent"],
    default: "Acrylic"
  },
  hexColor: { type: String, default: "#38bdf8" },
  stockStatus: {
    type: String,
    enum: ["In Stock", "Low", "Out of Stock"],
    default: "In Stock"
  }
}, { timestamps: true });

const Paint = mongoose.model("Paint", paintSchema);

async function seedInitialPaints() {
  const count = await Paint.countDocuments();
  if (count === 0) {
    await Paint.insertMany([
      { brand: "Mr. Hobby", code: "C-001", name: "White", type: "Lacquer", hexColor: "#f8fafc", stockStatus: "In Stock" },
      { brand: "Tamiya", code: "X-18", name: "Semi-Gloss Black", type: "Acrylic", hexColor: "#1e293b", stockStatus: "In Stock" },
      { brand: "Tamiya", code: "87131", name: "Panel Line Accent (Black)", type: "Panel Line Accent", hexColor: "#090d16", stockStatus: "Low" },
      { brand: "Mr. Hobby", code: "B-503", name: "Mr. Super Clear Flat", type: "Topcoat", hexColor: "#94a3b8", stockStatus: "In Stock" }
    ]);
    console.log("Seeded initial 4 PlamoLog paints into MongoDB.");
  }
}

app.get("/api/paints", async (req, res) => {
  try {
    const paints = await Paint.find().sort({ brand: 1, code: 1 });
    res.json(paints);
  } catch (err) {
    res.status(500).json({ error: "Failed to load paints inventory." });
  }
});

app.post("/api/paints", authenticateToken, async (req, res) => {
  try {
    const { brand, code: paintCode, name, type, hexColor, stockStatus } = req.body;
    if (!brand || !paintCode || !name) {
      return res.status(400).json({ error: "Brand, paint code, and color name are required." });
    }
    const paint = await Paint.create({
      brand,
      code: paintCode,
      name,
      type: type || "Acrylic",
      hexColor: hexColor || "#38bdf8",
      stockStatus: stockStatus || "In Stock"
    });
    res.status(201).json(paint);
  } catch (err) {
    res.status(500).json({ error: "Failed to save paint." });
  }
});

app.patch("/api/paints/:id", authenticateToken, async (req, res) => {
  try {
    const { stockStatus } = req.body;
    const allowed = ["In Stock", "Low", "Out of Stock"];
    if (!allowed.includes(stockStatus)) {
      return res.status(400).json({ error: "Invalid stock status." });
    }
    const updated = await Paint.findByIdAndUpdate(req.params.id, { stockStatus }, { new: true });
    if (!updated) return res.status(404).json({ error: "Paint not found." });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: "Failed to update paint stock." });
  }
});

app.delete("/api/paints/:id", authenticateToken, async (req, res) => {
  try {
    const deleted = await Paint.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: "Paint not found." });
    res.json({ message: "Paint deleted." });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete paint." });
  }
});

mongoose.connect(process.env.MONGO_URI)
	.then(() => {
		console.log('Connected to MongoDB on VM3 (192.168.100.30)');
// --- Model Kit Catalog Schema & Endpoints ---
const kitSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  manufacturer: { type: String, required: true, trim: true },
  grade: { type: String, required: true, trim: true },
  imageUrl: { type: String, default: "" },
  status: {
    type: String,
    enum: ['Backlog', 'In Progress', 'Completed'],
    default: 'Backlog'
  },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

const Kit = mongoose.model('Kit', kitSchema);

async function seedInitialKits() {
  const count = await Kit.countDocuments();
  if (count === 0) {
    await Kit.insertMany([
      { title: 'RG 1/144 RX-78-2 Gundam Ver. 2.0', manufacturer: 'Bandai', grade: 'Real Grade', status: 'Completed' },
      { title: 'MODEROID Strelitzia', manufacturer: 'Good Smile', grade: 'Non-Scale', status: 'In Progress' },
      { title: 'Megami Device ASRA Ninja', manufacturer: 'Kotobukiya', grade: '1/1 Scale', status: 'Backlog' },
      { title: 'HGUC 1/144 Nightingale', manufacturer: 'Bandai', grade: 'High Grade', status: 'Backlog' }
    ]);
    console.log('Seeded initial 4 PlamoLog kits into MongoDB.');
  }
}
seedInitialKits().catch(err => console.error('Kit seed error:', err));
        seedInitialPaints().catch(err => console.error('Paint seed error:', err));

app.get('/api/kits', async (req, res) => {
  try {
    const kits = await Kit.find().sort({ createdAt: -1 });
    res.json(kits);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load model kits.' });
  }
});

app.post('/api/kits', authenticateToken, async (req, res) => {
  try {
    const { title, manufacturer, grade, status, imageUrl } = req.body;
    if (!title || !manufacturer || !grade) {
      return res.status(400).json({ error: 'Title, manufacturer, and grade are required.' });
    }
    const kit = await Kit.create({
      title,
      manufacturer,
      grade,
      status: status || 'Backlog',
      createdBy: req.user.userId
    });
    res.status(201).json(kit);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create model kit.' });
  }
});

app.patch('/api/kits/:id', authenticateToken, async (req, res) => {
  try {
    const { status } = req.body;
    const allowed = ['Backlog', 'In Progress', 'Completed'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'Invalid build status.' });
    }
    const updated = await Kit.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'Kit not found.' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update kit status.' });
  }
});

app.delete('/api/kits/:id', authenticateToken, async (req, res) => {
  try {
    const deleted = await Kit.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Kit not found.' });
    res.json({ message: 'Kit deleted.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete kit.' });
  }
});
	app.listen(process.env.PORT, '0.0.0.0', () => {
		console.log('PlamoLog API running on http://192.168.100.20:${process.env.PORT}');
	});
})
	.catch((err) => {
		console.error('MongoDB connection error:', err.message);
		process.exit(1);
	});
