# Running SearXNG locally (Web Research provider)

StudyGen AI's Web Research feature (`POST /api/ai/research`) searches the
web through [SearXNG](https://docs.searxng.org/), a free/open-source
metasearch engine. SearXNG needs no API key, no account, and no payment
card — this keeps StudyGen AI's ₹0-cost requirement intact.

The backend talks to SearXNG over plain HTTP using its JSON search API
(`GET /search?q=...&format=json`), configured via `SEARXNG_BASE_URL` in
`backend/.env` (defaults to `http://localhost:8080` if unset — see
`backend/.env.example`).

**Do not point `SEARXNG_BASE_URL` at a public SearXNG instance.** Most
public instances disable the JSON output format or impose their own rate
limits, and depending on one would make Web Research fragile in a way
this project doesn't control. Run your own instance locally instead —
it's free and takes one command.

## Quick start (Docker)

SearXNG ships an official Docker image. The simplest way to run it
locally for development is a single container with JSON output enabled:

```bash
docker run -d \
  --name studygen-searxng \
  -p 8080:8080 \
  -e "SEARXNG_BASE_URL=http://localhost:8080/" \
  -e "SEARXNG_SETTINGS_ROOT=/etc/searxng" \
  searxng/searxng:latest
```

By default, a fresh SearXNG instance has the `json` output format
disabled (it's disabled by default upstream for public-instance safety).
Enable it by editing the instance's `settings.yml`:

1. Copy the settings file out of the running container:
   ```bash
   docker cp studygen-searxng:/etc/searxng/settings.yml ./searxng-settings.yml
   ```
2. Open `searxng-settings.yml` and find the `search:` section's
   `formats:` list. Make sure `json` is included, e.g.:
   ```yaml
   search:
     formats:
       - html
       - json
   ```
3. Copy the edited file back and restart the container:
   ```bash
   docker cp ./searxng-settings.yml studygen-searxng:/etc/searxng/settings.yml
   docker restart studygen-searxng
   ```

Once running, verify JSON search works directly:

```bash
curl "http://localhost:8080/search?q=test&format=json"
```

You should get back a JSON object with a `results` array. If you instead
get an HTML page or a 403, the `json` format is still disabled — re-check
step 2.

## Docker Compose (optional)

If you'd rather manage SearXNG alongside other local dev services, a
minimal `docker-compose.yml` for just SearXNG looks like:

```yaml
services:
  searxng:
    image: searxng/searxng:latest
    ports:
      - "8080:8080"
    volumes:
      - ./searxng-settings.yml:/etc/searxng/settings.yml
    restart: unless-stopped
```

(Use the same edited `settings.yml` from the Quick Start section above,
with `json` added to `search.formats`.)

## Configuring StudyGen AI

In `backend/.env`:

```
SEARXNG_BASE_URL=http://localhost:8080
```

This is the default even if the variable is omitted, so a local SearXNG
instance on the default port needs no configuration at all — just start
the container and Web Research works.

## Notes

- Docker is only needed to run SearXNG itself for local development —
  the StudyGen AI backend continues to use its existing Node
  dependencies and does not require Docker to run.
- SearXNG is stateless from StudyGen AI's point of view: no results are
  persisted by either side. See `SPRINT_HISTORY.md`'s Sprint 8-16 entry
  for why Web Research turns are request-scoped.
- If SearXNG is unreachable (not running, wrong port, `json` format
  still disabled), `POST /api/ai/research` returns a clear error rather
  than a fabricated answer — see `web-search-service.js`.
