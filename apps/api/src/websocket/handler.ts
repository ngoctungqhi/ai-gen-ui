import { Server as SocketIOServer, Socket } from 'socket.io';
import type { WSEvent } from '@repo-gen/types';

export function setupWebSocket(io: SocketIOServer): void {
    io.on('connection', (socket: Socket) => {
        console.log(`🔌 Client connected: ${socket.id}`);

        // Join session room
        socket.on('join:session', (sessionId: string) => {
            socket.join(sessionId);
            console.log(`📥 Socket ${socket.id} joined session ${sessionId}`);

            socket.emit('session:joined', { sessionId, socketId: socket.id });
        });

        // Leave session room
        socket.on('leave:session', (sessionId: string) => {
            socket.leave(sessionId);
            console.log(`📤 Socket ${socket.id} left session ${sessionId}`);
        });

        // Handle chat messages
        socket.on('chat:message', async (data: { sessionId: string; message: string }) => {
            const { sessionId, message } = data;

            // Broadcast to other clients in the session
            socket.to(sessionId).emit('chat:message', {
                type: 'user',
                content: message,
                timestamp: new Date(),
            });
        });

        // Handle file change notifications
        socket.on('file:changed', (data: { sessionId: string; path: string; action: string }) => {
            const { sessionId, path, action } = data;

            io.to(sessionId).emit('file:changed', {
                type: 'file:changed',
                sessionId,
                timestamp: new Date(),
                data: { path, action },
            } as WSEvent);
        });

        // Handle preview refresh requests
        socket.on('preview:refresh', (sessionId: string) => {
            io.to(sessionId).emit('preview:refresh', { sessionId });
        });

        // Handle disconnect
        socket.on('disconnect', () => {
            console.log(`🔌 Client disconnected: ${socket.id}`);
        });
    });
}

// Helper to emit events to a session
export function emitToSession(io: SocketIOServer, sessionId: string, event: WSEvent): void {
    io.to(sessionId).emit(event.type, event);
}
