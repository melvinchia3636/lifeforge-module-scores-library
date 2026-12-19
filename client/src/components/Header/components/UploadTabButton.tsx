import { useQuery } from '@tanstack/react-query'
import { memo, useCallback, useMemo } from 'react'

import { useModuleTranslation } from '@lifeforge/localization'
import {
  Box,
  Button,
  ContextMenu,
  ContextMenuItem,
  Flex,
  Icon,
  IconTooltip,
  Text
} from '@lifeforge/ui'

import { forgeAPI } from '@/manifest'

function UploadTabButton({
  uploadFiles,
  setGuitarWorldModalOpen
}: {
  uploadFiles: () => void
  setGuitarWorldModalOpen: React.Dispatch<React.SetStateAction<boolean>>
}) {
  const { t } = useModuleTranslation()
  const musescoreAvailabilityQuery = useQuery(
    forgeAPI.entries.checkMusescore.queryOptions()
  )

  const handleOpenGuitarWorldModal = useCallback(() => {
    setGuitarWorldModalOpen(true)
  }, [])

  const tProps = useMemo(
    () => ({
      item: t('items.score')
    }),
    [t]
  )

  return (
    <Flex align="center" gap="md">
      {musescoreAvailabilityQuery.data === false && (
        <Box display={{ base: 'none', md: 'block' }}>
          <IconTooltip icon="tabler:info-circle" id="musescore-cli-missing">
            <>
              <Flex align="center" gap="sm">
                <Icon icon="simple-icons:musescore" />
                <Text size="lg" weight="medium">
                  {t('tooltips.musescoreCliMissingTitle')}
                </Text>
              </Flex>
              <Text as="p" color="muted" mt="sm">
                {t('tooltips.musescoreCliRequired')}
              </Text>
            </>
          </IconTooltip>
        </Box>
      )}
      <ContextMenu
        buttonComponent={
          <Button
            display={{ base: 'none', md: 'flex' }}
            icon="tabler:plus"
            tProps={tProps}
          >
            new
          </Button>
        }
        display={{ base: 'none', md: 'block' }}
      >
        <ContextMenuItem
          icon="tabler:upload"
          label="Upload from local"
          onClick={uploadFiles}
        />
        <ContextMenuItem
          icon="mingcute:guitar-line"
          label="Download from Guitar World"
          onClick={handleOpenGuitarWorldModal}
        />
      </ContextMenu>
    </Flex>
  )
}

export default memo(UploadTabButton)
