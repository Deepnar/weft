# Put Weft online for free

Two services, no card needed for either: **Neon** holds the database, **Vercel** runs the API and the web
app. Limits below were read in December 2026. A third, for password emails, is optional.

| Service | Free plan | What happens when idle |
|---|---|---|
| [Neon](https://neon.com) | 1 GB for each project, 100 compute hours a month | sleeps after 5 minutes, wakes in under a second |
| [Vercel Hobby](https://vercel.com) | personal, non-commercial; a request may take 300 seconds | the first request afterwards is slower |
| [Brevo](https://www.brevo.com/free-smtp-server) (optional) | 300 emails a day | |

## 1. Database

1. Sign in to <https://neon.com> with GitHub. Create a project called `weft`, region **AWS US East 1
   (N. Virginia)**, which is where Vercel runs functions unless told otherwise.
2. Press **Connect**, switch **Connection pooling** off, and note host, database, user and password.
3. On your computer, in this repository, create the tables:

   ```bash
   export DB_HOST=ep-….aws.neon.tech DB_PORT=5432 DB_NAME=neondb DB_USER=neondb_owner PGSSLMODE=require
   read -rs "DB_PASSWORD?Neon password: " && export DB_PASSWORD   # zsh; in bash: read -rsp "Neon password: " DB_PASSWORD
   uv run alembic upgrade head
   ```

   Close that terminal afterwards, so later commands do not reach the online database.

## 2. API

On <https://vercel.com/new>, import the repository.

- **Project name** `weft-api`, **Root directory** left as it is (the repository itself).
- **Environment variables:**

  | Name | Value |
  |---|---|
  | `DB_HOST` | the Neon host with `-pooler` after its first part: `ep-…-pooler.….aws.neon.tech` |
  | `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | as above |
  | `PGSSLMODE` | `require` |
  | `SECRET_KEY` | the output of `openssl rand -hex 32` |
  | `ENV` | `production` |
  | `SHOW_DOCS`, `REDIS_ENABLED`, `EMAIL_ENABLED` | `false` |
  | `SIGN_UP` | `open`, or `closed` once your own college exists |
  | `PLANS_PER_DAY` | `30`: plans one college may make a day |
  | `MAX_RECORDS` | `2000`: records of each kind one college may have |
  | `CORS_ORIGINS`, `WEB_URL` | `https://weft.vercel.app`, corrected in step 4 |

Deploy, then open `https://<its address>/health`. It should answer `ok`.

## 3. Web app

Import the same repository a second time, as project `weft` with **Root directory** `frontend`. Its own
`frontend/vercel.json` keeps Vercel from building it with the settings of the API.

| Name | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | the address of the API, without a slash at the end |
| `NEXT_PUBLIC_SITE_URL` | the address of this site, corrected in step 4 |
| `NEXT_PUBLIC_OPERATOR` | who runs the site. The privacy page and the terms name them |
| `NEXT_PUBLIC_CONTACT_EMAIL` | an address you are willing to publish. Empty: people are sent to GitHub |
| `NEXT_PUBLIC_HOSTS` | `Vercel and Neon, in the United States` |
| `NEXT_PUBLIC_MAILER` | `Brevo, in France`, if you set up emails |
| `NEXT_PUBLIC_GOOGLE_VERIFICATION` | see "Being found" |

## 4. Join them

1. In `weft-api`, set `CORS_ORIGINS` and `WEB_URL` to the address the web app got, without a slash at
   the end. In `weft`, set `NEXT_PUBLIC_SITE_URL` to the same. Redeploy both.
2. Open the site, create a college with the example, plan it and publish.
3. Read the privacy page and the terms as they now appear. They are written for this software but **no
   lawyer has checked them**. If real colleges sign up, have that done.

From then on, every push to `main` puts the new version online. A change to the database is the
exception: run `uv run alembic upgrade head` with the Neon values first.

## Forgotten passwords

They need a mail server. With a Brevo account, create an SMTP key, confirm a sender address, and add to
`weft-api`: `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_USER` and `SMTP_PASSWORD` from
Brevo, `SMTP_FROM` the sender. Leave `EMAIL_ENABLED=false`: with it, publishing sends mail to addresses
that strangers typed. Without a mail server the site says so, and an administrator sets new passwords.

Brevo replaces a Gmail sender with an address ending in `brevosend.com`; only a domain of your own avoids
that. It also counts opened messages and clicks, which `NEXT_PUBLIC_MAILER` discloses on the privacy page.

## Being found

The site has a sitemap, a preview picture, a description for each page and data for search engines. Google
still has to hear of it: in [Search Console](https://search.google.com/search-console) add the address as
a *URL prefix*, choose *HTML tag*, and put the code from its `content="…"` into
`NEXT_PUBLIC_GOOGLE_VERIFICATION`. Redeploy, press *Verify* and submit `sitemap.xml`. Being listed takes
days to weeks. Bing Webmaster Tools can import the site from there.

On GitHub, `assets/social-preview.png` is the picture for shared links: repository *Settings*, *General*,
*Social preview*.

## Backups

Neon's free plan can only go back 6 hours. For a copy of your own, with the values of step 1:
`PGPASSWORD=$DB_PASSWORD pg_dump -h $DB_HOST -U $DB_USER $DB_NAME > weft.sql`. The privacy page says
copies are gone within 30 days, so delete old ones.

## On your own server

Use the containers behind HTTPS, with your own `SECRET_KEY` and `POSTGRES_PASSWORD`, `ENV=production`,
`SHOW_DOCS=false` and backups of the database. The web app must be built with your addresses, because
they become part of its pages: give the `NEXT_PUBLIC_*` values above as build arguments, and set
`CORS_ORIGINS` and `WEB_URL` to match. Set `FORWARDED_ALLOW_IPS` to the proxy's address, so the sign-in
limit counts visitors and not the proxy.
