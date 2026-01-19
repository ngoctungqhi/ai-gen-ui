'use client'

import { useState, useRef, useEffect } from 'react'
import { Send, Loader2, Sparkles, CheckCircle2, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { CodeBlock } from './code-block'
import type { Socket } from 'socket.io-client'
import type { Session, ProjectIndex, AIMessage, ExecutionPlan } from '@repo-gen/types'

interface ChatPanelProps {
  session: Session | null
  projectIndex: ProjectIndex | null
  socket: Socket | null
  onFileChange: () => void
}

interface Message {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: Date
  status?: 'thinking' | 'planning' | 'executing' | 'complete' | 'error'
  plan?: ExecutionPlan
  codeBlocks?: Array<{ path: string; content: string }>
}

export function ChatPanel({ 
  session, 
  projectIndex, 
  socket,
  onFileChange 
}: ChatPanelProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: 'Xin chào! Tôi là REPO-GEN AI. Tôi có thể giúp bạn tạo pages, components, và features mới cho dự án React của bạn. Hãy mô tả những gì bạn muốn xây dựng!',
      timestamp: new Date(),
    },
  ])
  const [input, setInput] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)
  const [currentStatus, setCurrentStatus] = useState<string>('')
  
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  
  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])
  
  // Listen for AI events
  useEffect(() => {
    if (!socket || !session) return
    
    socket.on('ai:thinking', (data: { status: string }) => {
      setCurrentStatus(data.status)
    })
    
    socket.on('ai:plan', (data: { plan: ExecutionPlan }) => {
      setMessages(prev => {
        const lastMsg = prev[prev.length - 1]
        if (lastMsg?.role === 'assistant' && lastMsg.status === 'thinking') {
          return [
            ...prev.slice(0, -1),
            { ...lastMsg, status: 'planning', plan: data.plan },
          ]
        }
        return prev
      })
    })
    
    socket.on('ai:step_complete', (data: { step: unknown }) => {
      setCurrentStatus(`Step completed: ${(data.step as { description: string }).description}`)
      onFileChange()
    })
    
    socket.on('ai:complete', (data: { success: boolean }) => {
      setIsProcessing(false)
      setCurrentStatus('')
      
      setMessages(prev => {
        const lastMsg = prev[prev.length - 1]
        if (lastMsg?.role === 'assistant') {
          return [
            ...prev.slice(0, -1),
            { 
              ...lastMsg, 
              status: data.success ? 'complete' : 'error',
              content: data.success 
                ? lastMsg.content + '\n\n✅ Đã hoàn thành! Các file đã được tạo/cập nhật.'
                : lastMsg.content + '\n\n❌ Có lỗi xảy ra trong quá trình thực thi.',
            },
          ]
        }
        return prev
      })
      
      onFileChange()
    })
    
    socket.on('ai:error', (data: { error: string }) => {
      setIsProcessing(false)
      setCurrentStatus('')
      
      setMessages(prev => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'system',
          content: `❌ Error: ${data.error}`,
          timestamp: new Date(),
          status: 'error',
        },
      ])
    })
    
    return () => {
      socket.off('ai:thinking')
      socket.off('ai:plan')
      socket.off('ai:step_complete')
      socket.off('ai:complete')
      socket.off('ai:error')
    }
  }, [socket, session, onFileChange])
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!input.trim() || !session || isProcessing) return
    
    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input.trim(),
      timestamp: new Date(),
    }
    
    const assistantMessage: Message = {
      id: (Date.now() + 1).toString(),
      role: 'assistant',
      content: '',
      timestamp: new Date(),
      status: 'thinking',
    }
    
    setMessages(prev => [...prev, userMessage, assistantMessage])
    setInput('')
    setIsProcessing(true)
    
    try {
      const response = await fetch('http://localhost:4000/api/ai/prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: session.id,
          prompt: input.trim(),
          projectIndex,
        }),
      })
      
      const result = await response.json()
      
      if (!result.success) {
        throw new Error(result.error?.message || 'Unknown error')
      }
    } catch (error) {
      setIsProcessing(false)
      setMessages(prev => [
        ...prev.slice(0, -1),
        {
          id: Date.now().toString(),
          role: 'assistant',
          content: `❌ Lỗi: ${(error as Error).message}`,
          timestamp: new Date(),
          status: 'error',
        },
      ])
    }
  }
  
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit(e)
    }
  }
  
  return (
    <div className="flex flex-col h-full">
      {/* Messages */}
      <div className="flex-1 overflow-auto p-4 space-y-4">
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} />
        ))}
        
        {isProcessing && currentStatus && (
          <div className="flex items-center gap-2 text-muted-foreground animate-pulse">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-sm">{currentStatus}</span>
          </div>
        )}
        
        <div ref={messagesEndRef} />
      </div>
      
      {/* Input */}
      <div className="border-t border-border p-4">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <div className="flex-1 relative">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Mô tả tính năng bạn muốn tạo..."
              disabled={isProcessing}
              className={cn(
                'w-full resize-none rounded-lg border border-input bg-background px-4 py-3',
                'text-sm placeholder:text-muted-foreground',
                'focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent',
                'disabled:opacity-50 disabled:cursor-not-allowed',
                'min-h-[80px] max-h-[200px]'
              )}
              rows={3}
            />
          </div>
          
          <Button
            type="submit"
            disabled={!input.trim() || isProcessing}
            className="self-end"
            size="lg"
          >
            {isProcessing ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Send className="h-5 w-5" />
            )}
          </Button>
        </form>
        
        <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          <Sparkles className="h-3 w-3" />
          <span>Ví dụ: "Tạo trang About với component Card" hoặc "Thêm form liên hệ"</span>
        </div>
      </div>
    </div>
  )
}

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === 'user'
  const isSystem = message.role === 'system'
  
  return (
    <div
      className={cn(
        'flex animate-fade-in',
        isUser ? 'justify-end' : 'justify-start'
      )}
    >
      <div
        className={cn(
          'max-w-[80%] rounded-2xl px-4 py-3',
          isUser && 'bg-primary text-primary-foreground',
          !isUser && !isSystem && 'bg-secondary',
          isSystem && 'bg-destructive/10 text-destructive-foreground w-full text-center'
        )}
      >
        {message.status === 'thinking' && (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Đang phân tích...</span>
          </div>
        )}
        
        {message.status === 'planning' && message.plan && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <span className="font-medium">Kế hoạch thực thi:</span>
            </div>
            <ul className="space-y-1 text-sm">
              {message.plan.steps.map((step, i) => (
                <li key={step.id} className="flex items-start gap-2">
                  <span className="text-muted-foreground">{i + 1}.</span>
                  <span>{step.description}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        
        {message.status === 'complete' && (
          <div className="flex items-start gap-2">
            <CheckCircle2 className="h-5 w-5 text-green-500 flex-shrink-0 mt-0.5" />
            <div className="whitespace-pre-wrap">{message.content}</div>
          </div>
        )}
        
        {message.status === 'error' && (
          <div className="flex items-start gap-2">
            <AlertCircle className="h-5 w-5 text-destructive flex-shrink-0 mt-0.5" />
            <div className="whitespace-pre-wrap">{message.content}</div>
          </div>
        )}
        
        {!message.status && (
          <div className="whitespace-pre-wrap">{message.content}</div>
        )}
      </div>
    </div>
  )
}
