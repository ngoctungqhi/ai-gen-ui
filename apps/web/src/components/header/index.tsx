'use client'

import { Zap, Circle, RefreshCw, Github } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Session } from '@repo-gen/types'

interface HeaderProps {
  session: Session | null
  isConnected: boolean
  onRefresh: () => void
}

export function Header({ session, isConnected, onRefresh }: HeaderProps) {
  return (
    <header className="h-14 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex items-center justify-between h-full px-4">
        {/* Logo */}
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary/10">
            <Zap className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight">
              REPO-GEN <span className="text-primary">AI</span>
            </h1>
          </div>
        </div>
        
        {/* Center - Session Info */}
        {session && (
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <Github className="h-4 w-4" />
              <span>react-base</span>
            </div>
            <div className="flex items-center gap-2">
              <Circle 
                className={cn(
                  'h-2 w-2',
                  isConnected ? 'fill-green-500 text-green-500' : 'fill-red-500 text-red-500'
                )} 
              />
              <span>{isConnected ? 'Connected' : 'Disconnected'}</span>
            </div>
          </div>
        )}
        
        {/* Actions */}
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={onRefresh}
            title="Refresh file tree"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </header>
  )
}
