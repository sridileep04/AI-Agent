import express from 'express';
import cors from 'cors';
import { chat } from './index.js';
import rateLimit from 'express-rate-limit'; // DOS protection
import compression from 'compression';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3001;
app.use(cors());
app.use(express.json());
app.use(compression()); // Gzip compression for faster loading

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // Limit each IP to 100 requests per window
    message: { error: 'Too many requests, please try again later.' }
});
app.use('/chat', limiter);

app.use(express.static(path.join(__dirname, 'frontend'), {
    maxAge: '3d', // Cache frontend assets for 1 day
    etag: true
}));

app.post('/chat', async (req, res) => {
    const { message, thread_id } = req.body;
    if (!message) {
        return res.status(400).json({ error: 'All fields are required' });
    }
    const result = await chat(message, thread_id || "default-thread");
    res.json({ reply: result });
});
// --- CENTRAL ERROR HANDLER ---
app.use((err, req, res, next) => {
    console.error('SERVER_ERROR:', err.stack);
    res.status(500).json({
        error: process.env.NODE_ENV === 'production'
            ? 'Internal Server Error'
            : err.message
    });
});
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});