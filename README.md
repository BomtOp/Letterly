# letterly.

Every document. Effortlessly.

A private writing desk for one college: letters, permissions, circulars, certificates and event reports, on the official letterhead, as PDF or Word. The administrator adds the people at the college. If a Super Admin turns it on, anyone else can join with Google as a member: they can use the college header, every club's logo and the shared templates, and they see only their own letters. A Super Admin can open and download everyone's letters, drafts included, but not change them; people are told so in the app, and nobody's drafts open up until they have been.

## Let people join with Google

1. In [Google Cloud](https://console.cloud.google.com/auth/overview), set up the Google Auth Platform with an External audience, and publish the app.
2. Create a client of the type Web application. Its origin is your site's address, and its redirect address is `https://<your project>.supabase.co/auth/v1/callback`.
3. In Supabase, open Authentication, Sign In / Providers, Google, and paste the client ID and secret.
4. Under Authentication, URL Configuration, set the Site URL to your site's address and add `https://<your site>/**` to the redirect list.
5. In letterly, open Settings, People, and turn on "Anyone can join".

To let people join with an email and password too, connect a mailbox under Authentication, Emails, SMTP Settings, keep "Confirm email" on, and turn on "Also with an email and password" in Settings, People. Supabase's own mailbox only writes to your project's team.

The Google button appears on the sign-in page within a minute of step 3.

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
- **Certificates for an event.** Open an event and choose "Make certificates". Use letterly's design, or add your own as a PDF or picture and drag the name to its place, then paste the names or add an Excel file. Each certificate has a code that anyone can check at `/certificate`. Staff can give them, and a club's head can for that club's events.
- **Attendance.** Open an event, "Take attendance", and put the code on the projector. It changes every ten seconds. Students sign in on their own phones without an account, and the list becomes the headcount, the certificates and the on-duty letter. A quick friend can still pass a code on, so look the list over.
- **Calendar.** Events, "Calendar" shows what every club has planned, and an event warns you when its place is already taken. People who joined by themselves see only their own events. Each event can be kept off it.
- **Next year's head.** A Super Admin hands a club over under Settings, People. Its events move with their attendance, certificates and designs; letters stay with whoever wrote them.
- **Things to play with.** The drawing beside each page's name does one trick when you press it, and puts a sticker in the book under Play. The paper plane game there gives everybody the same five throws each day. Stickers and scores stay in the browser. "Doodles and games" under Your details turns all of it off, and it keeps still for people who ask their device for less motion.
- **Yearly record.** Under an event's Afterwards, note who came and what was spent. Events, "Yearly record" puts a club's whole year in one PDF.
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

`SUPABASE_SECRET_KEY`, `GEMINI_API_KEY` and `OPENAI_API_KEY` are read when the app runs, and must never be build arguments. AI help needs one of the last two; a free Gemini key is enough.

`MAIL_USER` and `MAIL_PASSWORD` (a Gmail app password) switch on emails about approvals. `AI_SECOND_KEY` adds a second free AI service for when Google's is busy: letters are then sent to that company too, and every page that mentions the AI says so. Links for a forgotten password go through the mailbox connected in Supabase. Everything else works without it. New database changes go up with `npx supabase db push`.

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
