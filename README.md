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
2. Run every SQL migration in `supabase/migrations/` in timestamp order in the SQL editor. The final migration adds registration numbers and seeds the 97 existing graduate profiles and 27 bundled class memories.
3. Enable Supabase Authentication and create administrator users.
4. Insert matching administrator records into `public.administrators` with their authenticated `auth.users.id` and role.
5. Use the publishable key in the frontend and never place a secret or `service_role` key in frontend environment variables.

The migrations create graduate, memory, congratulations, and administrator tables; RLS policies; storage policies; indexes; and the `graduation-media` storage bucket. New public profiles, memories, and congratulations are published immediately. The seed migration can be re-run without duplicating the seeded profiles or bundled memory paths. Existing unrelated rows are preserved, and existing rows that are still pending are not automatically changed.

## Production build

```bash
npm run build
npm run preview
```

The Vite app can be deployed directly to Vercel. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the Vercel project settings as environment variables. These values are public to site visitors; never configure a Supabase secret or `service_role` key for the client build.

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
