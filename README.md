# Findit — Supabase-connected version

## Included files
- `index.html` — original Findit layout with Supabase SDK and email/password admin form
- `style.css` — original design retained
- `config.js` — Supabase Project URL and browser-safe Publishable/anon key
- `app.js` — database, private image storage, admin operations, Realtime updates
- `supabase.sql` — SQL policies aligned to the original setup

## Important: expected existing Supabase resources
This package is aligned with the setup previously created in your project:
- Table: `public.reports`
- Admin table: `public.admins` with `user_id` referencing `auth.users(id)`
- Admin check function: `public.is_findit_admin()`
- Private Storage bucket: `lost-found-images`

Do not run this SQL if your current project has a different schema without reviewing it first. It does not create a replacement `lost_items` table.

## Setup
1. In Supabase Dashboard, open Project Settings → API Keys.
2. Copy the Project URL and the Publishable key (or legacy anon key).
3. Put them in `config.js`. Never use a `service_role` or secret key in browser code.
4. Open SQL Editor, ensure the query source is **Database** (not Logs), and run `supabase.sql`.
5. Upload `index.html`, `style.css`, `config.js`, and `app.js` to the root of your GitHub Pages repository.
6. Create admin accounts under Authentication → Users, then register each user's UUID in `public.admins`.
7. Sign in through the Admin button using the email/password of a registered admin.

## Behavior
- Visitors do not need accounts to submit lost/found reports.
- New reports are saved as `pending` and are not shown publicly.
- Admins can approve, reject, mark returned, and delete reports.
- Public visitors see only `approved` and `returned` reports.
- Photos are uploaded to the existing private `lost-found-images` bucket.
- Realtime refresh is enabled; a 60-second polling fallback is also included.

## Security and operational notes
- The browser key is intended to be public; database/storage RLS is the security boundary.
- Do not publish `service_role` or secret keys.
- Anonymous public submissions can be abused. This build does not include a server-verified CAPTCHA or robust IP-based rate limiting. Before school-wide production, add a server-side Edge Function / CAPTCHA verification and agree on moderation/privacy procedures with school staff.
- Do not upload student IDs, identity documents, payment cards, or images revealing sensitive personal information.
- Signed image URLs expire after 30 minutes and are regenerated when the page reloads.
- Test anonymous submission, admin login, approval, rejection, image display, deletion, and a second device before announcing the site.
