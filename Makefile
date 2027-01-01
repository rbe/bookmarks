# Node app delivered as a container image.
# Make contract: project-setup. help is the default goal. This makefile
# sets the command variables of the contract and defines none of the
# contract targets again. The GitHub makefile is the installed sdlc.mk of
# github-pipeline. It is included before any target and adds the contract
# targets, the image targets, version, publish tags, cleanup, and report.
#
# image, run, and stop need Podman and make only.
# They do not install Node or TypeScript on the host.
# Targets whose descriptions start with "Match CI" are the jobs the
# GitHub workflow runs. publish-container writes build/publish-version.txt.
# The workflow then runs cleanup-container-versions, which reads that file.
# Podman is the only container engine.

NAME ?= bookmarks
OWNER ?= rbe
# PORT is the https port inside the container. HOST_PORT is the port of the
# host that make run and the launcher bind. This project sets it here, and no
# two projects share it (references/ports.md of r-github-pipeline).
PORT ?= 8443
HOST_PORT ?= 8445
# DEV_PORT is the port of the dev server that make dev of r-node starts.
DEV_SERVER = 1
DEV_PORT ?= 5173
DATA_FILE ?= data/dashboard.md
DATA_ENV ?= BOOKMARKS_FILE
API_PATH ?= /api/board
SMOKE_NEEDLE ?= not for git
# The page at / holds this text, the root element of the app shell.
SMOKE_PAGE_NEEDLE ?= id="root"

PACKAGE ?= $(OWNER)/$(NAME)
KEEP_VERSIONS ?= 2
NODE_VERSION ?= 24
NODE_IMAGE ?= docker.io/library/node:$(NODE_VERSION)-bookworm-slim

HELP_LEAD ?= Podman is the only container engine, on a laptop and in CI. Node $(NODE_VERSION) stays in the image. make dev is the Vite dev server on http://127.0.0.1:$(DEV_PORT). The data file is ./$(DATA_FILE).

# The command variables of the contract. NODE_SETUP, NODE_DEPS, and
# VITEST_COVERAGE come from r-node/node.mk.
SETUP_CMD = $(NODE_SETUP)
# build writes the built page and the server files to build/dist. Then it runs
# image-ci of container.mk, which builds the image from build/dist and runs
# SMOKE_CMD.
BUILD_CMD = set -eu; \
	$(NODE_DEPS); \
	$(NODE) npm run build; \
	rm -rf build/dist; \
	mkdir -p build/dist/server/bin build/dist/shared build/dist/src; \
	cp -R dist build/dist/dist; \
	cp server/bin/bookmarks.mjs build/dist/server/bin/; \
	cp server/cli.mjs server/server.mjs server/board-api.mjs server/subsystem.mjs server/tls-cert.mjs server/assistant-tools.mjs server/board-systems.mjs server/system-routes.mjs server/login-gate.mjs server/login-service.mjs build/dist/server/; \
	cp src/markdown.ts src/types.ts build/dist/src/; \
	cp shared/openapi.json shared/validate.mjs build/dist/shared/; \
	cp package.json build/dist/; \
	$(THIS_MAKE) --no-print-directory image-ci
TEST_CMD = set -eu; \
	$(NODE_DEPS); \
	mkdir -p build/test-results build/coverage; \
	$(NODE) npm test -- --coverage --reporter=default --reporter=json --outputFile.json=build/test-results/results.json
FORMAT_CMD = set -eu; $(NODE_DEPS); $(NODE) npm exec -- prettier --check .
FORMAT_FIX_CMD = set -eu; $(NODE_DEPS); $(NODE) npm exec -- prettier --write .
LINT_CMD = set -eu; $(NODE_DEPS); $(NODE) npm exec -- eslint .
# There is no integration entry. make test runs every test.
INTEGRATION_CMD = true
# Vitest writes lcov to build/coverage. Its workers write no V8 coverage,
# so there is no coverage map. test-changed uses the r-node default, which asks
# Vitest for the tests that import the changed files.
COVERAGE_CMD = $(VITEST_COVERAGE)

RENDER_DOCS = 1
PUBLISH_IMAGE = 1

# The image targets come from container.mk. The smoke check reads the
# API for the needle and the page for the React root.
# The image is built from the tested files in build/dist, so the image build
# needs no secret.
IMAGE_FROM_DIST = 1
IMAGE_BUILD_ARGS = --build-arg NODE_VERSION=$(NODE_VERSION) --label org.opencontainers.image.title="$(NAME)"
SMOKE_PATH = $(API_PATH)
# run and stop come from container.mk. The board file stays on the host.
RUN_IMAGE = 1
# With the image of the login service rbe/orgme-login, make run also starts that
# service, prints its sign-in link, and mounts the client folder of this app
# (docs/adr/ADR-0003.md). LOGIN_PREPARE sets the shell variable login_client,
# which LOGIN_ARGS reads in the same recipe. The launcher has no sign-in.
LOGIN_IMAGE ?= localhost/orgme-login:local
LOGIN_STATE_DIR ?= $${XDG_STATE_HOME:-$$HOME/.local/state}/orgme-login
LOGIN_SERVICE = LOGIN_IMAGE="$(LOGIN_IMAGE)" LOGIN_STATE_DIR="$(LOGIN_STATE_DIR)" sh scripts/login-service.sh
LOGIN_PREPARE = login_client=$$($(LOGIN_SERVICE) $(NAME) "$(HOST_PORT)" 8445) || exit 1
LOGIN_ARGS = $${login_client:+-e ORGME_LOGIN_CLIENT_DIR=/login-client -v "$$login_client:/login-client:ro,z"}
RUN_PREPARE = mkdir -p data; $(LOGIN_PREPARE)
RUN_ARGS = $(LOGIN_ARGS) -e $(DATA_ENV)=/app/$(DATA_FILE) -v "$(CURDIR)/data:/app/data:Z"
# make install writes a launcher that runs the image. The launcher keeps the
# board in ~/.local/share/bookmarks, and creates that directory first.
INSTALL_LAUNCHER = 1
LAUNCH_ARGS = -e $(DATA_ENV)=/app/$(DATA_FILE) -v "$$(d="$${XDG_DATA_HOME:-$$HOME/.local/share}/$(NAME)"; mkdir -p "$$d"; printf '%s' "$$d"):/app/data:Z"

# After a push to the default branch passed, the CI job release-tag tags the
# version of this file, if it is higher than the newest v* tag.
TAG_VERSION_FILE = package.json

include .claude/skills/r-github-pipeline/sdlc.mk
include .claude/skills/r-node/node.mk

# Project targets.

.PHONY: clean contract-check demo-data _demo-data sign-in

sign-in: ## Print a new sign-in link of the login service
	@client=$$($(LOGIN_SERVICE) $(NAME) 8445 8445) || exit 1; \
	if [ -z "$$client" ]; then echo "sign-in: the image $(LOGIN_IMAGE) is missing. Without it, Bookmarks needs no sign-in." >&2; exit 1; fi

contract-check: ## Check shared/openapi.json against the OrgMe subsystem contract
	@set -eu; $(NODE_DEPS); $(NODE) npm run --silent contract-check

# make demo-data writes an invented board into the demo folder DEMO_DIR
# (docs/adr/ADR-0006.md). make demo-data of rbe/orgme calls this target with
# its own DEMO_DIR. The folder is /demo in Podman and has its own path in host mode.
DEMO_DIR ?= build/demo
DEMO_PATH = $(abspath $(DEMO_DIR))
DEMO_TARGET = $(if $(filter host,$(value TOOLS)),$(DEMO_PATH),/demo)
_demo-data: NODE_RUN_ARGS += -v "$(DEMO_PATH)":/demo:Z
_demo-data:
	@mkdir -p "$(DEMO_PATH)"
	@$(NODE) node scripts/demo/demo-data.mjs "$(DEMO_TARGET)"

demo-data: ## Write an invented board to DEMO_DIR (default build/demo), for a test without your own data
	@$(THIS_MAKE) --no-print-directory _demo-data

clean: ## Remove build/, dist/, and node_modules/
	rm -rf build dist node_modules
