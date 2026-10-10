export const youtubeApiContent = `
# YouTube API

The **YouTube API** is a convenience entry point on top of the [Transcript](/docs/transcript) endpoint, focused on YouTube URLs. Extracts transcripts, metadata, and comments. Supports auto-generated subtitles and user-provided captions.

Under the hood it calls \`POST /v1/transcript\` with the YouTube URL — same pricing, same behaviour. Use this page when you only deal with YouTube; use [Transcript](/docs/transcript) for any other video host.

## Quick start

\`\`\`bash
curl -X POST "https://rootaccess.io/v1/transcript" \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "video_url": "https://www.youtube.com/watch?v=kOedG3qA4Hk",
    "language": "en"
  }'
\`\`\`

\`\`\`python
import requests
r = requests.post(
    "https://rootaccess.io/v1/transcript",
    headers={"Authorization": "Bearer YOUR_TOKEN", "Content-Type": "application/json"},
    json={
        "video_url": "https://www.youtube.com/watch?v=kOedG3qA4Hk",
        "language": "en",
    },
)
print(r.json()["title"])
print(r.json()["transcript"])
\`\`\`

## Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| \`video_url\` | string | required | YouTube watch URL (\`/watch?v=\`, \`/shorts/\`, \`youtu.be/\`). |
| \`language\` | string | auto | ISO 639-1 code. \`auto\` selects the original audio language. |
| \`include_metadata\` | bool | true | Include title, channel, duration, view count. |
| \`include_comments\` | bool | false | Fetch top comments (slower; subject to YouTube quotas). |
| \`segment\` | bool | true | Return segmented transcript with timestamps. If \`false\`, returns a single string. |

## Features

- **No YouTube API key required**. Works with standard YouTube URLs.
- **Timestamps**: every transcript segment carries \`start\` (seconds).
- **Multi-language**: extracts captions in any available language; \`language\` lets you target a specific translation.
- **Auto + user-provided captions**: prefers user-provided when available, falls back to auto-generated.

## Response

\`\`\`json
{
  "title": "Rust in 100 Seconds",
  "channel": "Fireship",
  "duration_sec": 108,
  "view_count": 2_400_000,
  "language": "en",
  "transcript": [
    { "start": 0.0,  "text": "Rust is a multi-paradigm systems programming language..." },
    { "start": 5.2,  "text": "It was designed by Graydon Hoare at Mozilla..." }
  ],
  "comments": null,
  "latency_ms": 1_240
}
\`\`\`

## Pricing

**€0.0015 per video**, flat. Pricing is the same whether transcript is auto-generated or user-provided, whether you fetch comments or not. Failed extractions (no captions available, private video, age-restricted) are **not** billed.

## Use cases

- **Build a YouTube → RAG corpus**: chunk every video transcript and embed via [/v1/embed](/docs/embed).
- **Video summarisation**: chain with [/v1/answer](/docs/answer) and the transcript as a system prompt.
- **Searchable channel index**: combine with [Crawl](/docs/crawl) on the channel page to list videos, then transcript each.

## See also

- [Transcript](/docs/transcript) — the underlying endpoint, supports more video hosts.
- [Documents](/docs/documents) — for PDFs and Office files.
- Use case : [Video Intelligence](/docs/guides/youtube).
`;
