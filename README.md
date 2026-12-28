# letterly.

Every document. Effortlessly.

A private writing desk for one college: letters, permissions, circulars, certificates and event reports, on the official letterhead, as PDF or Word. It is built for a small group. Nobody can sign up; the administrator adds each person.

## Run it on your computer

You need Node 22, Docker and Chrome or Chromium.

```sh
npm install
npx supabase start          # a local database, sign-in and storage
npx supabase status         # shows the local URL and keys
cp .env.example .env.local  # paste them here
npm run demo                # optional: a made-up college to click around in
npm run dev
```

Open http://localhost:3000/setup. The first account becomes the Super Admin, and the page closes for good after that. With the demo college loaded, sign in as `admin@greenfield.example` with `demo-password-1` instead. The demo refuses to run against a hosted database.

## Set it up for your college

1. **Settings, College**: name, address and how reference numbers look.
2. **Settings, Units**: departments and clubs.
3. **Brand**: upload the letterhead banner and each logo. They go into every letter by themselves.
4. **Directory**: the people letters are addressed to and signed by.
5. **Settings, People**: add each member. They get a starting password, shown once, to pass on.
6. **Settings, Approval**: who reviews what. If a reviewer has no account yet, the letter is downloaded and signed by hand.

None of this is in the code. Names, logos and signatures live only in your database.

## Easy to miss

- **One for each person.** In a certificate, or any template with blanks, choose "Make one for each person" and paste names from Excel. The PDF holds a copy for every row, up to 100. The list is approved with the document.
- **Student lists.** Rows pasted from a spreadsheet into a letter or a long answer become a table.
- **Signed on paper.** Add a scan or photo under History. It stays with the letter, and Documents can show only the signed ones.
- **Share.** On devices that can share files, "Share the PDF" sends it to WhatsApp, Mail and the like.

## Put it online

**Free, on Vercel.** Import this repository at https://vercel.com/new and add the variables from `.env.example`. `NEXT_PUBLIC_SITE_URL` and `CHROMIUM_PATH` can be left out. Vercel's free plan is for personal, non-commercial use. A free Supabase project pauses after about a week without use; open its dashboard and resume it.

**Or anywhere that runs Docker**, with at least 1 GB of memory.

```sh
docker build -t letterly \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=... \
  --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=... \
  --build-arg NEXT_PUBLIC_SITE_URL=https://... .
docker run -p 3000:3000 --env-file .env.production letterly
```

`SUPABASE_SECRET_KEY` and `OPENAI_API_KEY` are read when the app runs, and must never be build arguments. Without an OpenAI key everything works except the AI writer. New database changes go up with `npx supabase db push`.

**Finish /setup before you share the address.** Until the first account exists, whoever opens that page becomes the Super Admin.

## Where things are

| Folder | What it does |
| --- | --- |
| `src/engine` | One description of a page, drawn the same way in the editor, the PDF and Word |
| `src/app`, `src/components` | Screens |
| `src/lib/actions` | Every write, checked on the server |
| `supabase/migrations` | Tables, and the rules for who may see and do what |
| `supabase/templates.ts` | The 24 starting templates. `npm run templates` turns them into the library migration |

## Check it

```sh
npm run check   # types and lint
npm test        # page engine, PDF, Word, and access rules (needs the local database)
```

The access tests create and remove their own rows, and skip themselves unless the database is local.
