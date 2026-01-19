'use client'

import { useState, useEffect } from 'react'
import { RefreshCw, ExternalLink, AlertTriangle, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Socket } from 'socket.io-client'
import type { Session } from '@repo-gen/types'

interface PreviewPanelProps {
  url: string | null
  session: Session | null
  socket: Socket | null
}

export function PreviewPanel({ url, session, socket }: PreviewPanelProps) {
  const [isLoading, setIsLoading] = useState(true)
  const [hasError, setHasError] = useState(false)
  const [key, setKey] = useState(0)
  
  // Listen for preview updates
  useEffect(() => {
    if (!socket || !session) return
    
    socket.on('preview:refresh', () => {
      handleRefresh()
    })
    
    socket.on('file:changed', () => {
      // Auto-refresh on file changes
      setTimeout(handleRefresh, 500)
    })
    
    return () => {
      socket.off('preview:refresh')
      socket.off('file:changed')
    }
  }, [socket, session])
  
  const handleRefresh = () => {
    setIsLoading(true)
    setHasError(false)
    setKey(prev => prev + 1)
  }
  
  const handleLoad = () => {
    setIsLoading(false)
  }
  
  const handleError = () => {
    setIsLoading(false)
    setHasError(true)
  }
  
  if (!url) {
    return (
      <div className="flex-1 flex items-center justify-center bg-secondary/30">
        <div className="text-center text-muted-foreground">
          <AlertTriangle className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>Preview not available</p>
          <p className="text-sm mt-1">Start the dev server to see preview</p>
        </div>
      </div>
    )
  }
  
  return (
    <div className="flex-1 flex flex-col bg-secondary/30">
      {/* Toolbar */}
      <div className="flex items-center gap-2 p-2 border-b border-border bg-background">
        <Button
          variant="ghost"
          size="icon"
          onClick={handleRefresh}
          disabled={isLoading}
        >
          <RefreshCw className={cn('h-4 w-4', isLoading && 'animate-spin')} />
        </Button>
        
        <div className="flex-1 flex items-center gap-2 px-3 py-1.5 bg-secondary rounded-md">
          <span className="text-xs text-muted-foreground truncate">{url}</span>
        </div>
        
        <Button
          variant="ghost"
          size="icon"
          onClick={() => window.open(url, '_blank')}
        >
          <ExternalLink className="h-4 w-4" />
        </Button>
      </div>
      
      {/* Preview Frame */}
      <div className="flex-1 relative">
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80 z-10">
            <div className="text-center">
              <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2 text-primary" />
              <p className="text-sm text-muted-foreground">Loading preview...</p>
            </div>
          </div>
        )}
        
        {hasError && !isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-background z-10">
            <div className="text-center text-muted-foreground">
              <AlertTriangle className="h-12 w-12 mx-auto mb-4 text-destructive" />
              <p className="font-medium">Failed to load preview</p>
              <p className="text-sm mt-1">Make sure the dev server is running</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={handleRefresh}
              >
                Try Again
              </Button>
            </div>
          </div>
        )}
        
        <iframe
          key={key}
          src={url}
          className="w-full h-full border-0"
          onLoad={handleLoad}
          onError={handleError}
          sandbox="allow-scripts allow-same-origin allow-forms"
        />
      </div>
    </div>
  )
}
