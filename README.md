# Himvait website – Version 1.2  (Cloudflare Pages + Supabase)

Build command: (empty)     Build output directory: public
Links:  /retail   /dealer   /manage-himvait-k7q  (admin)

## Settings (Cloudflare > your project > Settings > Variables and Secrets)
Required
  SUPABASE_URL           your Supabase Project URL
  SUPABASE_SERVICE_KEY   your Supabase Secret key (keep it secret)
Optional – alerts to the owner
  CALLMEBOT_PHONE, CALLMEBOT_KEY    WhatsApp alerts (free CallMeBot service, personal use)
  RESEND_API_KEY, NOTIFY_EMAIL      email alerts (resend.com free plan)   MAIL_FROM (optional)
Optional – online payment (Retail customers only)
  RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET

## Database
Run update-v1.2.sql once in Supabase > SQL Editor (it is safe to run again).

## Folders
public/retail, public/dealer      customer catalogues (same code, different price list)
public/manage-himvait-k7q         admin panel
public/logo.png                   logo (transparent PNG)
functions/api/*                   server code
