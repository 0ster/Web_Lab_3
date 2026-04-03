import { memo, useCallback } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardMedia from '@mui/material/CardMedia'
import Typography from '@mui/material/Typography'

function ImageItem({ image, onOpen, onRemove }) {
  const { id, caption } = image
  const thumb = image.thumbnailUrl ?? image.url

  const open = useCallback(() => {
    onOpen(image)
  }, [onOpen, image])

  const remove = useCallback(
    (e) => {
      e.stopPropagation()
      onRemove(id)
    },
    [onRemove, id],
  )

  return (
    <Card variant="outlined" onClick={open} sx={{ cursor: 'pointer' }}>
      <Box sx={{ position: 'relative' }}>
        <CardMedia
          component="img"
          height="140"
          image={thumb}
          alt={caption}
          loading="lazy"
        />
        <Button
          size="small"
          aria-label="Удалить"
          onClick={remove}
          sx={{ position: 'absolute', top: 4, right: 4, minWidth: 0, px: 0.5 }}
        >
          ×
        </Button>
      </Box>
      <Typography variant="caption" sx={{ display: 'block', p: 0.5 }} noWrap>
        {caption}
      </Typography>
    </Card>
  )
}

export default memo(ImageItem)
