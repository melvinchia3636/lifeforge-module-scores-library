import { execFile } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
// @ts-expect-error - No types available
import pdfPageCounter from 'pdf-page-counter'
import pdfThumbnail from 'pdf-thumbnail'
import type { Server } from 'socket.io'

import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { type BuiltModuleSchema } from '@lifeforge/drizzle'
import type { FileStorage, StagedFile } from '@lifeforge/file-storage'
import type { CoreContext } from '@lifeforge/server-utils'

import type { ScoresLibrarySchema } from '../forge'
import { scoreEntries } from '../schema.drizzle'

type ScoresDb = PostgresJsDatabase<BuiltModuleSchema<ScoresLibrarySchema>>

let left = 0

export function setLeft(value: number) {
  left = value
}

function runMusescore(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(command, args, { timeout: 120000 }, (error, _stdout, stderr) => {
      if (error) {
        if (stderr.trim()) {
          error.message = stderr.trim()
        }

        reject(error)
        return
      }

      resolve()
    })
  })
}

async function convertMusescore(
  inputPath: string,
  pdfPath: string,
  mp3Path: string
): Promise<void> {
  let lastError: unknown

  for (const command of ['mscore', 'musescore']) {
    try {
      await runMusescore(command, ['--version'])
      await runMusescore(command, ['-o', pdfPath, inputPath])
      await runMusescore(command, ['-o', mp3Path, inputPath])
      return
    } catch (error) {
      lastError = error

      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('MuseScore CLI not found')
}

export const processFiles = async (
  db: ScoresDb,
  storage: FileStorage,
  files: StagedFile[],
  io: Server,
  taskId: string,
  tasks: CoreContext['tasks']
) => {
  for (let fileIdx = 0; fileIdx < files.length; fileIdx++) {
    try {
      const file = files[fileIdx]

      if (!file) {
        continue
      }

      const extension = file.originalName.split('.').pop()?.toLowerCase()
      const name = file.originalName.split('.').slice(0, -1).join('.')
      const pdfFileName = `${name}.pdf`

      let pdfBuffer: Buffer
      let mp3Buffer: Buffer | null = null

      if (extension === 'mscz') {
        const tempDir = await fs.promises.mkdtemp(
          path.join(os.tmpdir(), 'lifeforge-scores-library-')
        )

        try {
          const pdfPath = path.join(tempDir, 'score.pdf')
          const mp3Path = path.join(tempDir, 'score.mp3')

          await convertMusescore(file.path, pdfPath, mp3Path)

          pdfBuffer = await fs.promises.readFile(pdfPath)
          mp3Buffer = await fs.promises.readFile(mp3Path)
        } finally {
          await fs.promises.rm(tempDir, { recursive: true, force: true })
        }
      } else {
        pdfBuffer = await file.read()
      }

      const thumbnail = await pdfThumbnail(pdfBuffer, {
        compress: {
          type: 'JPEG',
          quality: 70
        }
      })

      const { numpages } = await pdfPageCounter(pdfBuffer)

      thumbnail
        .pipe(fs.createWriteStream(`medium/${pdfFileName}.jpg`))
        .once('close', async () => {
          const thumbnailBuffer = fs.readFileSync(`medium/${pdfFileName}.jpg`)

          const pdfRef =
            extension === 'mscz'
              ? await storage.save({
                  file: {
                    buffer: pdfBuffer,
                    originalName: pdfFileName,
                    mimeType: 'application/pdf'
                  }
                })
              : await storage.save({ file })

          const thumbnailRef = await storage.save({
            file: {
              buffer: thumbnailBuffer,
              originalName: `${pdfFileName}.jpeg`,
              mimeType: 'image/jpeg'
            },
            thumbs: ['0x512']
          })

          const audioRef = mp3Buffer
            ? await storage.save({
                file: {
                  buffer: mp3Buffer,
                  originalName: `${name}.mp3`,
                  mimeType: 'audio/mpeg'
                }
              })
            : null

          const musescoreRef =
            extension === 'mscz' ? await storage.save({ file }) : null

          await db.insert(scoreEntries).values({
            name,
            author: '',
            page_count: String(numpages),
            pdf: pdfRef?.key ?? '',
            thumbnail: thumbnailRef?.key ?? '',
            audio: audioRef?.key ?? '',
            musescore: musescoreRef?.key ?? ''
          })

          fs.unlinkSync(`medium/${pdfFileName}.jpg`)

          if (!(tasks.global[taskId]?.progress instanceof Object)) {
            return
          }

          setLeft(left - 1)

          if (left === 0) {
            tasks.update(io, taskId, {
              status: 'completed'
            })
          } else {
            tasks.update(io, taskId, {
              status: 'running',
              progress: {
                left,
                total: files.length
              }
            })
          }
        })
    } catch (err) {
      console.error('Error processing file:', err)
      tasks.update(io, taskId, {
        status: 'failed',
        error: err instanceof Error ? err.message : 'Unknown error'
      })

      break
    }
  }
}
