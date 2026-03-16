import express from 'express';
import cors from 'cors';
   app.use(cors());
import { exec, spawn } from 'child_process';

const app = express();
app.use(express.json());
app.use(cors()); // allows your Netlify frontend to talk to this backend

// ── GET FORMATS ──────────────────────────────────────────
app.post('/api/formats', (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: 'No URL provided' });

  exec(`yt-dlp -J --no-playlist "${url}"`, { timeout: 30000 }, (err, stdout) => {
    if (err) return res.status(500).json({ error: 'Could not fetch video info' });

    try {
      const info = JSON.parse(stdout);

      // Filter and clean up formats
      const formats = (info.formats || []).map(f => ({
        id: f.format_id,
        ext: f.ext,
        height: f.height || null,
        width: f.width || null,
        fps: f.fps || null,
        vcodec: f.vcodec,
        acodec: f.acodec,
        filesize: f.filesize || null,
        tbr: f.tbr || null,
        abr: f.abr || null,
        label: f.height ? `${f.height}p` : f.abr ? `${Math.round(f.abr)}kbps` : f.format_note || f.format_id,
      }));

      res.json({
        title: info.title,
        thumbnail: info.thumbnail,
        duration: info.duration_string || '',
        platform: info.extractor_key || 'Unknown',
        formats,
      });
    } catch (e) {
      res.status(500).json({ error: 'Failed to parse video info' });
    }
  });
});

// ── DOWNLOAD ─────────────────────────────────────────────
app.get('/api/download', (req, res) => {
  const { url, formatId, type, audioFormat } = req.query;
  if (!url) return res.status(400).send('No URL');

  let ytArgs;
  let filename;

  if (type === 'audio') {
    const fmt = audioFormat || 'mp3';
    ytArgs = ['-x', '--audio-format', fmt, '-o', '-', url];
    filename = `audio.${fmt}`;
    res.setHeader('Content-Type', 'audio/mpeg');
  } else {
    ytArgs = ['-f', `${formatId}+bestaudio/best`, '--merge-output-format', 'mp4', '-o', '-', url];
    filename = 'video.mp4';
    res.setHeader('Content-Type', 'video/mp4');
  }

  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  const ytProcess = spawn('yt-dlp', ytArgs);
  ytProcess.stdout.pipe(res);
  ytProcess.stderr.on('data', d => console.error('yt-dlp:', d.toString()));
  ytProcess.on('error', () => res.status(500).send('Download failed'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`VidSnap backend running on port ${PORT}`));
