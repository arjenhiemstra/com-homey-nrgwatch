# NRGWatch for Homey

Homey SDK v3 app (plain JavaScript) for Itho Daalderop units via the NRG.Watch WiFi module.

- Project principles: [.specify/memory/constitution.md](.specify/memory/constitution.md)
- Engineering docs: [docs/README.md](docs/README.md)
- Feature specs (Spec Kit): `specs/<nnn>-<feature>/`, started with `/speckit-specify`
- Firmware reference: git submodule `.ai/repo-ithowifi`

## Commands

```bash
npm run lint
homey app validate --level verified
```

Edit `.homeycompose/` and `drivers/*/*.compose.json`, not the generated `app.json`.
