'use client'

import { useEffect, useState, useCallback } from 'react'
import { io, Socket } from 'socket.io-client'

const SOCKET_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

export function useSocket() {
    const [socket, setSocket] = useState<Socket | null>(null)
    const [isConnected, setIsConnected] = useState(false)

    useEffect(() => {
        const socketInstance = io(SOCKET_URL, {
            transports: ['websocket', 'polling'],
            autoConnect: true,
        })

        socketInstance.on('connect', () => {
            console.log('Socket connected:', socketInstance.id)
            setIsConnected(true)
        })

        socketInstance.on('disconnect', () => {
            console.log('Socket disconnected')
            setIsConnected(false)
        })

        socketInstance.on('connect_error', (error) => {
            console.error('Socket connection error:', error)
            setIsConnected(false)
        })

        setSocket(socketInstance)

        return () => {
            socketInstance.disconnect()
        }
    }, [])

    const emit = useCallback((event: string, data: unknown) => {
        if (socket) {
            socket.emit(event, data)
        }
    }, [socket])

    const on = useCallback((event: string, callback: (...args: unknown[]) => void) => {
        if (socket) {
            socket.on(event, callback)
            return () => socket.off(event, callback)
        }
        return () => { }
    }, [socket])

    return { socket, isConnected, emit, on }
}
