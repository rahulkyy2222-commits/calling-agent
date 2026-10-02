# Vapi.ai Integration Setup Guide

This guide explains how to integrate your AI Call Assistant dashboard with Vapi.ai for voice AI capabilities.

## Overview

Vapi.ai handles the voice AI phone system, while your dashboard monitors and manages the calls. The integration works through:

1. **Webhooks**: Vapi sends real-time call events to your dashboard
2. **REST API**: Your dashboard can fetch historical call data from Vapi
3. **Database**: All call data is stored in Supabase for querying

## Prerequisites

- A deployed AI Call Assistant dashboard (see DEPLOYMENT.md)
- A Vapi.ai account ([sign up here](https://vapi.ai))
- An AI assistant configured in Vapi

## Step 1: Get Your Vapi Credentials

### 1.1 Get Your Private API Key

1. Log in to your [Vapi dashboard](https://dashboard.vapi.ai)
2. Navigate to **Settings** → **API Keys**
3. Click **Create Private Key** or copy an existing one
4. **Important**: Keep this key secure! It provides full API access

### 1.2 Get Your Assistant ID (Optional but Recommended)

1. In Vapi dashboard, go to **Assistants**
2. Click on the assistant you want to use
3. Copy the **Assistant ID** from the URL or settings
4. This filters webhook events to only include calls from this specific assistant

### 1.3 Generate a Webhook Secret

Your webhook secret validates that incoming requests are genuinely from Vapi.

Generate a strong random secret:

```bash
# On Unix/Linux/Mac
openssl rand -hex 32

# Or use any password generator
# Should be at least 32 characters, alphanumeric
```

Example output: `a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6`

Keep this secret - you'll use it in both Vapi and your deployment.

## Step 2: Configure Environment Variables

Add these secret environment variables to your deployment platform (Vercel, Netlify, etc.):

```env
VAPI_PRIVATE_KEY=sk_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
VAPI_ASSISTANT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
VAPI_SERVER_SECRET=a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6
```

**How to add in Vercel:**

1. Go to your project → Settings → Environment Variables
2. Add each variable with its value
3. Make sure they're available for Production environment
4. Redeploy your project

**How to add in Netlify:**

1. Go to Site settings → Environment variables
2. Add each variable with its value
3. Trigger a new deployment

## Step 3: Configure Vapi Webhook

### 3.1 Find Your Webhook URL

Your webhook endpoint URL follows this pattern:

```
https://your-app-domain.com/api/public/vapi-webhook
```

Examples:

- Vercel: `https://your-project.vercel.app/api/public/vapi-webhook`
- Netlify: `https://your-site.netlify.app/api/public/vapi-webhook`
- Custom domain: `https://dashboard.yourdomain.com/api/public/vapi-webhook`

### 3.2 Set Webhook in Vapi Dashboard

1. Log in to [Vapi dashboard](https://dashboard.vapi.ai)
2. Go to **Account Settings** or **Assistant Settings**
3. Find the **Server URL** section
4. Enter your webhook URL: `https://your-app.vercel.app/api/public/vapi-webhook`
5. In the **Server Secret** field, paste the webhook secret you generated
6. Save the settings

### 3.3 Test the Webhook

1. Make a test call through your Vapi assistant
2. Check your dashboard - the call should appear automatically
3. If it doesn't appear, check:
   - Webhook URL is correct and accessible
   - Server secret matches in both Vapi and your env vars
   - Your deployment has the latest environment variables

## Step 4: Verify Integration

### 4.1 Test Vapi Connection

1. Log in to your dashboard as an admin
2. Navigate to **Settings**
3. Click **Test connection**
4. You should see:
   - ✅ "Connected" - Everything is working
   - ❌ "Vapi private key is not set" - Add `VAPI_PRIVATE_KEY` env var
   - ❌ "Vapi rejected the API key" - Check your API key is correct
   - ❌ "Assistant ID not found" - Check your `VAPI_ASSISTANT_ID`

### 4.2 Sync Existing Calls (Optional)

If you already have calls in Vapi before setting up the webhook:

1. Go to **Calls** page in your dashboard
2. Click **Sync Vapi calls** (admin only)
3. This imports all existing calls from Vapi
4. You can re-run this anytime to ensure data is in sync

### 4.3 Make a Test Call

1. Trigger a call through your Vapi assistant
   - Phone call: Call your Vapi phone number
   - Web call: Use Vapi Web SDK
2. The call should appear in your dashboard within seconds
3. Check that the following data appears:
   - Call status (in-progress → ended)
   - Duration
   - Cost
   - Recording (after call ends)
   - Transcript (after call ends)
   - AI summary (if configured in Vapi)

## Webhook Events

Your dashboard handles these Vapi webhook events:

| Event                 | Description             | Dashboard Updates                    |
| --------------------- | ----------------------- | ------------------------------------ |
| `status-update`       | Call status changed     | Updates call status                  |
| `conversation-update` | Live transcript updates | Updates transcript in real-time      |
| `end-of-call-report`  | Call completed          | Final call data, recording, analysis |
| `hang`                | Call ended unexpectedly | Updates call status                  |

The webhook handler automatically:

- Validates incoming requests
- Prevents duplicate events
- Merges partial updates intelligently
- Never overwrites complete data with incomplete updates

## Data Flow

```
┌─────────────┐
│ Phone Call  │
│  to Vapi    │
└──────┬──────┘
       │
       ↓
┌─────────────────┐
│  Vapi Processes │
│  Voice with AI  │
└──────┬──────────┘
       │ Sends webhook events
       ↓
┌──────────────────────┐
│  Your Dashboard      │
│  /api/vapi-webhook   │
└──────┬───────────────┘
       │ Validates & stores
       ↓
┌──────────────────────┐
│  Supabase Database   │
└──────┬───────────────┘
       │ Queries
       ↓
┌──────────────────────┐
│  Dashboard UI        │
│  (Real-time updates) │
└──────────────────────┘
```

## Troubleshooting

### Calls Not Appearing in Dashboard

**1. Check webhook is configured in Vapi**

- Verify Server URL is correct
- Ensure it uses HTTPS (not HTTP)
- Check Server Secret is set

**2. Verify environment variables**

```bash
# Check in your deployment platform
echo $VAPI_SERVER_SECRET
echo $VAPI_PRIVATE_KEY
```

**3. Test webhook manually**

```bash
# Send a test request
curl -X POST https://your-app.vercel.app/api/public/vapi-webhook \
  -H "x-vapi-secret: your-webhook-secret" \
  -H "Content-Type: application/json" \
  -d '{"message":{"type":"status-update","call":{"id":"test-123"}}}'

# Should return: {"ok":true}
```

**4. Check deployment logs**

- Vercel: Functions → Logs
- Netlify: Functions → Function logs
- Look for errors related to `/api/public/vapi-webhook`

### "Connection Error" in Settings

- Verify `VAPI_PRIVATE_KEY` environment variable is set
- Check the key starts with `sk_live_` or similar
- Try generating a new API key in Vapi dashboard
- Ensure your deployment can reach api.vapi.ai (check firewalls)

### "Unauthorized" Webhook Errors

- Webhook secret mismatch
- Check `VAPI_SERVER_SECRET` matches the secret in Vapi dashboard
- Redeploy after changing environment variables

### Recording Not Playing

- Check the call has ended (recordings available after call completes)
- Some browsers block audio autoplay
- Try the stereo recording URL if available
- Recording URLs may expire after a certain time

### Transcript Not Showing

- Transcripts appear after call ends
- Check your Vapi assistant has transcription enabled
- Some call types may not support transcription
- Very short calls may not have meaningful transcripts

## Advanced Configuration

### Multiple Assistants

To track calls from multiple assistants:

1. **Option A**: Separate dashboard per assistant
   - Each dashboard has different `VAPI_ASSISTANT_ID`
   - Different webhook endpoints

2. **Option B**: Single dashboard for all assistants
   - Set `VAPI_ASSISTANT_ID` to your primary assistant
   - Configure same webhook URL for all assistants in Vapi
   - All calls will be tracked regardless of assistant ID

### Custom Call Metadata

To track additional call data:

1. In Vapi, configure custom metadata on your assistant
2. Metadata is stored in `calls.raw_payload` JSON column
3. Query it in custom reports:
   ```sql
   SELECT raw_payload->'metadata'->>'customer_id' as customer_id
   FROM calls
   WHERE raw_payload->'metadata'->>'customer_id' IS NOT NULL
   ```

### Webhook Retry Logic

If your webhook endpoint is temporarily down:

- Vapi retries failed webhooks with exponential backoff
- Use "Sync Vapi calls" to fetch any missed calls
- The sync is idempotent - safe to run multiple times

## Security Best Practices

1. **Never commit secrets to git**
   - Use environment variables
   - Add `.env` to `.gitignore`

2. **Rotate secrets periodically**
   - Generate new webhook secret every 90 days
   - Update both Vapi and your deployment

3. **Use HTTPS only**
   - Webhook endpoint must use HTTPS
   - Never use HTTP for webhooks

4. **Monitor webhook logs**
   - Check for suspicious requests
   - Alert on unusual call volumes
   - Review failed webhook attempts

5. **Limit API key permissions**
   - Use separate keys for dev/staging/production
   - Rotate keys if compromised

## API Rate Limits

Vapi API limits:

- **Webhooks**: No specific limit (real-time events)
- **REST API**: ~100 requests/minute
- **Sync calls**: Fetches 100 calls per request
- **Pagination**: Use `createdAtLt` cursor for large datasets

If you hit rate limits:

- Add delays between sync operations (300ms default)
- Use webhooks primarily (more efficient)
- Only sync manually when necessary

## Support Resources

- **Vapi Documentation**: [docs.vapi.ai](https://docs.vapi.ai)
- **Vapi API Reference**: [docs.vapi.ai/api-reference](https://docs.vapi.ai/api-reference)
- **Vapi Discord**: Community support and discussions
- **Dashboard Issues**: Check deployment logs and database

## Next Steps

Once your Vapi integration is working:

1. **Customize your assistant** in Vapi dashboard:
   - Configure AI personality and voice
   - Set up function calling
   - Add custom actions

2. **Configure call analysis** in Vapi:
   - Enable AI summary generation
   - Set up structured data extraction
   - Configure success evaluation criteria

3. **Monitor costs** in your dashboard:
   - Track per-call costs
   - Set up budget alerts
   - Optimize assistant configuration

4. **Scale your system**:
   - Add more users with appropriate roles
   - Set up automated reporting
   - Integrate with other systems via Supabase webhooks
