import React from 'react'

type Props = {
  children?: React.ReactNode
  fallback?: React.ReactNode
}

type State = {
  hasError: boolean
  error?: any
}

// Use 'any' on the exported symbol to satisfy our minimal shims and allow JSX usage.
const ErrorBoundaryImpl = class extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(error: any): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: any, errorInfo: any) {
    // eslint-disable-next-line no-console
    console.error('Unhandled error:', error, errorInfo)
  }

  private handleReload = () => {
    try {
      if (typeof window !== 'undefined') {
        window.location.reload()
        return
      }
    } catch {
      // ignore
    }
    this.setState({ hasError: false, error: undefined })
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback
      return (
        <div className="max-w-xl mx-auto my-10 p-4 border rounded bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-100">
          <div className="text-lg font-semibold mb-1">Something went wrong</div>
          <div className="text-sm mb-3">The UI encountered an unexpected error. You can try reloading the page.</div>
          <div className="flex items-center gap-2">
            <button
              onClick={this.handleReload}
              className="px-3 py-1.5 rounded bg-red-600 text-white"
            >
              Reload
            </button>
            {this.state.error?.message ? (
              <span className="text-xs opacity-80 truncate" title={String(this.state.error?.message)}>
                {String(this.state.error?.message)}
              </span>
            ) : null}
          </div>
        </div>
      )
    }
    return this.props.children as any
  }
}

export const ErrorBoundary: any = ErrorBoundaryImpl
export default ErrorBoundaryImpl as any