# calendar-email-bot

A simple Cloudflare Email Worker.

When you forward an email to this worker, it extracts any calendar events using an LLM and then replies with an
ICS file.

## Deployment

```shell
wrangler deploy
```
