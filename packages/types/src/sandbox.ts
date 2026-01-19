// Sandbox Types
export type SandboxStatus =
    | 'creating'
    | 'ready'
    | 'running'
    | 'stopped'
    | 'error'
    | 'destroyed';

export interface Sandbox {
    id: string;
    sessionId: string;
    containerId: string;
    status: SandboxStatus;
    port: number;
    previewUrl: string;
    workDir: string;
    createdAt: Date;
    lastActivityAt: Date;
}

export interface SandboxConfig {
    baseImage: string;
    memoryLimit: string;
    cpuLimit: string;
    timeout: number;
    networkMode: string;
}

export interface FileOperation {
    type: 'create' | 'update' | 'delete' | 'rename';
    path: string;
    content?: string;
    newPath?: string;
}

export interface CommandResult {
    exitCode: number;
    stdout: string;
    stderr: string;
    duration: number;
}

export interface PreviewState {
    sandboxId: string;
    url: string;
    status: 'loading' | 'ready' | 'error' | 'building';
    error?: string;
    lastUpdated: Date;
}

export interface BuildLog {
    sandboxId: string;
    timestamp: Date;
    level: 'info' | 'warn' | 'error';
    message: string;
    source: 'vite' | 'typescript' | 'eslint' | 'system';
}
