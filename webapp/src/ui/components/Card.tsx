import React from 'react'

export type GameCardProps = {
  id?: string
  title: string
  imageUrl?: string
  platform?: string
  storeUrl?: string
  tags?: string[]
  footer?: React.ReactNode
  right?: React.ReactNode
  className?: string
}

/**
 * Game card with thumbnail, title, tags, platform badge, store link.
 * Uses referrerPolicy="no-referrer" and loading="lazy" for images.
 */
export function Card({
  title,
  imageUrl,
  platform,
  storeUrl,
  tags = [],
  footer,
  right,
  className,
}: GameCardProps) {
  const [imgError, setImgError] = React.useState(false)
  const initials = React.useMemo(() => {
    return title
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]!.toUpperCase())
      .join('')
  }, [title])
  return (
    <article className={`bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden flex gap-3 p-3 ${className || ''}`}>
      {imageUrl && !imgError ? (
        <img
          src={imageUrl}
          alt={title}
          className="w-20 h-20 sm:w-24 sm:h-24 object-cover rounded"
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgError(true)}
        />
      ) : (
        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded bg-gradient-to-br from-gray-200 to-gray-300 dark:from-gray-700 dark:to-gray-800 flex items-center justify-center select-none">
          <span className="text-sm font-semibold text-gray-600 dark:text-gray-300">{initials}</span>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold truncate">{title}</h3>
          {right}
        </div>
        <div className="mt-0.5 flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
          {platform && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
              {platform}
            </span>
          )}
          {storeUrl && (
            <a
              href={storeUrl}
              target="_blank"
              rel="noreferrer"
              className="text-blue-600 dark:text-blue-400 underline truncate"
              title="Open store page"
            >
              Store
            </a>
          )}
        </div>
        {tags.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {tags.slice(0, 6).map((t) => (
              <span
                key={t}
                className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300"
                title={t}
              >
                {t}
              </span>
            ))}
            {tags.length > 6 && (
              <span className="text-[11px] text-gray-500 dark:text-gray-400">+{tags.length - 6} more</span>
            )}
          </div>
        )}
        {footer && <div className="mt-2 text-xs text-gray-600 dark:text-gray-300">{footer}</div>}
      </div>
    </article>
  )
}