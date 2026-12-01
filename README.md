# BEYOND THE STARS

An online class celebration for the St. Joseph University in Tanzania 19th Graduation Ceremony, 11 December 2026. Graduates can publish a portrait and personal note, and classmates can add photos and captions to the public memories album or share congratulations.

## Run locally

```bash
npm install
npm run dev
```

Copy `.env.example` to `.env.local` and add your Supabase project values:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Vite embeds every `VITE_` variable in browser code. The Supabase publishable key is designed for public clients; database access must be protected by Row Level Security. Never add a Supabase secret or `service_role` key to this file or any `VITE_` variable. Keep server-only secrets in a private backend environment.

## Supabase setup

1. Create a Supabase project.
2. Run every SQL migration in `supabase/migrations/` in timestamp order. The seed migration adds registration numbers and the existing class directory; the security migration adds authenticated ownership, consent, roles, reporting, audit logs, event settings, rate limits, and RLS. The final migration creates or repairs the public `graduation-media` photo bucket.
3. Enable Supabase email/password authentication and require email confirmation. Configure production SMTP so verification and password-recovery links reach the private recovery email used at signup.
4. Link the Supabase CLI to the same project used by the frontend, then deploy the username sign-in service from the repository root:

   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase functions deploy username-auth
   npx supabase secrets set APP_ORIGIN=https://your-production-site.example
   ```

   Set `APP_ORIGIN` to the exact production site origin. Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions; never add the service-role key to frontend environment variables.
5. Bootstrap the first owner in the Supabase SQL editor using the Auth user's UUID and chosen username. This must be done out of band; there is deliberately no public owner-creation route:

   ```sql
   insert into public.auth_usernames (user_id, username)
   values ('AUTH_USER_UUID', 'ownername');

   insert into public.user_roles (user_id, role)
   values ('AUTH_USER_UUID', 'owner');
   ```

   Existing administrator accounts migrated from `public.administrators` keep their owner/moderator role, but also need a unique row in `public.auth_usernames` before they can use username sign-in. Graduate and moderator accounts created through the site are added automatically.
6. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the frontend host's build settings (for example, Vercel Project Settings → Environment Variables), then trigger a fresh deployment. Vite reads these values when it builds the site; setting them only in a local `.env.local` file does not configure the hosted site. Both are public browser values; never configure a Supabase secret or `service_role` key in a `VITE_` variable.

Every new graduate profile is published immediately after an authenticated account submits a valid photo, profile details, and explicit public-photo consent. Graduates can edit only their own profile and replace their own photo. Memories and congratulations also require a signed-in account; no graduate receives moderator access automatically. The owner manages moderator access and event settings, while moderators manage profiles, reports, memories, congratulations, and featured wall selections. Removed content is recoverable and moderation changes are audit-logged.

The username-auth Edge Function rate-limits sign-up, sign-in, and password recovery by hashed request IP and username. Profile, report, memory, and congratulations submissions are also rate-limited per account in Postgres. Photo files are decoded and recompressed in the browser, and Supabase Storage restricts MIME types, size, paths, and ownership. A graduate cannot self-assign moderator or owner privileges; role records are private and role-management RPCs require an owner.

The seed migration can be re-run without duplicating seeded profiles or bundled memory paths. Existing rows are preserved. Previously pending profiles are not automatically published: those records predate the explicit consent field, so obtain consent or have a moderator handle them before making them public.

## Production build

```bash
npm run build
npm run preview
```

The Vite app can be deployed directly to Vercel. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the Vercel project settings as environment variables. These values are public to site visitors; never configure a Supabase secret or `service_role` key for the client build. Configure Supabase Auth's allowed redirect URLs for the exact deployed origin and `/create` recovery/verification callback.

## Add graduate names

The shared Drive portraits are stored in `public/graduates/` and the class directory is maintained in `src/data.ts` and seeded into Supabase by the final SQL migration.

Replace `full_name`, `slug`, and `personal_message` for each matching `registration_number` in `src/data.ts`. Example:

```ts
{ id: '1', full_name: 'Jane M. Student', slug: 'jane-m-student', registration_number: '23171356001', ... }
```

Do not reuse a placeholder name from another person. Verify the registration number against the official graduation list before publishing.

The site includes:

- Warm portrait previews for graduate profiles
- Upload validation and client-side image compression
- Live timezone-aware countdown
- Graduate gallery and individual profile pages
- Memories timeline
- Public congratulations and memories interfaces
- Supabase-backed graduate profiles, class memories, congratulations, and photo uploads

User-submitted names, messages, captions, and photos are public as soon as they are submitted. The app validates and compresses images and limits uploads to 5 MB; keep RLS and the restricted Storage path policy enabled.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
# Gradue
