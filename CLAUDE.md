# dashboard

Local markdown dashboard for systems and links. The board is stored in a file on this machine.

This project ships as a container image, with a manual publish.

## Product

|                     |                                                  |
| ------------------- | ------------------------------------------------ |
| Name                | dashboard                                        |
| Vite dev server     | http://127.0.0.1:5173 (`make dev`)               |
| Podman HTTPS server | https://127.0.0.1:8445 (`make run`)              |
| Data file           | `data/dashboard.md`                              |
| Data env            | `DASHBOARD_FILE`                                 |
| API                 | `/api/dashboard`, contract `shared/openapi.json` |
| Smoke needle        | `not for git`                                    |
| Image               | `ghcr.io/rbe/dashboard`                          |
| Default branch      | `master`                                         |

`NAME` in the Makefile is the npm package name and the GitHub repository name. Do not commit `data/`.

The pipeline rules and their divergences are in `docs/pipeline-rules.md`. The workflow is `.github/workflows/ci.yml`. The Makefile includes `.claude/skills/r-github-pipeline/sdlc.mk` before any target.

`@rbe/dashboard-client` is a separate package in `client/`. Its contract is `shared/openapi.json`. `.github/workflows/publish-client.yml` packs that package, creates a GitHub Release, and publishes it to GitHub Packages on `workflow_dispatch` and tags `client-v*`. It does not call `make` and it does not publish the container image.

Packages and images leave out `.claude/`, `.cursor/`, `CLAUDE.md`, and `docs/`.

@.claude/skills/r-project-setup/rules.md
