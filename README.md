# PavitraAI — AI Automation Agency Landing Page & Full CRM

Glassy, interactive **Cherry Cola • Lavender • Pista Green • Glacier Blue** landing page and full-fledged Admin CRM deployed on **Cloudflare Workers + Workers Static Assets + Cloudflare D1**.

## Architecture & Flow
1. **Glassmorphic Landing Page (`/`):** Interactive AI workflow simulator across Clinics, Gyms, Restaurants, CAs & Lawyers, ROI & Hours-Saved Calculator, Free Audit Capture, and top-right **Admin Login**.
2. **Admin CRM (`/dashboard`):** Protected via HMAC-SHA256 `HttpOnly` session cookies (`ADMIN_PASSWORD` + `AUTH_SECRET` via Wrangler Secrets).
   - **Lead Punch & Bulk Upload:** Manual punch or CSV/JSON bulk import with 1–10 scoring & tailored Hinglish openers.
   - **Direct Call → Post-Call Disposition & Meeting Card:** Click `Call`, then log call disposition, update CRM stage, set next follow-up date, and create a Meeting Card with 1-click **Add to Google Calendar**.
   - **Short Branded Proposal & Quotation (`/proposal/<id>`):** Itemized INR quotation + PDF download + client-facing acceptance page (no payment links or UPI).
   - **Operations & Integrations:** Day 1/3/7 Outreach Sequencer, Client Onboarding + n8n Workflow JSON downloads, CSV exports for Google Sheets, and Cloudflare Cron Triggers (`10:00 AM IST`, `8:00 PM IST`, `1st of Month`).

## Deployment
```bash
npm install
npx wrangler d1 create pavitra-ai-db
# Set database_id in wrangler.jsonc
npx wrangler types
npx wrangler d1 migrations apply pavitra-ai-db --remote
npx wrangler secret put AUTH_SECRET
npx wrangler secret put ADMIN_PASSWORD
npx wrangler deploy
```
