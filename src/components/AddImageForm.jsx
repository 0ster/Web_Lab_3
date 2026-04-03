import { useRef } from 'react'
import Button from '@mui/material/Button'

function captionFromFileName(name) {
  return name.replace(/\.[^/.]+$/, '') || name
}

function AddImageForm({ onImagesReady, disabled = false }) {
  const inputRef = useRef(null)

  const handleChange = (e) => {
    const files = e.target.files
    if (files?.length) {
      const validFiles = Array.from(files).filter((f) => f.type.startsWith('image/'))
      if (validFiles.length) {
        const newItems = validFiles.map((file) => ({
          id: Math.random().toString(36).slice(2),
          url: URL.createObjectURL(file),
          caption: captionFromFileName(file.name),
        }))
        onImagesReady(newItems)
      }
    }
    e.target.value = ''
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={handleChange}
      />
      <Button
        variant="contained"
        size="small"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        {disabled ? '…' : 'Добавить'}
      </Button>
    </>
  )
}

export default AddImageForm
