# prl

Command line tools for Waterline.

```bash
uv run prl verify receipt.json [more.json ...]   # check RFC 8785 / SHA-256 receipt integrity
uv run prl replay receipt.json --inputs inputs.json   # recompute and compare (L1)
uv run prl seed                                  # load the synthetic pack into DATABASE_URL
```

`verify` exits 0 when every receipt is intact, 1 when any is tampered or unreadable.
Use `--json` for machine-readable output. `-` reads a receipt from stdin.

`replay` checks the receipt hash and that every node id is the hash of its spec (L0).
With `--inputs`, a JSON object mapping each node input id (snapshot id, `dataset@version`)
to the data used, it checks those against the recorded hashes, reruns the DAG and compares
every result field within a relative 1e-9. Exit 0 on a match, 1 on any failure, 2 on unreadable files.
