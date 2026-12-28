# Put a public demo online for free

Two services, no card needed for either: **Neon** holds the database, **Vercel** runs the API and the
web app. Limits below were read in December 2026. Use demo data only: the demo passwords are public, and
`PUBLIC_DEMO` keeps one visitor from spoiling it for the next.

| Service | Free plan | What happens when idle |
|---|---|---|
| [Neon](https://neon.com) | 1 GB, 100 compute hours a month | sleeps after 5 minutes, wakes in under a second |
| [Vercel Hobby](https://vercel.com) | personal, non-commercial; a request may take 300 seconds | the first request afterwards is slower |

## 1. Database

1. Sign in to <https://neon.com> with GitHub. Create a project called `weft`, region **AWS US East 1
   (N. Virginia)**, which is where Vercel runs functions unless told otherwise.
2. Press **Connect**, switch **Connection pooling** off, and note host, database, user and password.
3. On your computer, in this repository, create the tables and the demo college:

   ```bash
   export DB_HOST=ep-….aws.neon.tech DB_PORT=5432 DB_NAME=neondb DB_USER=neondb_owner PGSSLMODE=require
   read -rs "DB_PASSWORD?Neon password: " && export DB_PASSWORD   # zsh; in bash: read -rsp "Neon password: " DB_PASSWORD
   uv run alembic upgrade head
   uv run python -m scripts.seed_demo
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
  | `PUBLIC_DEMO` | `true`: strangers may plan, publish and move lessons, not touch accounts or college data |
  | `REDIS_ENABLED`, `EMAIL_ENABLED` | `false` |
  | `CORS_ORIGINS` | `https://weft.vercel.app`, corrected in step 4 |

Deploy, then open `https://<its address>/health`. It should answer `ok`.

## 3. Web app

Import the same repository a second time.

- **Project name** `weft`, **Root directory** `frontend`.
- **Environment variables:** `NEXT_PUBLIC_API_URL` = the address of the API, without a slash at the
  end; `NEXT_PUBLIC_DEMO` = `true`.

## 4. Join them

In the `weft-api` project, set `CORS_ORIGINS` to the address the web app got, without a slash at the
end, and redeploy. Open the web app and choose **Administrator**.

From then on, every push to `main` puts the new version online. A change to the database is the
exception: run `uv run alembic upgrade head` with the Neon values first.

To put the demo back as it was, run `uv run python -m scripts.seed_demo --reset` with the Neon values.

## For a real college

Use the containers on a server of your own, behind HTTPS: `DEMO=false`, your own `SECRET_KEY` and
`POSTGRES_PASSWORD`, `ENV=production`, `SHOW_DOCS=false`, backups of the database, and `CORS_ORIGINS` and
`NEXT_PUBLIC_API_URL` set to the real addresses. Set `FORWARDED_ALLOW_IPS` to the proxy's address, so
the sign-in limit counts visitors and not the proxy.
