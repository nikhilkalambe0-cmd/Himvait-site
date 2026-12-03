# Himvait website – Version 1.4  (Cloudflare Pages + Supabase, all on free plans)

Build command: (empty)     Build output directory: public
Links:  /retail   /dealer   /manage-himvait-k7q  (admin)

## Settings (Cloudflare > your project > Settings > Variables and Secrets)
Required   SUPABASE_URL, SUPABASE_SERVICE_KEY
Email alerts (recommended)   RESEND_API_KEY, NOTIFY_EMAIL     (MAIL_FROM optional)
Optional   TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID | CALLMEBOT_PHONE + CALLMEBOT_KEY | TURNSTILE_SECRET (+ site key in public/config.js) | RAZORPAY_KEY_ID + RAZORPAY_KEY_SECRET

## Database
Run update-v1.4.sql once in Supabase > SQL Editor (safe to run again).
Then run update-v1.10.sql once (variation-wise name / images / details).
