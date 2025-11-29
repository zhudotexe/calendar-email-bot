# calendar-email-bot

A simple Cloudflare Email Worker.

When you forward an email to this worker, it extracts any calendar events using an LLM and then replies with an
ICS file.

## Setup

Create a file `src/allowlist.ts` with the list of allowed email addresses:

```typescript
export const ALLOWLIST = [
	'your-email@example.com'
];

```

## Deployment

```shell
wrangler deploy
```
