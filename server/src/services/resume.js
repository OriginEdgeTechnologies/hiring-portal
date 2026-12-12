import { Resume } from '../models/index.js';

// Sends a stored resume as a download.
export async function sendResume(res, userId) {
  const file = await Resume.findOne({ user: userId });
  if (!file) return res.status(404).json({ error: 'No resume uploaded yet' });
  res.set({ 'Content-Type': file.contentType, 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`, 'Cache-Control': 'no-store' });
  res.send(file.data);
}
