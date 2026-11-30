# BEYOND THE STARS

An online class celebration for the St. Joseph University in Tanzania 19th Graduation Ceremony, 11 December 2026. Graduates can share a portrait and personal note for review, and classmates can browse profiles and leave congratulations.

## Run locally

```bash
npm install
npm run dev
```

Create a `.env.local` file when connecting Supabase:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```

## Supabase setup

1. Create a Supabase project.
2. Run `supabase/migrations/20261128_beyond_the_stars.sql` in the SQL editor.
3. Enable Supabase Authentication and create administrator users.
4. Insert matching administrator records into `public.administrators` with their authenticated `auth.users.id` and role.
5. Keep the anon key public and never place a service-role key in frontend environment variables.

The migration creates graduate, memory, congratulations, and administrator tables; approval and public-read RLS policies; storage policies; indexes; and the `graduation-media` storage bucket.

## Production build

```bash
npm run build
npm run preview
```

The Vite app can be deployed directly to Vercel. Configure the Supabase environment variables in the Vercel project settings.

## Add graduate names

The shared Drive portraits are stored in `public/graduates/` and seeded in `src/data.ts`. The exact student identities were not included in the folder filenames, so names remain intentionally unassigned.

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
- Moderated congratulations interface
- Supabase-ready graduate submissions and administration

For production, approve submissions in Supabase or add the protected admin moderation UI. Public insert policies intentionally keep new records pending.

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
