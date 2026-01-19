'use client'

import { useState, useEffect, useRef } from 'react'
import { FileTree } from '@/components/file-tree'
import { ChatPanel } from '@/components/chat'
import { PreviewPanel } from '@/components/preview'
import { Header } from '@/components/header'
import { useSocket } from '@/lib/socket'
import type { Session, ProjectIndex, FileNode } from '@repo-gen/types'

export default function Home() {
  const [session, setSession] = useState<Session | null>(null)
  const [projectIndex, setProjectIndex] = useState<ProjectIndex | null>(null)
  const [fileTree, setFileTree] = useState<FileNode[]>([])
  const [selectedFile, setSelectedFile] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  
  const { socket, isConnected } = useSocket()
  const initialized = useRef(false)
  
  // Initialize session on mount (with guard against React Strict Mode double-invoke)
  useEffect(() => {
    if (initialized.current) return
    initialized.current = true
    initSession()
  }, [])
  
  // Join session room when socket connects
  useEffect(() => {
    if (socket && session) {
      socket.emit('join:session', session.id)
      
      // Listen for file changes
      socket.on('file:changed', (event) => {
        console.log('File changed:', event)
        refreshFileTree()
      })
      
      return () => {
        socket.off('file:changed')
      }
    }
  }, [socket, session])
  
  const initSession = async () => {
    try {
      setIsLoading(true)
      
      const response = await fetch('http://localhost:4000/api/sessions', {
        method: 'POST',
      })
      
      const result = await response.json()
      
      if (result.success) {
        setSession(result.data.session)
        setProjectIndex(result.data.projectIndex)
        setFileTree(result.data.projectIndex.fileTree)
        setPreviewUrl(result.data.sandbox.previewUrl)
      } else {
        console.error('Failed to create session:', result.error)
      }
    } catch (error) {
      console.error('Failed to initialize session:', error)
    } finally {
      setIsLoading(false)
    }
  }
  
  const refreshFileTree = async () => {
    if (!session) return
    
    try {
      const response = await fetch(`http://localhost:4000/api/files/${session.id}/tree`)
      const result = await response.json()
      
      if (result.success) {
        setFileTree(result.data)
      }
    } catch (error) {
      console.error('Failed to refresh file tree:', error)
    }
  }
  
  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <h2 className="text-xl font-semibold">Initializing REPO-GEN AI...</h2>
          <p className="text-muted-foreground mt-2">Cloning repository and setting up workspace</p>
        </div>
      </div>
    )
  }
  
  return (
    <div className="h-screen flex flex-col overflow-hidden">
      <Header 
        session={session} 
        isConnected={isConnected}
        onRefresh={refreshFileTree}
      />
      
      <div className="flex-1 flex overflow-hidden">
        {/* Left Panel - File Tree */}
        <div className="w-64 border-r border-border flex flex-col">
          <div className="p-3 border-b border-border">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
              Explorer
            </h2>
          </div>
          <div className="flex-1 overflow-auto">
            <FileTree 
              nodes={fileTree}
              selectedFile={selectedFile}
              onSelectFile={setSelectedFile}
            />
          </div>
        </div>
        
        {/* Center Panel - Chat */}
        <div className="w-[480px] flex flex-col min-w-0">
          <ChatPanel 
            session={session}
            projectIndex={projectIndex}
            socket={socket}
            onFileChange={refreshFileTree}
          />
        </div>
        
        {/* Right Panel - Preview */}
        <div className="flex-1 border-l border-border flex flex-col">
          <div className="p-3 border-b border-border flex items-center justify-between">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
              Preview
            </h2>
            {previewUrl && (
              <a 
                href={previewUrl} 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-xs text-primary hover:underline"
              >
                Open in new tab →
              </a>
            )}
          </div>
          <PreviewPanel 
            url={previewUrl}
            session={session}
            socket={socket}
          />
        </div>
      </div>
    </div>
  )
}
