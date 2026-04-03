import Typography from '@mui/material/Typography'

/** Статистика выборки (без числа ячеек на текущей странице — оно задаётся пагинацией). */
function GalleryCounter({ selectionTotal, extra }) {
  const parts = [`всего: ${selectionTotal}`]
  if (extra) {
    parts.push(extra)
  }
  return (
    <Typography variant="body2" color="text.secondary">
      {parts.join(' · ')}
    </Typography>
  )
}

export default GalleryCounter
