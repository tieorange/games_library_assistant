import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

export type VirtualGridProps<T> = {
  items: T[]
  renderItem: (item: T, index: number) => React.ReactNode
  itemKey?: (index: number, item: T) => React.Key
  columnMinWidth?: number
  rowHeight?: number
  gap?: number
  overscan?: number
  className?: string
}

/**
 * Windowed virtualized grid (no deps).
 * - Computes column count from container width and columnMinWidth+gap using [TypeScript.ResizeObserver()](webapp/src/ui/components/VirtualGrid.tsx:1)
 * - Renders only visible rows with overscan
 * - Absolutely positions cells inside a tall inner container
 * - Passive scroll listener for smoothness
 * - Wrapped with [TypeScript.React.memo()](webapp/src/ui/components/VirtualGrid.tsx:1)
 */
function VirtualGridInner<T>(props: VirtualGridProps<T>) {
  const {
    items,
    renderItem,
    itemKey,
    columnMinWidth = 320,
    rowHeight = 360,
    gap = 16,
    overscan = 2,
    className,
  } = props

  const containerRef = useRef<HTMLDivElement | null>(null)
  const [viewport, setViewport] = useState<{ width: number; height: number }>(() => ({ width: 0, height: 0 }))
  const [scrollTop, setScrollTop] = useState(0)

  // Observe container size (both width and height) using [TypeScript.ResizeObserver()](webapp/src/ui/components/VirtualGrid.tsx:1)
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver(entries => {
      const cr = entries[0]?.contentRect
      if (cr) {
        setViewport(v => {
          const nw = Math.max(0, Math.floor(cr.width))
          const nh = Math.max(0, Math.floor(cr.height))
          if (v.width === nw && v.height === nh) return v
          return { width: nw, height: nh }
        })
      }
    })
    ro.observe(el)
    return () => {
      ro.disconnect()
    }
  }, [])

  // Passive scroll listener
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const onScroll = () => {
      // Reads only
      setScrollTop(el.scrollTop)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScroll)
    }
  }, [])

  // Compute columns
  const columnCount = useMemo(() => {
    const W = viewport.width
    if (W <= 0) return 1
    const step = columnMinWidth + gap
    // count is how many min-width slots fit; ensure at least 1
    const count = Math.max(1, Math.floor((W + gap) / step))
    return count
  }, [viewport.width, columnMinWidth, gap])

  const columnWidth = useMemo(() => {
    // distribute remaining space minus gaps evenly
    const totalGaps = gap * Math.max(0, columnCount - 1)
    const w = Math.max(0, viewport.width - totalGaps)
    return columnCount > 0 ? Math.floor(w / columnCount) : viewport.width
  }, [viewport.width, columnCount, gap])

  // Inner width in px for the grid (columns + inter-column gaps)
  const innerWidth = useMemo(() => {
    const gaps = gap * Math.max(0, columnCount - 1)
    return columnCount > 0 ? columnCount * columnWidth + gaps : 0
  }, [columnCount, columnWidth, gap])

  // Left pad to center the grid content within the container
  const leftPad = useMemo(() => {
    const W = viewport.width
    return Math.max(0, Math.floor((W - innerWidth) / 2))
  }, [viewport.width, innerWidth])

  const totalRows = useMemo(() => {
    return columnCount > 0 ? Math.ceil(items.length / columnCount) : 0
  }, [items.length, columnCount])

  const rowStep = rowHeight + gap

  const { startRow, endRow } = useMemo(() => {
    if (rowStep <= 0 || viewport.height <= 0) {
      return { startRow: 0, endRow: -1 }
    }
    const rawStart = Math.floor(scrollTop / rowStep)
    const rawEnd = Math.floor((scrollTop + viewport.height) / rowStep)
    // overscan
    const s = Math.max(0, rawStart - overscan)
    const e = Math.min(Math.max(-1, totalRows - 1), rawEnd + overscan)
    return { startRow: s, endRow: e }
  }, [scrollTop, rowStep, viewport.height, totalRows, overscan])

  const innerHeight = useMemo(() => {
    if (totalRows <= 0) return 0
    // rows * height + gaps between rows
    return totalRows * rowHeight + Math.max(0, totalRows - 1) * gap
  }, [totalRows, rowHeight, gap])

  // Visible item indices
  const range = useMemo(() => {
    if (startRow > endRow || totalRows === 0 || columnCount === 0) return { start: 0, end: 0 }
    const start = startRow * columnCount
    const end = Math.min(items.length, (endRow + 1) * columnCount)
    return { start, end }
  }, [startRow, endRow, totalRows, columnCount, items.length])

  const itemKeyGetter = useCallback(
    (index: number, item: T) => {
      return itemKey ? itemKey(index, item) : index
    },
    [itemKey]
  )

  // Styles typed with [TypeScript.CSSProperties()](webapp/src/ui/components/VirtualGrid.tsx:1)
  const containerStyle: React.CSSProperties = useMemo(
    () => ({
      position: 'relative',
      overflow: 'auto',
      height: '100%',
      width: '100%',
      boxSizing: 'border-box',
      willChange: 'transform',
      WebkitOverflowScrolling: 'touch',
    }),
    []
  )

  const innerStyle: React.CSSProperties = useMemo(
    () => ({
      position: 'relative',
      height: innerHeight,
      width: innerWidth,
      boxSizing: 'border-box',
    }),
    [innerHeight, innerWidth]
  )

  return (
    <div ref={containerRef} className={className} style={containerStyle}>
      <div style={innerStyle}>
        {Array.from({ length: Math.max(0, range.end - range.start) }).map((_, i) => {
          const index = range.start + i
          const item = items[index]
          if (item === undefined) return null
          const row = Math.floor(index / columnCount)
          const col = index % columnCount
          const top = row * (rowHeight + gap)
          const left = leftPad + col * (columnWidth + gap)

          const cellStyle: React.CSSProperties = {
            position: 'absolute',
            top,
            left,
            width: columnWidth,
            height: rowHeight,
            willChange: 'transform',
          }

          return (
            <div key={itemKeyGetter(index, item)} style={cellStyle}>
              {renderItem(item, index)}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export const VirtualGrid = React.memo(VirtualGridInner) // [TypeScript.React.memo()](webapp/src/ui/components/VirtualGrid.tsx:1)

export default VirtualGrid