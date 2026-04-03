import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import Pagination from '@mui/material/Pagination'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useSearchParams } from 'react-router-dom'
import { fetchPhotoById, fetchPhotos } from '../api/photos'
import AddImageForm from './AddImageForm'
import GalleryCounter from './GalleryCounter'
import ImageItem from './ImageItem'

const STATES = {
  EMPTY: 'EMPTY',
  LOADING: 'LOADING',
  GRID: 'GRID',
  VIEWING: 'VIEWING',
  ERROR: 'ERROR',
}

const ACTIONS = {
  START_UPLOAD: 'START_UPLOAD',
  UPLOAD_SUCCESS: 'UPLOAD_SUCCESS',
  UPLOAD_ERROR: 'UPLOAD_ERROR',
  DISMISS_ERROR: 'DISMISS_ERROR',
  OPEN_CARD: 'OPEN_CARD',
  CLOSE_VIEWER: 'CLOSE_VIEWER',
  DELETE_IMAGE: 'DELETE_IMAGE',
  REMOTE_FETCH_SUCCESS: 'REMOTE_FETCH_SUCCESS',
  REMOTE_FETCH_ERROR: 'REMOTE_FETCH_ERROR',
}

const initialState = {
  phase: STATES.EMPTY,
  localImages: [],
  remoteImages: [],
  remoteTotal: 0,
  /** Числовые id фото с API, убранные из галереи — при загрузке страницы подтягиваются следующие */
  hiddenRemoteIds: [],
  viewer: null,
  error: null,
  uploadPayload: null,
}

function allImages(state) {
  return [...state.localImages, ...state.remoteImages]
}

function resolvePhase(state) {
  const hasAny = state.localImages.length > 0 || state.remoteImages.length > 0
  if (state.phase === STATES.VIEWING && state.viewer) return STATES.VIEWING
  if (state.phase === STATES.LOADING) return STATES.LOADING
  if (state.phase === STATES.ERROR && state.error && !hasAny) return STATES.ERROR
  if (hasAny) return STATES.GRID
  return STATES.EMPTY
}

function galleryReducer(state, action) {
  switch (action.type) {
    case ACTIONS.START_UPLOAD:
      return {
        ...state,
        phase: STATES.LOADING,
        error: null,
        viewer: null,
        uploadPayload: action.payload,
      }

    case ACTIONS.UPLOAD_SUCCESS: {
      const items = action.payload.map((i) => ({ ...i, source: 'local' }))
      const nextLocal = [...state.localImages, ...items]
      return {
        ...state,
        localImages: nextLocal,
        phase: resolvePhase({
          ...state,
          localImages: nextLocal,
          phase: STATES.GRID,
          viewer: null,
        }),
        error: null,
        uploadPayload: null,
      }
    }

    case ACTIONS.UPLOAD_ERROR:
      return {
        ...state,
        phase: STATES.ERROR,
        error: action.payload ?? 'Не удалось загрузить изображения.',
        viewer: null,
        uploadPayload: null,
      }

    case ACTIONS.DISMISS_ERROR:
      return {
        ...state,
        phase: resolvePhase({ ...state, error: null }),
        error: null,
      }

    case ACTIONS.OPEN_CARD:
      return {
        ...state,
        phase: STATES.VIEWING,
        viewer: action.payload,
      }

    case ACTIONS.CLOSE_VIEWER:
      return {
        ...state,
        phase: resolvePhase({ ...state, viewer: null, phase: STATES.GRID }),
        viewer: null,
      }

    case ACTIONS.DELETE_IMAGE: {
      const id = action.payload
      const combined = allImages(state)
      const item = combined.find((i) => i.id === id)
      const u = item?.url
      if (typeof u === 'string' && u.startsWith('blob:')) URL.revokeObjectURL(u)

      const nid = typeof id === 'number' ? id : Number(id)
      const hideRemote =
        item?.source === 'remote' && Number.isFinite(nid) && !state.hiddenRemoteIds.includes(nid)

      const nextLocal = state.localImages.filter((i) => i.id !== id)
      const nextRemote = state.remoteImages.filter((i) => i.id !== id)
      const nextHidden = hideRemote ? [...state.hiddenRemoteIds, nid] : state.hiddenRemoteIds
      const viewerClosed = state.viewer?.id === id
      const nextViewer = viewerClosed ? null : state.viewer

      const next = {
        ...state,
        localImages: nextLocal,
        remoteImages: nextRemote,
        hiddenRemoteIds: nextHidden,
        viewer: nextViewer,
      }
      next.phase = resolvePhase({
        ...next,
        phase: nextViewer ? STATES.VIEWING : STATES.GRID,
      })
      return next
    }

    case ACTIONS.REMOTE_FETCH_SUCCESS: {
      const { items, total } = action.payload
      const next = {
        ...state,
        remoteImages: items,
        remoteTotal: total,
        error: null,
      }
      next.phase = resolvePhase(next)
      return next
    }

    case ACTIONS.REMOTE_FETCH_ERROR:
      return {
        ...state,
        phase: resolvePhase({
          ...state,
          error: action.payload,
          phase:
            state.localImages.length === 0 && state.remoteImages.length === 0
              ? STATES.ERROR
              : state.phase,
        }),
        error: action.payload,
      }

    default:
      return state
  }
}

const MIN_LOADING_MS = 450

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

async function processGalleryUpload(items) {
  const list = Array.isArray(items) ? items : []
  if (list.length === 0) {
    throw new Error('Изображения не выбраны.')
  }

  const started = Date.now()

  const elapsed = Date.now() - started
  if (elapsed < MIN_LOADING_MS) {
    await delay(MIN_LOADING_MS - elapsed)
  }

  return list
}

const DEFAULT_PAGE_SIZE = 12

/** В URL: без параметра или view=remote — галерея с API; view=local — только свои файлы */
function viewModeFromParams(searchParams) {
  return searchParams.get('view') === 'local' ? 'local' : 'remote'
}

export function ImageGallery() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [state, dispatch] = useReducer(galleryReducer, initialState)
  const {
    phase,
    localImages,
    remoteImages,
    remoteTotal,
    hiddenRemoteIds,
    viewer,
    error,
    uploadPayload,
  } = state
  const uploadSessionRef = useRef(0)
  const [remoteLoading, setRemoteLoading] = useState(false)
  const [viewerLoading, setViewerLoading] = useState(false)

  const viewMode = viewModeFromParams(searchParams)

  const page = Math.max(1, Number(searchParams.get('page') || '1') || 1)
  const pageSize = Math.min(
    50,
    Math.max(4, Number(searchParams.get('size') || String(DEFAULT_PAGE_SIZE)) || DEFAULT_PAGE_SIZE),
  )
  const qParam = searchParams.get('q') ?? ''
  const idParam = searchParams.get('id')

  const [searchDraft, setSearchDraft] = useState(qParam)
  useEffect(() => {
    setSearchDraft(qParam)
  }, [qParam])

  useEffect(() => {
    const t = setTimeout(() => {
      const next = searchDraft.trim()
      const cur = qParam.trim()
      if (next === cur) return
      setSearchParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          if (next) p.set('q', searchDraft)
          else p.delete('q')
          p.set('page', '1')
          return p
        },
        { replace: true },
      )
    }, 400)
    return () => clearTimeout(t)
  }, [searchDraft, qParam, setSearchParams])

  useEffect(() => {
    if (viewMode !== 'remote') {
      setRemoteLoading(false)
      return
    }
    let cancelled = false
    setRemoteLoading(true)
    fetchPhotos({ page, pageSize, q: qParam, excludeIds: hiddenRemoteIds })
      .then(({ items, total }) => {
        if (cancelled) return
        dispatch({ type: ACTIONS.REMOTE_FETCH_SUCCESS, payload: { items, total } })
      })
      .catch((err) => {
        if (cancelled) return
        dispatch({
          type: ACTIONS.REMOTE_FETCH_ERROR,
          payload: err?.message ?? 'Ошибка сети.',
        })
      })
      .finally(() => {
        if (!cancelled) setRemoteLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [page, pageSize, qParam, viewMode, hiddenRemoteIds])

  const maxPageRemote = Math.max(1, Math.ceil(remoteTotal / pageSize) || 1)

  useEffect(() => {
    if (viewMode !== 'remote') return
    if (remoteTotal === 0) return
    if (page > maxPageRemote) {
      setSearchParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          p.set('page', String(maxPageRemote))
          return p
        },
        { replace: true },
      )
    }
  }, [remoteTotal, maxPageRemote, page, setSearchParams, viewMode])

  /** Пустая страница API при ещё непустой выборке — откат на предыдущую (например, удалили всё на последней) */
  useEffect(() => {
    if (viewMode !== 'remote') return
    if (remoteLoading) return
    if (remoteImages.length > 0) return
    if (remoteTotal <= 0) return
    if (page <= 1) return
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.set('page', String(page - 1))
        return p
      },
      { replace: true },
    )
  }, [viewMode, remoteLoading, remoteImages.length, remoteTotal, page, setSearchParams])

  useEffect(() => {
    if (!idParam) {
      if (viewer) {
        dispatch({ type: ACTIONS.CLOSE_VIEWER })
      }
      setViewerLoading(false)
      return
    }

    if (phase === STATES.LOADING && uploadPayload?.length) {
      return
    }

    if (phase === STATES.VIEWING && viewer && String(viewer.id) === idParam) {
      return
    }

    const pool = viewMode === 'local' ? localImages : remoteImages
    const found = pool.find((i) => String(i.id) === idParam)
    if (found) {
      const full = found.fullUrl ?? found.url
      dispatch({
        type: ACTIONS.OPEN_CARD,
        payload: { id: found.id, url: full, caption: found.caption },
      })
      setViewerLoading(false)
      return
    }

    if (viewMode === 'local') {
      setSearchParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          p.delete('id')
          return p
        },
        { replace: true },
      )
      return
    }

    if (/^\d+$/.test(idParam)) {
      let cancelled = false
      setViewerLoading(true)
      fetchPhotoById(Number(idParam))
        .then((photo) => {
          if (cancelled) return
          dispatch({
            type: ACTIONS.OPEN_CARD,
            payload: {
              id: photo.id,
              url: photo.fullUrl ?? photo.url,
              caption: photo.caption,
            },
          })
        })
        .catch(() => {
          if (cancelled) return
          setSearchParams(
            (prev) => {
              const p = new URLSearchParams(prev)
              p.delete('id')
              return p
            },
            { replace: true },
          )
        })
        .finally(() => {
          if (!cancelled) setViewerLoading(false)
        })
      return () => {
        cancelled = true
      }
    }

    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.delete('id')
        return p
      },
      { replace: true },
    )
  }, [idParam, localImages, remoteImages, phase, viewer, uploadPayload, viewMode, setSearchParams])

  const startUploadFromImages = (items) => {
    if (!items || !items.length) return
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.delete('id')
        return p
      },
      { replace: true },
    )
    dispatch({ type: ACTIONS.START_UPLOAD, payload: items })
  }

  useEffect(() => {
    if (phase !== STATES.LOADING || !uploadPayload?.length) return

    uploadSessionRef.current += 1
    const session = uploadSessionRef.current
    let cancelled = false

    processGalleryUpload(uploadPayload).then(
      (items) => {
        if (cancelled || session !== uploadSessionRef.current) return
        dispatch({ type: ACTIONS.UPLOAD_SUCCESS, payload: items })
      },
      (err) => {
        if (cancelled || session !== uploadSessionRef.current) return
        dispatch({
          type: ACTIONS.UPLOAD_ERROR,
          payload: err?.message ?? 'Ошибка загрузки.',
        })
      },
    )

    return () => {
      cancelled = true
    }
  }, [phase, uploadPayload])

  const openByImage = useCallback(
    (image) => {
      const isLocal = image.source === 'local'
      setSearchParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          p.set('id', String(image.id))
          if (isLocal) p.set('view', 'local')
          else p.delete('view')
          return p
        },
        { replace: false },
      )
    },
    [setSearchParams],
  )

  const closeViewer = useCallback(() => {
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        p.delete('id')
        return p
      },
      { replace: true },
    )
  }, [setSearchParams])

  const removeImage = useCallback(
    (id) => {
      if (idParam != null && String(idParam) === String(id)) {
        setSearchParams(
          (prev) => {
            const p = new URLSearchParams(prev)
            p.delete('id')
            return p
          },
          { replace: true },
        )
      }
      dispatch({ type: ACTIONS.DELETE_IMAGE, payload: id })
    },
    [idParam, setSearchParams],
  )

  const onPageChange = useCallback(
    (_e, value) => {
      setSearchParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          p.set('page', String(value))
          return p
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const onPageSizeChange = useCallback(
    (e) => {
      const v = Number(e.target.value)
      if (!Number.isFinite(v)) return
      setSearchParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          p.set('size', String(v))
          p.set('page', '1')
          return p
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const onViewModeChange = useCallback(
    (e) => {
      const v = e.target.value
      setSearchParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          if (v === 'local') p.set('view', 'local')
          else p.delete('view')
          p.delete('id')
          return p
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const ql = qParam.trim().toLowerCase()
  const filteredLocal = ql
    ? localImages.filter((i) => (i.caption ?? '').toLowerCase().includes(ql))
    : localImages

  const localSelectionTotal = filteredLocal.length
  const maxPageLocal = Math.max(1, Math.ceil(localSelectionTotal / pageSize) || 1)
  /** Иначе после API остаётся page=50, а своих фото 3 — срез пустой и «ничего не происходит» */
  const pageLocalClamped = Math.min(page, maxPageLocal)

  useEffect(() => {
    if (viewMode !== 'local') return
    if (localSelectionTotal === 0) return
    if (page > maxPageLocal) {
      setSearchParams(
        (prev) => {
          const p = new URLSearchParams(prev)
          p.set('page', String(maxPageLocal))
          return p
        },
        { replace: true },
      )
    }
  }, [viewMode, localSelectionTotal, maxPageLocal, page, setSearchParams])

  const images =
    viewMode === 'local'
      ? filteredLocal.slice(
          (pageLocalClamped - 1) * pageSize,
          pageLocalClamped * pageSize,
        )
      : remoteImages

  const paginationCount = viewMode === 'local' ? maxPageLocal : maxPageRemote
  const showPagination =
    viewMode === 'local' ? localSelectionTotal > 0 : remoteTotal > 0
  const isLoading = phase === STATES.LOADING
  const showGrid =
    images.length > 0 &&
    (phase === STATES.GRID || phase === STATES.VIEWING || phase === STATES.ERROR)

  const showEmpty =
    !remoteLoading &&
    !isLoading &&
    (viewMode === 'local' ? localSelectionTotal === 0 : images.length === 0) &&
    phase !== STATES.ERROR

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">
        Галерея
      </Typography>

      {phase === STATES.ERROR && error ? (
        <Alert severity="error" onClose={() => dispatch({ type: ACTIONS.DISMISS_ERROR })}>
          {error}
        </Alert>
      ) : null}

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} flexWrap="wrap">
        <TextField
          select
          size="small"
          label="Галерея"
          value={viewMode}
          onChange={onViewModeChange}
          SelectProps={{ native: true }}
          sx={{ minWidth: 200 }}
        >
          <option value="remote">С сервера (API)</option>
          <option value="local">Мои фото</option>
        </TextField>
        <TextField
          size="small"
          label="Поиск"
          value={searchDraft}
          onChange={(e) => setSearchDraft(e.target.value)}
          sx={{ minWidth: 220, flex: 1 }}
        />
        <TextField
          select
          size="small"
          label="На странице"
          value={pageSize}
          onChange={onPageSizeChange}
          SelectProps={{ native: true }}
          sx={{ width: 120 }}
        >
          {[8, 12, 16, 24].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </TextField>
        <GalleryCounter
          selectionTotal={viewMode === 'local' ? localSelectionTotal : remoteTotal}
          extra={
            viewMode === 'local' && ql && localImages.length !== localSelectionTotal
              ? `всего моих: ${localImages.length}`
              : viewMode === 'remote' && localImages.length > 0
                ? `моих отдельно: ${localImages.length}`
                : null
          }
        />
        <AddImageForm
          onImagesReady={startUploadFromImages}
          disabled={isLoading || (viewMode === 'remote' && remoteLoading)}
        />
      </Stack>

      {remoteLoading && !isLoading && viewMode === 'remote' ? (
        <Stack direction="row" alignItems="center" gap={1}>
          <CircularProgress size={24} />
          <Typography variant="body2">Обновление списка…</Typography>
        </Stack>
      ) : null}

      {isLoading ? (
        <Stack direction="row" alignItems="center" gap={1}>
          <CircularProgress size={24} />
          <Typography variant="body2">Загрузка…</Typography>
        </Stack>
      ) : showEmpty ? (
        <Typography variant="body2" color="text.secondary">
          {viewMode === 'local'
            ? 'Нет своих фото. Нажмите «Добавить» или смените поиск.'
            : 'Нет изображений. Попробуйте изменить поиск или страницу.'}
        </Typography>
      ) : showGrid ? (
        <Box
          sx={{
            display: 'grid',
            gap: 1,
            gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
          }}
        >
          {images.map((img) => (
            <ImageItem key={img.id} image={img} onOpen={openByImage} onRemove={removeImage} />
          ))}
        </Box>
      ) : null}

      {showPagination ? (
        <Stack alignItems="center" spacing={1}>
          <Pagination
            page={Math.min(page, paginationCount)}
            count={paginationCount}
            onChange={onPageChange}
            color="primary"
            showFirstButton
            showLastButton
          />
        </Stack>
      ) : null}

      <Dialog open={Boolean(idParam) && (phase === STATES.VIEWING || viewerLoading)} onClose={closeViewer}>
        <DialogContent>
          {viewerLoading || !viewer || String(viewer.id) !== idParam ? (
            <Stack alignItems="center" py={4} minWidth={200}>
              <CircularProgress />
            </Stack>
          ) : (
            <>
              <img
                src={viewer.url}
                alt={viewer.caption}
                style={{ maxWidth: '100%', height: 'auto', display: 'block' }}
              />
              <Typography variant="body2" sx={{ mt: 1 }}>
                {viewer.caption}
              </Typography>
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={closeViewer}>Закрыть</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  )
}
