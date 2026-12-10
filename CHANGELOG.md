# Changelog

## v1.11
Fixed: login / create account / forgot password boxes were not visible (class name clash with the falling-leaf effect from v1.9). Only public/retail and public/dealer index.html changed.

## v1.10
Each variation can have its own name, images, description, features, benefits, uses, specifications and video (admin: Products > Variations > "Details"). The product page switches gallery, title, description and details when a variation is chosen; anything left blank falls back to the main product. NEW SQL: update-v1.10.sql (run once in Supabase). Files changed: update-v1.10.sql, functions/api/catalogue.js, public/retail, public/dealer, public/manage-himvait-k7q.

## v1.9
Offer strip on home (edit offers in public/config.js), Recently viewed (home + product page), green "Order on WhatsApp" button (product page sends product name, variation, price and link), golden shine on the Himvait name, soft glow on the HV emblem, small leaf falls from the logo every few seconds. Files changed: public/config.js, public/retail/index.html, public/dealer/index.html.

## v1.8
Logo: the two "i" letters were invisible (fixed), leaves grow in on load and keep swaying (also when the phone has reduce-motion on), brand is bigger, tagline visible on mobile; header icons (wishlist / login / cart) are compact circles with count badges. Only public/retail and public/dealer index.html changed.

## v1.7
Home page products show 2 per row on mobile (Meesho style). Only public/retail and public/dealer index.html changed.

## v1.6
Product opens as a full page (no popup): swipe gallery with zoom, price / discount, variation chips, sticky Add to Cart + Buy Now bar on mobile, Share button (phone share sheet or copy link) + WhatsApp, delivery check, description / reviews, then "Similar products" and "More to explore" grids. Browser Back works. Banner heading now sits in a dark box so it is readable on any image. Fixed product cards overflowing on narrow screens. Only public/retail and public/dealer index.html changed.

## v1.5
Banner shows the full image (no cropping) on mobile and desktop; compact header (Wishlist / Login / Cart in one row, search below on mobile); removed the trust strip; categories are now a swipe slider with arrows and gentle auto-slide. Only public/retail and public/dealer index.html changed.

## v1.4
Colourful animated catalogue (hero, rainbow banner, gradient cards, confetti, wishlist, "Surprise me").
Return rules: 36 hours, "unused and in original packing" confirmation, photo or video proof for damaged / wrong products, who pays return shipping (set by admin), dealers get replacement only for damaged / wrong products, cancellation until shipped.
Store credit wallet (refund as credit, used automatically at checkout), coupons, minimum order value, COD limit, dealer discount %, quote request, notify-me for out-of-stock products.
Policy pages can show different text to Retail and Dealer ([[RETAIL]] / [[DEALER]] markers).
Files changed vs v1.3: functions/ (order, return, cancel, contact, account, catalogue, _lib, new coupon), public/*, update-v1.4.sql.

## v1.3  Returns, cancellation, contact, tracking, reports.   ## v1.2  MOQ, quantity prices, PDF, bulk upload, invoice, Razorpay.   ## v1.1  Login, cart, orders.   ## v1.0  Catalogues + admin.

## Planned next
Dealer account statement (khata), staff logins, wishlist sync across devices.
