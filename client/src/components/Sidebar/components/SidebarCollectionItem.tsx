import type { ScoreLibraryCollection } from '@'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useDrop } from 'react-dnd'

import {
  Box,
  ConfirmationModal,
  ContextMenuItem,
  SidebarItem,
  colorWithOpacity,
  toast,
  useModalStore
} from '@lifeforge/ui'

import { forgeAPI } from '@/manifest'

import ModifyCollectionModal from '../../modals/ModifyCollectionModal'

function SidebarCollectionItem({
  data,
  isActive,
  onSelect
}: {
  data: ScoreLibraryCollection
  isActive: boolean
  onSelect: (collection: string | null) => void
}) {
  const queryClient = useQueryClient()
  const { open } = useModalStore()

  const [{ isOver }, dropRef] = useDrop(
    () => ({
      accept: 'ENTRY',
      drop: async (item: {
        entryId: string
        entryName: string
        entryAuthor: string
        entryType: string | null
      }) => {
        try {
          await forgeAPI.entries.update.input({ id: item.entryId }).mutate({
            name: item.entryName,
            author: item.entryAuthor,
            type: item.entryType ?? undefined,
            collection: data.id
          })
          queryClient.invalidateQueries({
            queryKey: forgeAPI.key
          })
        } catch {
          toast.error('Failed to assign collection')
        }
      },
      collect: monitor => ({
        isOver: !!monitor.isOver()
      })
    }),
    [data.id]
  )

  const deleteMutation = useMutation(
    forgeAPI.collections.remove.input({ id: data.id }).mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: forgeAPI.key
        })
      },
      onError: () => {
        toast.error('Failed to delete collection')
      }
    })
  )

  const handleDelete = useCallback(() => {
    open(ConfirmationModal, {
      title: 'Delete Collection',
      description:
        'Are you sure you want to delete this collection?\n\nNote: Items will not be deleted.',
      confirmationButton: 'delete',
      onConfirm: async () => {
        await deleteMutation.mutateAsync(undefined)
      }
    })
  }, [])

  return (
    <Box
      key={data.id}
      ref={node => {
        dropRef(node)
      }}
      bg={isOver ? { base: colorWithOpacity('custom-500', '20%') } : undefined}
      r="lg"
    >
      <SidebarItem
        active={isActive}
        contextMenuItems={
          <>
            <ContextMenuItem
              icon="tabler:pencil"
              label="edit"
              onClick={() => {
                open(ModifyCollectionModal, {
                  type: 'update',
                  initialData: data
                })
              }}
            />
            <ContextMenuItem
              dangerous
              icon="tabler:trash"
              label="delete"
              onClick={handleDelete}
            />
          </>
        }
        icon="tabler:folder"
        label={data.name}
        namespace={false}
        number={data.amount}
        onCancelButtonClick={() => onSelect(null)}
        onClick={() => onSelect(data.id)}
      />
    </Box>
  )
}

export default SidebarCollectionItem
