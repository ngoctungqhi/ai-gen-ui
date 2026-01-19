// Session Types
export interface Session {
    id: string;
    userId?: string;
    projectIndexId: string;
    sandboxId?: string;
    status: 'active' | 'idle' | 'closed';
    createdAt: Date;
    lastActivityAt: Date;
}

export interface SessionMessage {
    sessionId: string;
    message: import('./ai').AIMessage;
}

// WebSocket Events
export type WSEventType =
    | 'session:created'
    | 'session:updated'
    | 'sandbox:status'
    | 'preview:update'
    | 'build:log'
    | 'ai:thinking'
    | 'ai:plan'
    | 'ai:step_complete'
    | 'ai:complete'
    | 'ai:error'
    | 'file:changed';

export interface WSEvent<T = unknown> {
    type: WSEventType;
    sessionId: string;
    timestamp: Date;
    data: T;
}

// API Response Types
export interface ApiResponse<T> {
    success: boolean;
    data?: T;
    error?: {
        code: string;
        message: string;
        details?: unknown;
    };
}

export interface PaginatedResponse<T> {
    items: T[];
    total: number;
    page: number;
    pageSize: number;
    hasMore: boolean;
}
