# Medusa extensions registry

Source-of-truth listing for extensions published to the Medusa extension catalog (served by [medusa-hub](https://github.com/denker-systems/medusa-hub) via Netlify Edge + Supabase).

## Layout

- `extensions.toml` — index of extension ids, source path inside [medusa-ide](https://github.com/denker-systems/medusa-ide), and version.
- `.github/workflows/publish.yml` — builds packages with `zed-extension` from medusa-ide, uploads tarballs to Supabase Storage, upserts catalog rows.

## Adding an extension

1. Ensure the extension exists under `extensions/<id>/` in **medusa-ide** (or your fork).
2. Add a block to `extensions.toml`:

```toml
[my-extension]
source = "extensions/my-extension"
version = "1.0.0"
```

3. Open a PR. On merge to `main`, CI publishes to Supabase (requires repo secrets).

## Required GitHub Actions secrets

| Secret | Purpose |
|--------|---------|
| `SUPABASE_URL` | Project URL (`https://<ref>.supabase.co`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Upload objects + upsert `ide_extensions` / `ide_extension_versions` |

To build from a fork of medusa-ide, edit `.github/workflows/publish.yml` → checkout step `repository:`.

## Local smoke test (catalog API)

After deploying medusa-hub with edge functions:

```bash
curl -sS "https://<your-hub-host>/extensions?max_schema_version=1" | jq .
```
