# Security

Fixes are made on `main`. Older versions are not maintained.

## Report a problem privately

Use [GitHub's private reporting](https://github.com/Deepnar/weft/security/advisories/new),
not a public issue. Say what is affected, how to repeat it and what someone could do with it. Leave
out real names and passwords. This is a one-person project, so an answer can take some days.

Especially useful: signing in without permission, a role seeing or changing what it should not,
one college reaching another, unsafe file imports, and defaults that expose data.

## Running it safely

- `docker compose up` answers only to your own computer.
- With `ENV=production` the API refuses to start on a known or short `SECRET_KEY`.
- Colleges on one installation cannot see each other (DD-055). `SIGN_UP=closed` keeps new ones out.
- Where strangers can sign up, keep `EMAIL_ENABLED=false`: publishing would otherwise send mail to
  addresses they typed. Password emails work without it.
- `scripts/seed_demo.py` makes accounts with a published password. It is for development only.
- Sign-in tokens are kept in the browser's local storage, a known trade-off (DD-049).
- [Hosting](documentation/hosting.md) lists what a public installation needs.
