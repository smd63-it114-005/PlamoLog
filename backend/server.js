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
			user: { id: user._id, username: user.username, email: user.email }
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
		{ id: user._id, username: user.username, email: user.email },
		process.env.JWT_SECRET,
		{ expiresIn: '2h' },
		);
		res.json({
			message: 'Login successful',
			token,
			user: { id: user._id, username: user.username, email: user.email }
		}); 
	} catch (err) {
		res.status(500).json({ error: err.message });
	}
});

app.get('/api/auth/me', authenticateToken, async (req, res) => {
	const user = await User.findById(req.user.id).select('-passwordHash');
	if (!user) return res.status(404).json({ error: 'User not found' });
	res.json({ user });
});

mongoose.connect(process.env.MONGO_URI)
	.then(() => {
		console.log('Connected to MongoDB on VM3 (192.168.100.30)');
// --- Model Kit Catalog Schema & Endpoints ---
const kitSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  manufacturer: { type: String, required: true, trim: true },
  grade: { type: String, required: true, trim: true },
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
    const { title, manufacturer, grade, status } = req.body;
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
