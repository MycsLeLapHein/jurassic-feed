import fs from 'node:fs';
import path from 'node:path';

const SAMPLE_RATE = 44100;

function writeWav(filePath, samples) {
  let maxAbs = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > maxAbs) maxAbs = a;
  }
  const scale = maxAbs > 0 ? 0.82 / maxAbs : 1;
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20);  // PCM format
  buf.writeUInt16LE(1, 22);  // Mono
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const v = Math.max(-1, Math.min(1, samples[i] * scale));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

function renderBuffer(durationSec, fn) {
  const len = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = fn(i / SAMPLE_RATE);
  }
  // Tiny fade-in/out to prevent clicks
  const fade = Math.min(200, Math.floor(len / 10));
  for (let i = 0; i < fade; i++) {
    const k = i / fade;
    out[i] *= k;
    out[len - 1 - i] *= k;
  }
  return out;
}

function env(t, start, attack, decay) {
  const dt = t - start;
  if (dt < 0) return 0;
  const a = attack > 0 ? Math.min(1, dt / attack) : 1;
  return a * Math.exp(-dt / decay);
}

function tone(t, start, freq, attack, decay, amp = 1) {
  const dt = t - start;
  if (dt < 0) return 0;
  return amp * env(t, start, attack, decay) * Math.sin(2 * Math.PI * freq * dt);
}

function chirp(t, start, f0, f1, dur, decay, amp = 1) {
  const dt = t - start;
  if (dt < 0 || dt > dur * 2.5) return 0;
  const u = Math.min(1, dt / dur);
  const phase = 2 * Math.PI * (f0 * dt + 0.5 * ((f1 - f0) / dur) * dt * dt * (u < 1 ? 1 : 0) + (u >= 1 ? (f1 - f0) * (dt - 0.5 * dur) : 0));
  return amp * env(t, start, 0.004, decay) * Math.sin(phase);
}

const SOUND_BUILDERS = {
  // 1. Goutte d'eau — double droplet plink
  jf_goutte: () =>
    renderBuffer(0.65, (t) =>
      chirp(t, 0.02, 520, 1280, 0.09, 0.075, 0.9) +
      chirp(t, 0.19, 740, 1620, 0.08, 0.065, 0.55)
    ),

  // 2. Carillon doux — warm harmonic two-note bell
  jf_carillon: () =>
    renderBuffer(0.95, (t) =>
      tone(t, 0.02, 1046.5, 0.008, 0.24, 0.7) +
      tone(t, 0.02, 2093.0, 0.005, 0.11, 0.22) +
      tone(t, 0.18, 1318.5, 0.008, 0.34, 0.78) +
      tone(t, 0.18, 2637.0, 0.005, 0.15, 0.2)
    ),

  // 3. Criquet — 3 gentle rhythmic cricket trills
  jf_criquet: () =>
    renderBuffer(0.75, (t) => {
      let s = 0;
      const bursts = [0.03, 0.23, 0.43];
      for (const b of bursts) {
        const dt = t - b;
        if (dt >= 0 && dt <= 0.13) {
          const gate = Math.sin(Math.PI * (dt / 0.13));
          const pulse = 0.5 + 0.5 * Math.sin(2 * Math.PI * 38 * dt);
          s += gate * gate * pulse * (0.65 * Math.sin(2 * Math.PI * 3950 * dt) + 0.25 * Math.sin(2 * Math.PI * 4280 * dt));
        }
      }
      return s * 0.55;
    }),

  // 4. Écho jungle — woody tropical marimba 3-note rising motif
  jf_jungle: () =>
    renderBuffer(0.85, (t) =>
      tone(t, 0.02, 783.99, 0.004, 0.12, 0.75) +
      tone(t, 0.02, 3135.96, 0.002, 0.03, 0.18) +
      tone(t, 0.16, 987.77, 0.004, 0.13, 0.8) +
      tone(t, 0.16, 3951.07, 0.002, 0.03, 0.16) +
      tone(t, 0.31, 1174.66, 0.004, 0.24, 0.85) +
      tone(t, 0.31, 2349.32, 0.003, 0.09, 0.22)
    ),

  // 5. Cristal — bright sparkling arpeggio
  jf_cristal: () =>
    renderBuffer(0.95, (t) =>
      tone(t, 0.02, 880.0, 0.005, 0.18, 0.55) +
      tone(t, 0.11, 1108.73, 0.005, 0.19, 0.6) +
      tone(t, 0.20, 1318.51, 0.005, 0.22, 0.65) +
      tone(t, 0.30, 1760.0, 0.005, 0.32, 0.75) +
      tone(t, 0.30, 3520.0, 0.003, 0.12, 0.18)
    ),

  // 6. Tambour zen — soft warm handpan double pulse
  jf_tambour: () =>
    renderBuffer(0.9, (t) =>
      tone(t, 0.02, 293.66, 0.008, 0.24, 0.85) +
      tone(t, 0.02, 587.33, 0.005, 0.12, 0.3) +
      tone(t, 0.24, 440.0, 0.008, 0.32, 0.9) +
      tone(t, 0.24, 880.0, 0.005, 0.15, 0.28)
    ),
};

export function generateNotificationSounds(targetDir) {
  fs.mkdirSync(targetDir, { recursive: true });
  const names = [];
  for (const [id, builder] of Object.entries(SOUND_BUILDERS)) {
    const outPath = path.join(targetDir, `${id}.wav`);
    writeWav(outPath, builder());
    names.push(`${id}.wav`);
  }
  return names;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const outDir = process.argv[2] || path.resolve('dist', 'raw');
  const generated = generateNotificationSounds(outDir);
  console.log(`Generated ${generated.length} notification sounds in ${outDir}: ${generated.join(', ')}`);
}
