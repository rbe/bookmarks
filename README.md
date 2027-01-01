# Bookmarks

Local Markdown board for systems and links. The board is stored in a file on this machine.

## Install

The running app is the container image. The app pipeline does not publish a GitHub release.

### Container

```sh
podman pull ghcr.io/rbe/bookmarks:latest
```

The published image is a manifest list for `linux/amd64` and `linux/arm64`. `make build` builds it locally. `make run` then listens on https://127.0.0.1:8445. The certificate is self-signed. The first launch writes it to `data/tls/cert.pem`, and the browser asks before trusting it.

### npm

The command is `bookmarks`. Install it from a checkout:

```sh
npm install -g .
```

`npm install -g bookmarks` does not install this project. That name on the public npm registry already belongs to a different package. This repository does not publish the `bookmarks` command. The HTTP client is a separate package, `@rbe/bookmarks-client`, published to GitHub Packages.

## Run from a checkout

```sh
make dev
```

`make dev` runs the source in Podman, so the host needs no Node. The dev server listens on http://127.0.0.1:5173 and uses the board file `data/board.md`. A changed file shows without a build, and Ctrl-C stops the server. `npm run preview` builds and serves the production UI on https://127.0.0.1:4173. That server uses a self-signed certificate, `data/tls/cert.pem` and `data/tls/key.pem`, and creates the pair when it is missing. An expired pair is replaced. `--cert` and `--key` (or `BOOKMARKS_TLS_CERT` and `BOOKMARKS_TLS_KEY`) select different files.

```sh
bookmarks --help
bookmarks --port 4173 --file data/board.md
```

`PORT` and `BOOKMARKS_FILE` set the same values. The default file is `data/board.md` in the current directory.

### From `dashboard.md` to `board.md`

Before version 4.0.0, the board file had the name `dashboard.md`. When there is no `board.md`, the app gives a `dashboard.md` in the same folder the new name and prints one line about it. The links and the texts in it stay as they are. When both files exist, the app opens `board.md` and does not touch the other one. The same holds for a `board.md` that you name with `--file` or `BOOKMARKS_FILE`. A file with a different name keeps it. A launcher from an older `make install` names `dashboard.md` itself. Run `make install` again to change that.

## HTTP API

`GET` and `PUT /api/board` read and replace the board file. `GET` answers the `revision` of the file, and `PUT` must send it back. When the file changed in the meantime, `PUT` answers `409` and saves nothing. The routes below `/api/board/systems` list, add, change, and delete one system. The contract is [shared/openapi.json](shared/openapi.json). Generated types are [shared/schema.ts](shared/schema.ts). The API has no authentication. The server listens on 127.0.0.1 unless `--host` is set. The Podman server uses a self-signed certificate; pass that PEM as `ca` when calling it from Node.

After the first `client-v*` release, another repository depends on the client with:

```json
"@rbe/bookmarks-client": "3.0.0"
```

GitHub Packages needs this in the consuming project's `.npmrc`:

```
@rbe:registry=https://npm.pkg.github.com
```

## Two windows

The board can be open in two windows, or in OrgMe and in an editor. A window that saves on an older board first takes over the changes of the other one, and says so. If both changed the same system, the form opens again and shows the other version. "Use my version" replaces that version, and "Cancel" keeps it.

The form of a system has no save button. It stores each change at once. A new system is stored with "Add".

## Text by hand

You can write your own lines and `<!-- comments -->` into the board file. The page keeps them when it saves. The form of a system shows the lines of that system under "Other text in the file". The page writes them after the links of the system. If you delete the system, its lines go too.

## The assistant of OrgMe

Inside OrgMe, the assistant can list, add, change, and delete systems of the board. This works only after you turn on the switch „Werkzeuge von bookmarks“ in OrgMe under Einstellungen. The text beside the switch names the AI that receives the data. An open board takes over such a change with its next save.

## Podman

Podman and make are enough to build and run the app. Node.js and TypeScript are not required on the host. `make build` compiles the UI in the Node image and writes `build/dist`. The `Containerfile` only copies `build/dist`.

```sh
make build
make run
```

Open https://127.0.0.1:8445. `make run` builds the image from `build/dist`, starts the container in the background, and `make stop` stops and removes it. The board file is `data/board.md` in this directory, mounted into the container, and the self-signed certificate is written to `data/tls/` there. `make run HOST_PORT=9000` listens on that port.

**Sign in.** Without the login service, each program of this machine can open the board. With it, only your browser can. Build the image of [rbe/orgme-login](https://github.com/rbe/orgme-login) once (`make build` there). From then on, `make run` starts the service and prints a sign-in link, and `make sign-in` prints a new one. "Abmelden" in the sidebar opens the page of the service, which signs out this browser or all browsers. Bookmarks follows within one minute. The sign-in works only on port 8445, and not with `make dev` or the launcher.

`make help` lists every target. A description that starts with "Match CI" is a job the GitHub workflow runs, so a laptop and CI share one command. Podman is the only container engine. `make ci` runs `setup`, `build`, `editorconfig`, `format`, `lint`, `test`, `integration`, `coverage`, `docs`, and `report` on a laptop. It does not publish.

`make demo-data` writes an invented board and a bookmark file to `build/demo`, for a test without your own data. `make demo-data` of `rbe/orgme` calls it for the demo data of OrgMe.

## Pipeline

Job rules are in [docs/pipeline-rules.md](docs/pipeline-rules.md). Podman and make are enough to set the app up. `make setup` installs dependencies with `npm ci` in the Node 24 image and runs `npm audit` as a warning. It saves `node_modules` for the jobs that follow. The app workflow is `.github/workflows/ci.yml`. Each job runs the Makefile target with the same name. `.github/workflows/publish-client.yml` publishes the TypeScript client and does not call the Makefile. The workflow logs in with `make login`, then `publish-container`, then `cleanup-container-versions`. `login` reads `REGISTRY_USER` and `REGISTRY_TOKEN`. The image name `ghcr.io/rbe/bookmarks` is a workflow variable. The version is the nearest v* tag, not the `package.json` version.

```mermaid
flowchart LR
  setup --> build
  setup --> test
  setup --> docs
  build --> publishContainer["publish-container"]
  test --> publishContainer
  setup --> report
  build --> report
  test --> report
  docs --> report
  publishContainer --> report
```

A line is that job's `needs` entry. `build`, `test`, and `docs` each wait for `setup`, then run together. `docs` needs only `setup`. It renders `docs/` to HTML beside `build` and `test`, on every push, and that HTML stays out of the image. `publish-container` waits for `build` and `test`. It builds the image for both platforms from the `build/dist` of `build`, and pushes it. `report` is last. It waits for `publish-container` and the jobs before it, then collects make output, script output, test results, coverage, and publish results into one artifact. It still runs when `publish-container` is skipped or fails.

A push to `master` runs `setup`, then `build`, `test`, and `docs` together, then `report`. It runs `publish-container` between them only when the repository variable `AUTO_PUBLISH` is `true`. Any other branch skips `publish-container`. `report` still runs. A tag push does not start the app workflow. Delivery of the app is the container image. The app pipeline does not publish a GitHub release. A tag `client-vX.Y.Z` is the client workflow, not this one. On the default branch, `publish-container` pushes `ghcr.io/rbe/bookmarks:<version>-<run>` and `ghcr.io/rbe/bookmarks:latest`. A manual publish from any other ref tags the version only and does not move `latest`, and cleanup deletes nothing. `<version>` is the nearest v* tag on the commit with the leading `v` removed, and `<run>` is the GitHub run number. It does not push `edge`, a bare version, or `sha-<commit>`. If no `vMAJOR.MINOR.PATCH` tag describes the commit, the publish fails and does not invent a version. After a default-branch push succeeds, `cleanup-container-versions` keeps the current published version and exactly one former, the next-lower run number on that line. It leaves a version that still has `latest` or any tag other than `MAJOR.MINOR.PATCH-<run>`. A missing GHCR package is an empty list. `latest` is a tag on the newest default-branch version, not another package version. A skipped or failed publish deletes nothing. **Run workflow** starts the one selected job on the chosen branch, and that manual publish may push. Choosing `publish-container` also runs `setup`, `build`, and `test`. On the default branch that run publishes the version and `latest`. On any other ref it publishes the version only. Choosing `report` runs `setup`, `build`, `test`, and `docs`, and does not publish. `report` then writes the artifact.

The workflow and the image use Node 24. `make image` passes that same major into the image.
