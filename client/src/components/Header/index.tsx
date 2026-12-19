import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef } from 'react'

import { type SocketEvent, useSocketContext } from '@lifeforge/api'
import { ContextMenu, FAB, ModuleHeader, toast } from '@lifeforge/ui'

import { forgeAPI } from '@/manifest'

import ActionMenu from './components/ActionMenu'
import UploadTabButton from './components/UploadTabButton'

function Header({
  setGuitarWorldModalOpen
}: {
  setGuitarWorldModalOpen: React.Dispatch<React.SetStateAction<boolean>>
}) {
  const socket = useSocketContext()
  const queryClient = useQueryClient()
  const toastId = useRef<string | number | null>(null)

  const uploadFiles = useCallback(async () => {
    const input = document.createElement('input')

    input.type = 'file'
    input.multiple = true
    input.accept = '.pdf,.mscz'

    input.onchange = async e => {
      const files = (e.target as HTMLInputElement).files

      if (files === null) {
        return
      }

      if (files.length > 100) {
        toast.error('You can only upload 100 files at a time!')

        return
      }

      if (
        Array.from(files).some(f => {
          const extension = f.name.split('.').pop()?.toLowerCase()

          return extension !== 'pdf' && extension !== 'mscz'
        })
      ) {
        toast.error('Only PDF and MSCZ files are allowed!')

        return
      }

      type UploadTaskUpdate = SocketEvent<
        undefined,
        {
          left: number
          total: number
        }
      >

      const bufferedEvents: UploadTaskUpdate[] = []
      let taskId: string | null = null

      const handleTaskUpdate = (data: UploadTaskUpdate) => {
        if (!data) return

        if (taskId === null) {
          bufferedEvents.push(data)

          return
        }

        if (data.taskId !== taskId) return

        if (data.status === 'failed') {
          if (toastId.current !== null) {
            toast.done(toastId.current)
            toastId.current = null
          }

          console.error(data.error)
          setTimeout(() => toast.error('Failed to upload scores!'), 100)
          socket.off('taskPoolUpdate', handleTaskUpdate)

          return
        }

        if (data.status === 'running') {
          if (toastId.current === null) {
            toastId.current = toast('Upload in Progress', {
              progress: 0,
              autoClose: false
            })
          }

          toast.update(toastId.current, {
            progress:
              (data.progress!.total - data.progress!.left) /
              data.progress!.total
          })
        }

        if (data.status === 'completed') {
          if (toastId.current !== null) {
            toast.done(toastId.current)
            toastId.current = null
          }

          queryClient.invalidateQueries({
            queryKey: forgeAPI.key
          })
          socket.off('taskPoolUpdate', handleTaskUpdate)
        }
      }

      socket.on('taskPoolUpdate', handleTaskUpdate)

      try {
        taskId = await forgeAPI.entries.upload.mutate({
          files: Array.from(files)
        })

        for (const data of bufferedEvents) {
          handleTaskUpdate(data)
        }

        bufferedEvents.length = 0
      } catch (error) {
        socket.off('taskPoolUpdate', handleTaskUpdate)
        console.error(error)

        if (toastId.current !== null) {
          toast.done(toastId.current)
          toastId.current = null
        }

        setTimeout(() => toast.error('Failed to upload scores'), 100)
      }
    }
    input.click()
  }, [socket, queryClient])

  return (
    <>
      <ModuleHeader
        trailing={
          <>
            <UploadTabButton
              setGuitarWorldModalOpen={setGuitarWorldModalOpen}
              uploadFiles={uploadFiles}
            />
            <ContextMenu display={{ base: 'block', md: 'none' }}>
              <ActionMenu />
            </ContextMenu>
          </>
        }
      />
      <FAB icon="tabler:plus" onClick={uploadFiles} />
    </>
  )
}

export default Header
