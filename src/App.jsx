import Box from '@mui/material/Box'
import { BrowserRouter } from 'react-router-dom'
import { ImageGallery } from './components/ImageGallery'

export default function App() {
  return (
    <BrowserRouter>
      <Box sx={{ p: 2, maxWidth: 900, mx: 'auto' }}>
        <ImageGallery />
      </Box>
    </BrowserRouter>
  )
}
