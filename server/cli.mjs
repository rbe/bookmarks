import path from 'node:path'
import { createStore } from './board-api.mjs'
import { createLoginGate } from './login-gate.mjs'
import { loginClientFolder, loginService } from './login-service.mjs'
import { startServer } from './server.mjs'
import {
  hasBearerToken,
  loadToken,
  packageVersion,
  subsystemBoardFile,
  subsystemCertFile,
  subsystemFolder,
  subsystemKeyFile,
  SUBSYSTEM_NAME,
  SUBSYSTEM_PORT,
} from './subsystem.mjs'
import { ensureServerCertificate } from './tls-cert.mjs'

export function helpText() {
  return `bookmarks — local Markdown board for systems and links

Usage:
  bookmarks [--host 127.0.0.1] [--port 4173] [--file data/dashboard.md]

Options:
  --host      Address to bind. Default: 127.0.0.1
  --port      Port to listen on. Default: 4173, or PORT
  --file      Markdown file for the board. Default: data/dashboard.md, or BOOKMARKS_FILE
  --cert      PEM certificate. Default: data/tls/cert.pem, or BOOKMARKS_TLS_CERT
  --key       PEM private key. Default: data/tls/key.pem, or BOOKMARKS_TLS_KEY
  -h, --help  Show this help

The board stays in the markdown file you choose.
HTTPS uses a self-signed certificate, created when the cert and key are missing and replaced when it expires.

Under OrgMe:
  ORGME_SUBSYSTEM_DIR
    The board is dashboard.md in this folder. The server then listens with
    HTTPS only on 127.0.0.1:4173. The certificate is tls/cert.pem and the
    key is tls/key.pem in this folder; a new self-signed pair is written
    when both are missing or the certificate has expired. The variable wins
    over --host, --port, --file, PORT, BOOKMARKS_FILE, and the TLS options.
  ORGME_TOKEN_FILE
    Every request needs Authorization: Bearer <token>.
    A missing file gets a new token with mode 0600.

With the login service rbe/orgme-login:
  ORGME_LOGIN_CLIENT_DIR
    The folder clients/bookmarks of the service. The owner then signs in there.
    Under OrgMe the variable has no effect.
  ORGME_LOGIN_URL
    The address of the service for this server.
    Default: https://host.containers.internal:8453`
}

function take(argv, index, flag) {
  const value = argv[index]
  if (value == null || value.startsWith('-')) throw new Error(`Missing value for ${flag}`)
  return value
}

export function parseBookmarksArgs(argv, env = process.env) {
  let host = '127.0.0.1'
  let port = env.PORT ? Number(env.PORT) : 4173
  let file = env.BOOKMARKS_FILE || path.join('data', 'dashboard.md')
  let cert = env.BOOKMARKS_TLS_CERT || path.join('data', 'tls', 'cert.pem')
  let key = env.BOOKMARKS_TLS_KEY || path.join('data', 'tls', 'key.pem')
  let help = false

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') {
      help = true
    } else if (arg === '--host') {
      host = take(argv, (i += 1), arg)
    } else if (arg === '--port') {
      port = Number(take(argv, (i += 1), '--port'))
    } else if (arg === '--file') {
      file = take(argv, (i += 1), '--file')
    } else if (arg === '--cert') {
      cert = take(argv, (i += 1), arg)
    } else if (arg === '--key') {
      key = take(argv, (i += 1), arg)
    } else if (arg.startsWith('--host=')) {
      host = arg.slice('--host='.length)
    } else if (arg.startsWith('--port=')) {
      port = Number(arg.slice('--port='.length))
    } else if (arg.startsWith('--file=')) {
      file = arg.slice('--file='.length)
    } else if (arg.startsWith('--cert=')) {
      cert = arg.slice('--cert='.length)
    } else if (arg.startsWith('--key=')) {
      key = arg.slice('--key='.length)
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  if (!host) throw new Error('Missing value for --host')
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`Invalid port: ${port}`)
  if (!file) throw new Error('Missing value for --file')
  if (!cert) throw new Error('Missing value for --cert')
  if (!key) throw new Error('Missing value for --key')
  return {
    host,
    port,
    file: path.resolve(file),
    cert: path.resolve(cert),
    key: path.resolve(key),
    help,
  }
}

/**
 * Applies ORGME_SUBSYSTEM_DIR (rule 12 of the contract, docs/adr/ADR-0006.md).
 * Without the variable the options stay as the flags set them.
 */
export function applySubsystemFolder(options, env = process.env) {
  const folder = subsystemFolder(env)
  if (!folder) return options
  return {
    ...options,
    host: '127.0.0.1',
    port: SUBSYSTEM_PORT,
    file: subsystemBoardFile(folder),
    cert: subsystemCertFile(folder),
    key: subsystemKeyFile(folder),
  }
}

/** The gate of the login service, or null when nobody signs in: without the variable, and under OrgMe. */
export function loginGate(env, token) {
  const folder = loginClientFolder(env)
  if (!folder || subsystemFolder(env)) return null
  const service = loginService({ app: SUBSYSTEM_NAME, folder, env })
  const hasToken = (req) => token !== null && hasBearerToken(req.headers.authorization, token)
  return createLoginGate({ app: SUBSYSTEM_NAME, service, hasToken })
}

async function listen(options, store, readAsset, access) {
  const tls = ensureServerCertificate({ certPath: options.cert, keyPath: options.key })
  if (tls.wrote) console.log(`Self-signed certificate ${options.cert}`)
  return startServer({
    host: options.host,
    port: options.port,
    store,
    readAsset,
    cert: tls.cert,
    key: tls.key,
    ...access,
    version: packageVersion(),
  })
}

export async function runBookmarks({ argv = process.argv.slice(2), env = process.env, readAsset } = {}) {
  let options
  try {
    options = parseBookmarksArgs(argv, env)
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
  if (options.help) {
    console.log(helpText())
    return null
  }
  if (readAsset('index.html') == null) {
    console.error('Missing built page (index.html). From a checkout, run npm run build.')
    process.exit(1)
  }

  options = applySubsystemFolder(options, env)

  let token
  let mayPass
  try {
    const loaded = loadToken(env)
    token = loaded?.token ?? null
    if (loaded?.wrote) console.log(`New token file ${loaded.file}`)
    mayPass = loginGate(env, token)
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }

  const store = createStore(options.file)
  let server
  try {
    server = await listen(options, store, readAsset, { token, mayPass })
  } catch (error) {
    console.error(error.code === 'EADDRINUSE' ? `Port ${options.port} is already in use` : error.message)
    process.exit(1)
  }

  const address = server.address()
  console.log(`Bookmarks at https://${options.host}:${address.port}`)
  const stop = () => process.exit(0)
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  return server
}
