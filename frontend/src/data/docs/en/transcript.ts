export const transcriptApiContent = `
# Transcript API

The **Transcript API** extracts a structured transcript from any video URL — YouTube watch URLs, Shorts, \`youtu.be\` short links — with timestamps and metadata. No YouTube Data API key required, no per-video quotas, no headless browser binary on your side.

## Quick start

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/transcript" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "video_url": "https://www.youtube.com/watch?v=kOedG3qA4Hk",
    "lang": "en"
  }'
\`\`\`

\`\`\`python
import requests

r = requests.post(
    "https://rootaccess.io/v1/transcript",
    headers={
        "Authorization": "Bearer YOUR_TOKEN",
        "Content-Type": "application/json",
    },
    json={
        "video_url": "https://www.youtube.com/watch?v=kOedG3qA4Hk",
        "lang": "en",
    },
)
print(r.json()["title"])
for seg in r.json()["transcript"]:
    print(f"[{seg['start']:>6.1f}s] {seg['text']}")
\`\`\`

\`\`\`javascript
const res = await fetch("https://rootaccess.io/v1/transcript", {
  method: "POST",
  headers: {
    "Authorization": "Bearer YOUR_TOKEN",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    video_url: "https://www.youtube.com/watch?v=kOedG3qA4Hk",
    lang: "en",
  }),
});
const { transcript } = await res.json();
\`\`\`

## Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| \`video_url\` | string | required | YouTube watch URL. Accepts \`/watch?v=\`, \`/shorts/\`, \`youtu.be/\`, and embedded \`?v=\` query strings. |
| \`lang\` | string | \`fr\` | ISO 639-1 code for the preferred caption track. Falls back gracefully if the language is missing (see below). |

## Caption track selection

The API picks the caption track via a priority chain:

1. **Requested language** — \`lang\` parameter, exact match on \`languageCode\`.
2. **French (\`fr\`)** — defaults if no \`lang\` is given.
3. **English (\`en\`)** — universal fallback.
4. **First available track** — typically the auto-generated (\`asr\`) one.

If no track exists at all (live-streams, age-restricted, private, music videos with disabled captions), the API returns \`404 Transcript unavailable\`.

## Response

\`\`\`json
{
  "video_id": "kOedG3qA4Hk",
  "video_url": "https://www.youtube.com/watch?v=kOedG3qA4Hk",
  "title": "Rust in 100 Seconds",
  "channel": "Fireship",
  "duration_sec": 108,
  "language": "en",
  "transcript": [
    { "start": 0.0, "text": "Rust is a multi-paradigm systems programming language..." },
    { "start": 5.2, "text": "It was designed by Graydon Hoare at Mozilla..." }
  ],
  "full_text": "Rust is a multi-paradigm systems programming language... It was designed by Graydon Hoare at Mozilla...",
  "segment_count": 42,
  "latency_ms": 1240
}
\`\`\`

The \`transcript\` array preserves caption timings. The \`full_text\` field is a flattened, whitespace-collapsed concatenation — convenient for direct LLM input (no chunking required).

## Use cases

- **Video → RAG corpus**: chunk every \`transcript[*].text\` and embed via [/v1/embed](/docs/embed). Each segment carries its own timestamp, so citations can deep-link back into the video.
- **Highlight extraction**: feed the \`full_text\` to [/v1/answer](/docs/answer) with a system prompt like *"Return the 5 most important quotes with their timestamps"*.
- **Summarisation**: chain with [Answer](/docs/answer) — \`full_text\` becomes the system context.
- **Translation**: pipe \`full_text\` into [Translate](/docs/translate) to internationalise video content.
- **Compliance review**: scan transcripts of brand-mention videos for banned terms or claims.

## Streaming pipeline (no SSE)

The endpoint is **blocking** — it returns one full payload. Median latency on a 10-minute video : 800 ms – 2 s, depending on whether captions are user-provided or auto-generated. There is no streaming variant — the underlying caption fetch is fast enough that SSE would not improve UX.

## Limits

- **Max video duration**: no hard cap on our side, but YouTube serves caption tracks in chunks; we concatenate transparently. 4-hour conference videos return in ~5 s.
- **Languages**: any language YouTube has captions for. The full list per video is published in YouTube's player metadata.
- **Auto-translation**: if you ask for \`lang: "ja"\` on an English-only video, you receive the English track (not a YouTube-translated one). To translate the transcript, chain with [/v1/translate](/docs/translate).
- **Failed extractions** (live streams without captions, age-restricted, members-only, captions disabled) return \`404\` and are **not billed**.

## Pricing

**€0.0015 per video**, flat. Same price regardless of duration or language. Failed extractions are not billed. There is no quota; volume scales with your tier RPM (see [Rate Limits](/docs/rate-limits)).

## See also

- [YouTube API](/docs/youtube) — convenience wrapper focused on YouTube URLs (same endpoint).
- [Documents](/docs/documents) — for PDFs and Office files.
- Use case : [Video Intelligence](/docs/guides/youtube).
`;
