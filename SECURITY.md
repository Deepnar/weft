# Security

Fixes are made on `main`. Older versions are not maintained.

## Report a problem privately

Use [GitHub's private reporting](https://github.com/Deepnar/weft/security/advisories/new),
not a public issue. Say what is affected, how to repeat it and what someone could do with it. Leave
out real names and passwords. This is a one-person project, so an answer can take some days.

Especially useful: signing in without permission, a role seeing or changing what it should not,
unsafe file imports, and defaults that expose data.

## Running it safely

- `docker compose up` answers only to your own computer, and its demo passwords are public. Never put
  the demo in front of real data.
- With `ENV=production` the API refuses to start on a known or short `SECRET_KEY`.
- With `PUBLIC_DEMO=true` strangers can plan, publish and move lessons, and nothing else. Set it on
  any demo that is on the internet.
- Sign-in tokens are kept in the browser's local storage, a known trade-off (DD-049).
- [Hosting](documentation/hosting.md) lists what a public installation needs.
