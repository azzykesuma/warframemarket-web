Warframe Market Companion web app built with Next.js.

## Environment

The app reads the backend URL from `NEXT_PUBLIC_API_BASE_URL`.

For local development, copy `.env.example` to `.env.local` and adjust the value if you want to use a local backend:

```bash
NEXT_PUBLIC_API_BASE_URL=http://localhost:8080
```

Production is configured for Vercel in `vercel.json`:

```bash
NEXT_PUBLIC_API_BASE_URL=https://wmarket-831633373785.europe-west1.run.app
```

## Getting Started

Install dependencies and run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `src/app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Checks

```bash
npm run lint
npm run build
```

## Deploy on Vercel

The app is ready for Vercel deployment.

Recommended flow:

1. Import this Git repository in Vercel.
2. Keep the default Next.js settings.
3. Confirm `NEXT_PUBLIC_API_BASE_URL` is set to `https://wmarket-831633373785.europe-west1.run.app`.
4. Deploy.

You can also deploy with the Vercel CLI:

```bash
npx vercel
npx vercel --prod
```
