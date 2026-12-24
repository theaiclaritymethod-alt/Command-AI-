import { Mp3Encoder } from '@breezystack/lamejs';

export interface ChorusSettings {
  /** Pitch shift in cents (-1200 to +1200) */
  leaderPitch: number;
  /** Pitch shift in cents (-1200 to +1200) */
  groupPitch: number;
  /** Wet chorus level (0 to 100%) */
  chorusIntensity: number;
  /** Stereo panning width (0 to 100%) */
  stereoSpread: number;
  /** Micro-delay & detune variation (0 to 100%) */
  voiceVariation: number;
  /** Smooth decay tail length after the group finishes speaking (0.1 to 2.0s) */
  chorusDecay: number;
  /** Silence gap between Leader ending and Group beginning (0.2 to 4.0s) */
  pauseSeconds: number;
}

export const DEFAULT_CHORUS_SETTINGS: ChorusSettings = {
  leaderPitch: 0,
  groupPitch: 0,
  chorusIntensity: 100,
  stereoSpread: 80,
  voiceVariation: 30,
  chorusDecay: 0.6,
  pauseSeconds: 1.0,
};

export interface RitualScript {
  id: string;
  title: string;
  leader: string[];
  group: string[];
  isCustom?: boolean;
}

// Original call-and-response starter scripts modeled on the 12 paradoxical meditation themes
export const BUILT_IN_RITUALS: RitualScript[] = [
  {
    id: 'ritual-01',
    title: 'Death and Life – Silent Whisper',
    leader: [
      'Every ending leaves a quiet doorway.',
      'We release what has already passed.',
      'Stillness holds the shape of tomorrow.',
      'Breath returns where grief once stood.',
      'Nothing honest is ever wasted.',
      'We walk softly into what begins.',
    ],
    group: [
      'We release the old with gratitude.',
      'We welcome life in this breath.',
      'In stillness we are made whole.',
      'We rise gently into today.',
      'Every ending teaches us to begin.',
      'We carry light into the quiet.',
    ],
  },
  {
    id: 'ritual-02',
    title: 'Light and Darkness – Shared Flame',
    leader: [
      'Shadow is only space waiting for warmth.',
      'We do not fear the unlit hour.',
      'A single spark rearranges the room.',
      'What is seen together grows less heavy.',
      'Dawn always arrives without shouting.',
      'We share what steadies us.',
    ],
    group: [
      'We sit calmly in the dark.',
      'We tend the small flame within.',
      'Shared light grows stronger.',
      'We name what weighs on us.',
      'Morning meets us patiently.',
      'Together we keep the lamp lit.',
    ],
  },
  {
    id: 'ritual-03',
    title: 'Strength and Weakness – Open Hands',
    leader: [
      'True strength does not clench its fists.',
      'Asking for help is an act of courage.',
      'Open hands are ready to receive.',
      'Our cracks remind us we are human.',
      'Rest is part of enduring well.',
      'We stand stronger side by side.',
    ],
    group: [
      'We loosen our grip today.',
      'We welcome honest support.',
      'We receive grace with open hands.',
      'Our limits do not define our worth.',
      'We pause to restore our strength.',
      'Together we endure steadily.',
    ],
  },
  {
    id: 'ritual-04',
    title: 'Silence and Speech – Living Echo',
    leader: [
      'Before we answer, we listen deeply.',
      'Words spoken gently carry farther.',
      'Quiet rooms tell the clearest truth.',
      'Not every thought needs a microphone.',
      'Honesty sounds calm and grounded.',
      'Our silence holds each other safe.',
    ],
    group: [
      'We pause before we speak.',
      'We choose words that heal.',
      'We honor the truth in silence.',
      'We listen without rushing to fix.',
      'We speak clearly and kindly.',
      'May our words leave peace behind.',
    ],
  },
  {
    id: 'ritual-05',
    title: 'Freedom and Discipline – Steady Path',
    leader: [
      'Structure protects what freedom builds.',
      'Small daily choices shape a life.',
      'Boundaries make room for peace.',
      'We return gently when we drift.',
      'Consistency outlasts sudden bursts.',
      'One steady step is enough right now.',
    ],
    group: [
      'We welcome healthy rhythm.',
      'We honor our daily commitments.',
      'Our boundaries keep us clear.',
      'We begin again without shame.',
      'We trust the steady path.',
      'One faithful step at a time.',
    ],
  },
  {
    id: 'ritual-06',
    title: 'Forgiveness and Justice – Restored Ground',
    leader: [
      'Truth names the harm without hiding.',
      'Mercy refuses to trap us in the past.',
      'Accountability builds safer ground.',
      'Letting go frees the one who carries it.',
      'Repair begins with honest presence.',
      'We choose restoration over bitterness.',
    ],
    group: [
      'We speak the truth with care.',
      'We lay down heavy resentment.',
      'We own our part clearly.',
      'We choose freedom over anger.',
      'We walk toward honest repair.',
      'We rebuild on restored ground.',
    ],
  },
  {
    id: 'ritual-07',
    title: 'Faith and Doubt – Steady Horizon',
    leader: [
      'Questions do not cancel out hope.',
      'We can walk forward without every answer.',
      'Honest doubt deepens real trust.',
      'The horizon stays even behind the fog.',
      'Courage grows inside uncertainty.',
      'We keep our eyes on what lasts.',
    ],
    group: [
      'We bring our questions honestly.',
      'We take the next clear step.',
      'We trust even when skies are gray.',
      'The horizon remains steady.',
      'We move gently through the unknown.',
      'Hope anchors us today.',
    ],
  },
  {
    id: 'ritual-08',
    title: 'Hope and Despair – Rising Ashes',
    leader: [
      'We honor the weight of hard days.',
      'Tomorrow is not bound to yesterday.',
      'Small mercies break the longest night.',
      'Even winter prepares the roots.',
      'A new chapter can start mid-sentence.',
      'We hold hope open for one another.',
    ],
    group: [
      'We sit with sorrow honestly.',
      'We leave the door open for tomorrow.',
      'We notice the small mercies here.',
      'New roots are forming beneath us.',
      'We are not finished growing.',
      'Together we carry hope forward.',
    ],
  },
  {
    id: 'ritual-09',
    title: 'Presence and Absence – Empty Chair',
    leader: [
      'We notice who is here in this circle.',
      'We remember those who walked before us.',
      'Absence sharpens our gratitude.',
      'This exact moment is where life lives.',
      'Attention is the purest gift we offer.',
      'We arrive fully where our feet stand.',
    ],
    group: [
      'We are grateful for this circle.',
      'We hold absent friends gently.',
      'We cherish what is present now.',
      'We return to this breath.',
      'We offer our full attention.',
      'We are here, grounded and whole.',
    ],
  },
  {
    id: 'ritual-10',
    title: 'Order and Chaos – Dancing Pattern',
    leader: [
      'Control cannot quiet every storm.',
      'Within the tangle, rhythm still breathes.',
      'We sort what is ours to hold.',
      'We release what belongs to tomorrow.',
      'Flexibility keeps us from breaking.',
      'Peace finds us inside the motion.',
    ],
    group: [
      'We bend instead of breaking.',
      'We find calm inside the noise.',
      'We do what is ours today.',
      'We release what we cannot steer.',
      'We welcome adaptable grace.',
      'Steady hearts move through chaos.',
    ],
  },
  {
    id: 'ritual-11',
    title: 'Mercy and Truth – Gentle Blade',
    leader: [
      'Kindness without honesty grows hollow.',
      'Honesty without kindness cuts too deep.',
      'Truth removes what no longer serves.',
      'Mercy tends the wound as it heals.',
      'We hold both clarity and warmth.',
      'Self-compassion begins right here.',
    ],
    group: [
      'We speak clearly with warmth.',
      'We listen without defensiveness.',
      'We welcome healing honesty.',
      'We treat ourselves with mercy.',
      'We balance clarity and grace.',
      'We grow gentle and strong.',
    ],
  },
  {
    id: 'ritual-12',
    title: 'Exile and Homecoming – Returning Song',
    leader: [
      'Every wandering teaches the road back.',
      'You are never too far to return.',
      'Belonging starts with honest welcome.',
      'We lay down the mask at the door.',
      'A familiar song calls us home.',
      'There is always a seat prepared for you.',
    ],
    group: [
      'We remember the way home.',
      'We welcome each other back.',
      'We belong just as we are.',
      'We rest inside honest welcome.',
      'We sing the returning song.',
      'We are home, right here.',
    ],
  },
];

export function sanitizeAudioFilename(title: string, ext: 'wav' | 'mp3'): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `${cleaned || 'zenchorus-ritual'}.${ext}`;
}

function writeAscii(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i += 1) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Encodes an AudioBuffer into a compliant 16-bit PCM RIFF/WAVE Blob
 * (fixes the common data-chunk byte-length offset bug by setting byteLength - 44).
 */
export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk length
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true); // exact PCM payload length

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch += 1) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

/**
 * Encodes a stereo/mono AudioBuffer into 128 kbps CBR MP3 using the bundled ESM
 * @breezystack/lamejs encoder (zero external CDN scripts required).
 */
export function audioBufferToMp3Blob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const encoder = new Mp3Encoder(numChannels, sampleRate, 128);
  const blockSize = 1152;

  const toInt16 = (floats: Float32Array): Int16Array => {
    const out = new Int16Array(floats.length);
    for (let i = 0; i < floats.length; i += 1) {
      const s = Math.max(-1, Math.min(1, floats[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  };

  const left = toInt16(buffer.getChannelData(0));
  const right = numChannels > 1 ? toInt16(buffer.getChannelData(1)) : left;
  const chunks: BlobPart[] = [];

  for (let i = 0; i < left.length; i += blockSize) {
    const lChunk = left.subarray(i, i + blockSize);
    const rChunk = right.subarray(i, i + blockSize);
    const encoded =
      numChannels > 1 ? encoder.encodeBuffer(lChunk, rChunk) : encoder.encodeBuffer(lChunk);
    if (encoded.length > 0) {
      chunks.push(new Uint8Array(encoded));
    }
  }
  const flushed = encoder.flush();
  if (flushed.length > 0) {
    chunks.push(new Uint8Array(flushed));
  }

  return new Blob(chunks, { type: 'audio/mpeg' });
}

async function decodeEncodedAudio(bytes: ArrayBuffer, targetSampleRate: number): Promise<AudioBuffer> {
  // Always close temporary decode AudioContext to avoid leaking hardware contexts.
  const ctx = new AudioContext({ sampleRate: targetSampleRate });
  try {
    return await ctx.decodeAudioData(bytes.slice(0));
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function renderChorusMix(params: {
  leaderBytes: ArrayBuffer;
  groupBytes: ArrayBuffer;
  settings: ChorusSettings;
}): Promise<{
  wavBlob: Blob;
  mp3Blob: Blob;
  durationSeconds: number;
}> {
  const { leaderBytes, groupBytes, settings } = params;
  const sampleRate = 24000;

  const [leaderBuffer, groupBuffer] = await Promise.all([
    decodeEncodedAudio(leaderBytes, sampleRate),
    decodeEncodedAudio(groupBytes, sampleRate),
  ]);

  const leaderScale = Math.pow(2, -settings.leaderPitch / 1200);
  const groupScale = Math.pow(2, -settings.groupPitch / 1200);

  const leaderDuration = leaderBuffer.duration * leaderScale;
  const groupDuration = groupBuffer.duration * groupScale;
  const pauseDuration = Math.min(4.0, Math.max(0.2, settings.pauseSeconds));
  const groupStartTime = leaderDuration + pauseDuration;
  const groupEndTime = groupStartTime + groupDuration;

  const d1 = 0.01 + (settings.voiceVariation / 100) * 0.028; // 10..38 ms
  const d2 = 0.01 + (settings.voiceVariation / 100) * 0.07; // 10..80 ms
  const maxDelay = d2 * groupScale;
  const decayTail = Math.min(2.0, Math.max(0.1, settings.chorusDecay));
  const totalDuration = Math.max(1, groupEndTime + maxDelay + decayTail + 0.15);

  const offlineCtx = new OfflineAudioContext(
    2,
    Math.ceil(totalDuration * sampleRate),
    sampleRate
  );

  // Adaptive dynamics compressor mirroring acoustic density
  const chorusScale = settings.chorusIntensity / 100;
  const dryFactor = 1 - chorusScale;
  const compressor = offlineCtx.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.knee.value = 30;
  compressor.ratio.value = 8 + dryFactor * 10;
  compressor.attack.value = 0.005;
  compressor.release.value = 0.25 - dryFactor * 0.15;
  compressor.connect(offlineCtx.destination);

  // Leader voice (center dry)
  const leaderSource = offlineCtx.createBufferSource();
  leaderSource.buffer = leaderBuffer;
  leaderSource.detune.value = settings.leaderPitch;
  const leaderGain = offlineCtx.createGain();
  leaderGain.gain.value = 1.0;
  leaderSource.connect(leaderGain);
  leaderGain.connect(compressor);
  leaderSource.start(0);

  // Group Voice 1 — center dry anchor
  const v1 = offlineCtx.createBufferSource();
  v1.buffer = groupBuffer;
  v1.detune.value = settings.groupPitch;
  const g1 = offlineCtx.createGain();
  g1.gain.value = 1.0;
  v1.connect(g1);
  g1.connect(compressor);
  v1.start(groupStartTime);

  // Fixed envelope: hold stereo doubles steady throughout the full group utterance,
  // then smoothly decay AFTER groupEndTime across decayTail!
  const spreadScale = settings.stereoSpread / 100;
  const detuneSpread = 5 + settings.voiceVariation / 10; // ±5..15 cents
  const v2Start = groupStartTime + d1 * groupScale;
  const v3Start = groupStartTime + d2 * groupScale;
  const v2PeakGain = Math.pow(10, -4 / 20) * chorusScale; // ~ -4 dB
  const v3PeakGain = Math.pow(10, -5 / 20) * chorusScale; // ~ -5 dB
  const timeConstant = Math.max(0.05, decayTail / 3);

  // Group Voice 2 — left delayed & detuned double
  const v2 = offlineCtx.createBufferSource();
  v2.buffer = groupBuffer;
  v2.detune.value = settings.groupPitch + detuneSpread;
  const p2 = offlineCtx.createStereoPanner();
  p2.pan.value = -spreadScale;
  const g2 = offlineCtx.createGain();
  g2.gain.setValueAtTime(v2PeakGain, v2Start);
  g2.gain.setValueAtTime(v2PeakGain, v2Start + groupDuration);
  g2.gain.setTargetAtTime(0, v2Start + groupDuration, timeConstant);
  v2.connect(p2);
  p2.connect(g2);
  g2.connect(compressor);
  v2.start(v2Start);

  // Group Voice 3 — right delayed & detuned double
  const v3 = offlineCtx.createBufferSource();
  v3.buffer = groupBuffer;
  v3.detune.value = settings.groupPitch - detuneSpread;
  const p3 = offlineCtx.createStereoPanner();
  p3.pan.value = spreadScale;
  const g3 = offlineCtx.createGain();
  g3.gain.setValueAtTime(v3PeakGain, v3Start);
  g3.gain.setValueAtTime(v3PeakGain, v3Start + groupDuration);
  g3.gain.setTargetAtTime(0, v3Start + groupDuration, timeConstant);
  v3.connect(p3);
  p3.connect(g3);
  g3.connect(compressor);
  v3.start(v3Start);

  const rendered = await offlineCtx.startRendering();
  const wavBlob = audioBufferToWavBlob(rendered);
  const mp3Blob = audioBufferToMp3Blob(rendered);

  return {
    wavBlob,
    mp3Blob,
    durationSeconds: rendered.duration,
  };
}
