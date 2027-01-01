import path from 'node:path'
import { runBookmarks } from './cli.mjs'
import { filesystemAssets } from './server.mjs'

await runBookmarks({ readAsset: filesystemAssets(path.resolve('dist')) })
