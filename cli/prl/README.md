# prl

Command line tools for Waterline.

```bash
uv run prl verify receipt.json [more.json ...]   # check RFC 8785 / SHA-256 receipt integrity
uv run prl seed                                  # load the synthetic pack into DATABASE_URL
```

`verify` exits 0 when every receipt is intact, 1 when any is tampered or unreadable.
Use `--json` for machine-readable output. `-` reads a receipt from stdin.
