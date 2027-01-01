// Voix réaliste via ElevenLabs. Variables : ELEVENLABS_API_KEY (obligatoire), ELEVENLABS_VOICE_ID (optionnelle).
export const pret = () => !!process.env.ELEVENLABS_API_KEY;
export async function dire(text, demandee) {
  const FALLBACK = process.env.ELEVENLABS_FALLBACK_VOICE_ID || 'JBFqnCBsd6RMkjVDRZzb';
  const primary = demandee || process.env.ELEVENLABS_VOICE_ID || FALLBACK;
  const call = (voice) => fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: process.env.ELEVENLABS_MODEL || 'eleven_flash_v2_5', language_code: 'fr', voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true } })
  });
  let r = await call(primary), used = primary;
  if (!r.ok && primary !== FALLBACK && [401, 402, 403, 404].includes(r.status)) { r = await call(FALLBACK); used = FALLBACK; }
  if (!r.ok) return { ok: false, statut: r.status === 429 ? 429 : 502, error: (await r.text()).slice(0, 300) };
  return { ok: true, used, son: Buffer.from(await r.arrayBuffer()) };
}
