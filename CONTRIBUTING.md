# Contributing to LIFEKEY

Thanks for helping build a simpler self-custody wallet.

## Development setup

See the Quick start section in [README.md](README.md). In short:

- Web: `cd apps/web && npm install && npm run dev`
- Backend: `cd backend && python -m venv .venv`, activate, `pip install -r requirements.txt`, `uvicorn main:app --reload`
- Contract: `cd contracts/smart-account && cargo test`

## Before opening a pull request

Run the relevant checks:

```bash
cd apps/web && npm run typecheck && npm test && npm run build
cd backend && python -m pytest -q
cd contracts/smart-account && cargo test
```

## Guidelines

- Keep the Stellar Testnet demo working without the backend (local fallback).
- Never commit `.env` files, private keys, seed phrases, database files, or real funds.
- Never send raw signing keys to the backend.
- Clearly label any simulated/demo security fallback in the UI.
- Update docs when changing API routes, tables, or security assumptions.
- Keep the supported asset list small; reliability beats token quantity.
- Use TypeScript strict types and the existing Tailwind design tokens/components.

## Security issues

Do not open a public issue for a vulnerability. Contact the maintainers privately first.
