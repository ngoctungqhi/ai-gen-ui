'use client'

import { useState } from 'react'
import { ChevronRight, ChevronDown, File, Folder, FolderOpen } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { FileNode } from '@repo-gen/types'

interface FileTreeProps {
  nodes: FileNode[]
  selectedFile: string | null
  onSelectFile: (path: string) => void
  level?: number
}

const FILE_ICONS: Record<string, string> = {
  '.tsx': '⚛️',
  '.ts': '📘',
  '.jsx': '⚛️',
  '.js': '📒',
  '.css': '🎨',
  '.json': '📋',
  '.md': '📝',
  '.html': '🌐',
  '.svg': '🖼️',
  '.png': '🖼️',
  '.jpg': '🖼️',
}

export function FileTree({ 
  nodes, 
  selectedFile, 
  onSelectFile, 
  level = 0 
}: FileTreeProps) {
  return (
    <div className="select-none">
      {nodes.map((node) => (
        <FileTreeNode
          key={node.path}
          node={node}
          level={level}
          selectedFile={selectedFile}
          onSelectFile={onSelectFile}
        />
      ))}
    </div>
  )
}

interface FileTreeNodeProps {
  node: FileNode
  level: number
  selectedFile: string | null
  onSelectFile: (path: string) => void
}

function FileTreeNode({ 
  node, 
  level, 
  selectedFile, 
  onSelectFile 
}: FileTreeNodeProps) {
  const [isExpanded, setIsExpanded] = useState(level < 2)
  
  const isDirectory = node.type === 'directory'
  const isSelected = selectedFile === node.path
  
  const handleClick = () => {
    if (isDirectory) {
      setIsExpanded(!isExpanded)
    } else {
      onSelectFile(node.path)
    }
  }
  
  const getIcon = () => {
    if (isDirectory) {
      return isExpanded ? (
        <FolderOpen className="h-4 w-4 text-yellow-500" />
      ) : (
        <Folder className="h-4 w-4 text-yellow-500" />
      )
    }
    
    const ext = node.extension || ''
    const emoji = FILE_ICONS[ext]
    if (emoji) {
      return <span className="text-sm">{emoji}</span>
    }
    
    return <File className="h-4 w-4 text-muted-foreground" />
  }
  
  return (
    <div>
      <div
        className={cn(
          'flex items-center gap-1 py-1 px-2 cursor-pointer hover:bg-accent/50 transition-colors',
          isSelected && 'bg-accent text-accent-foreground',
        )}
        style={{ paddingLeft: `${level * 12 + 8}px` }}
        onClick={handleClick}
      >
        {isDirectory && (
          <span className="w-4 h-4 flex items-center justify-center">
            {isExpanded ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
          </span>
        )}
        {!isDirectory && <span className="w-4" />}
        
        <span className="flex items-center justify-center w-4 h-4">
          {getIcon()}
        </span>
        
        <span className="text-sm truncate flex-1">
          {node.name}
        </span>
      </div>
      
      {isDirectory && isExpanded && node.children && (
        <FileTree
          nodes={node.children}
          level={level + 1}
          selectedFile={selectedFile}
          onSelectFile={onSelectFile}
        />
      )}
    </div>
  )
}
