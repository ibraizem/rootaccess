export const youtubeRagContent = `
# GUIDE 4: VIDEO INTELLIGENCE (YOUTUBE RAG)
### Subtitle: Extract knowledge without downloading pixels.

## 1. Why is "Video RAG" hard?
Downloading a 1GB video file to extract 5KB of text is an ecological and economic aberration.
Tools like ffmpeg or whisper are too heavy to run in production for high-volume tasks.

**The RootAccess Approach:**
We intercept the metadata stream (subtitles, chapters, description) directly at the source. We never touch the binary video stream.

## 2. Use Case: "Chat with Video"
Want to allow your users to ask questions about a 2-hour video?

### Step 1: Fetch the Transcript

\\\`\\\`\\\`bash
curl -X POST https://rootaccess.io/v1/transcript \\
  -d '{
    "url": "https://youtube.com/watch?v=VIDEO_ID",
    "lang": "auto",
    "timestamps": true
  }'
\\\`\\\`\\\`

### Structured Output:

\\\`\\\`\\\`json
{
  "title": "Rust vs C++: The Final Battle",
  "segments": [
    { "start": "00:00:15", "text": "Memory safety is key..." },
    { "start": "00:00:45", "text": "Let's look at the borrow checker..." }
  ]
}
\\\`\\\`\\\`

### Step 2: The RAG Injection
Inject this JSON into your LLM with the prompt: *"Based on the provided timestamps, at what point is the Borrow Checker discussed?"*.
`;
