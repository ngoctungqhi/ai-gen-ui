const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

interface ApiResponse<T> {
    success: boolean
    data?: T
    error?: {
        code: string
        message: string
    }
}

async function fetchApi<T>(
    endpoint: string,
    options: RequestInit = {}
): Promise<ApiResponse<T>> {
    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...options.headers,
            },
        })

        return await response.json()
    } catch (error) {
        return {
            success: false,
            error: {
                code: 'NETWORK_ERROR',
                message: (error as Error).message,
            },
        }
    }
}

export const api = {
    // Sessions
    createSession: () =>
        fetchApi('/api/sessions', { method: 'POST' }),

    getSession: (sessionId: string) =>
        fetchApi(`/api/sessions/${sessionId}`),

    deleteSession: (sessionId: string) =>
        fetchApi(`/api/sessions/${sessionId}`, { method: 'DELETE' }),

    // Files
    getFileTree: (sessionId: string) =>
        fetchApi(`/api/files/${sessionId}/tree`),

    readFile: (sessionId: string, path: string) =>
        fetchApi(`/api/files/${sessionId}/read?path=${encodeURIComponent(path)}`),

    writeFile: (sessionId: string, path: string, content: string) =>
        fetchApi(`/api/files/${sessionId}/write`, {
            method: 'POST',
            body: JSON.stringify({ path, content }),
        }),

    deleteFile: (sessionId: string, path: string) =>
        fetchApi(`/api/files/${sessionId}?path=${encodeURIComponent(path)}`, {
            method: 'DELETE',
        }),

    // AI
    sendPrompt: (sessionId: string, prompt: string, projectIndex: unknown) =>
        fetchApi('/api/ai/prompt', {
            method: 'POST',
            body: JSON.stringify({ sessionId, prompt, projectIndex }),
        }),

    getPlan: (prompt: string, projectIndex: unknown) =>
        fetchApi('/api/ai/plan', {
            method: 'POST',
            body: JSON.stringify({ prompt, projectIndex }),
        }),

    executePlan: (sessionId: string, plan: unknown) =>
        fetchApi('/api/ai/execute', {
            method: 'POST',
            body: JSON.stringify({ sessionId, plan }),
        }),
}
