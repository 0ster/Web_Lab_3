const BASE = 'https://jsonplaceholder.typicode.com/photos'

/** В API 5000 записей фото */
export const JSONPLACEHOLDER_PHOTOS_TOTAL = 5000

/**
 * JSONPlaceholder кладёт url/thumbnailUrl на via.placeholder.com — у многих они не грузятся (блокировки, сбои).
 * Картинки показываем через Lorem Picsum с фиксированным seed от id — одно и то же фото для той же записи API.
 */
function remoteImageUrls(id) {
  const seed = encodeURIComponent(`jph-${id}`)
  return {
    thumb: `https://picsum.photos/seed/${seed}/280/200`,
    full: `https://picsum.photos/seed/${seed}/1200/800`,
  }
}

export function mapPhoto(p) {
  const { thumb, full } = remoteImageUrls(p.id)
  return {
    id: p.id,
    url: thumb,
    thumbnailUrl: thumb,
    fullUrl: full,
    caption: p.title ?? '',
    source: 'remote',
  }
}

/**
 * @param {{ page: number; pageSize: number; q: string; excludeIds?: number[] }} opts
 * excludeIds — id, убранные пользователем из сетки; страница добирается со следующих записей API.
 * @returns {Promise<{ items: ReturnType<typeof mapPhoto>[]; total: number }>}
 */
export async function fetchPhotos({ page, pageSize, q, excludeIds = [] }) {
  const exclude = new Set(excludeIds.filter((id) => Number.isFinite(Number(id))).map(Number))
  const trimmed = q.trim()

  if (trimmed) {
    const res = await fetch(`${BASE}?_start=0&_limit=500`)
    if (!res.ok) throw new Error('Не удалось загрузить фотографии.')
    const all = await res.json()
    const ql = trimmed.toLowerCase()
    const filtered = all.filter(
      (p) => (p.title ?? '').toLowerCase().includes(ql) && !exclude.has(p.id),
    )
    const start = (page - 1) * pageSize
    const slice = filtered.slice(start, start + pageSize)
    return {
      items: slice.map(mapPhoto),
      total: filtered.length,
    }
  }

  const needSkip = (page - 1) * pageSize
  const needTake = pageSize
  let apiStart = 0
  let skipped = 0
  const collected = []
  const batchSize = Math.max(pageSize, 24)
  let safety = 0

  while (collected.length < needTake && apiStart < JSONPLACEHOLDER_PHOTOS_TOTAL && safety < 400) {
    safety += 1
    const res = await fetch(`${BASE}?_start=${apiStart}&_limit=${batchSize}`)
    if (!res.ok) throw new Error('Не удалось загрузить фотографии.')
    const raw = await res.json()
    if (!raw.length) break
    for (const p of raw) {
      if (exclude.has(p.id)) continue
      if (skipped < needSkip) {
        skipped += 1
        continue
      }
      collected.push(mapPhoto(p))
      if (collected.length >= needTake) break
    }
    apiStart += raw.length
  }

  const total = Math.max(0, JSONPLACEHOLDER_PHOTOS_TOTAL - exclude.size)
  return {
    items: collected,
    total,
  }
}

export async function fetchPhotoById(id) {
  const res = await fetch(`${BASE}/${id}`)
  if (!res.ok) throw new Error('Фото не найдено.')
  const p = await res.json()
  return mapPhoto(p)
}
