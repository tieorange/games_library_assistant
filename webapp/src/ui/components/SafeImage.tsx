import React from 'react'

export type SafeImageProps = {
  src?: string
  alt: string
  className?: string
  fallbackKey?: string
  referrerPolicy?: React.ImgHTMLAttributes<HTMLImageElement>['referrerPolicy']
  loading?: React.ImgHTMLAttributes<HTMLImageElement>['loading']
}

function initialsFrom(text: string) {
  const parts = (text || '').trim().split(/\s+/).filter(Boolean).slice(0, 2)
  if (!parts.length) return '?'
  return parts.map(p => p[0]!.toUpperCase()).join('')
}

export function SafeImage({
  src,
  alt,
  className,
  fallbackKey,
  referrerPolicy = 'no-referrer',
  loading = 'lazy',
}: SafeImageProps) {
  const [error, setError] = React.useState(false)
  const initials = React.useMemo(() => initialsFrom(fallbackKey || alt), [fallbackKey, alt])

  if (!src || error) {
    return (
      <div className={(className || '') + ' rounded bg-gradient-to-br from-gray-200 to-gray-300 dark:from-gray-700 dark:to-gray-800 flex items-center justify-center select-none'}>
        <span className="text-sm font-semibold text-gray-600 dark:text-gray-300">{initials}</span>
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      referrerPolicy={referrerPolicy}
      loading={loading}
      decoding="async"
      onError={() => setError(true)}
    />
  )
}

export default SafeImage