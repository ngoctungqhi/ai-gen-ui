import { v4 as uuidv4 } from 'uuid';
import type { FileNode } from '@repo-gen/types';

/**
 * Generate a unique ID
 */
export function generateId(): string {
    return uuidv4();
}

/**
 * Sleep for specified milliseconds
 */
export function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Retry a function with exponential backoff
 */
export async function retry<T>(
    fn: () => Promise<T>,
    maxRetries: number = 3,
    delay: number = 1000
): Promise<T> {
    let lastError: Error | undefined;

    for (let i = 0; i < maxRetries; i++) {
        try {
            return await fn();
        } catch (error) {
            lastError = error as Error;
            if (i < maxRetries - 1) {
                await sleep(delay * Math.pow(2, i));
            }
        }
    }

    throw lastError;
}

/**
 * Get file extension from path
 */
export function getFileExtension(path: string): string {
    const lastDot = path.lastIndexOf('.');
    return lastDot === -1 ? '' : path.substring(lastDot);
}

/**
 * Get file name from path
 */
export function getFileName(path: string): string {
    const lastSlash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
    return lastSlash === -1 ? path : path.substring(lastSlash + 1);
}

/**
 * Get directory path from file path
 */
export function getDirPath(path: string): string {
    const lastSlash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
    return lastSlash === -1 ? '' : path.substring(0, lastSlash);
}

/**
 * Normalize path separators to forward slashes
 */
export function normalizePath(path: string): string {
    return path.replace(/\\/g, '/');
}

/**
 * Check if path is inside base directory
 */
export function isPathInside(childPath: string, parentPath: string): boolean {
    const normalizedChild = normalizePath(childPath);
    const normalizedParent = normalizePath(parentPath);
    return normalizedChild.startsWith(normalizedParent + '/') || normalizedChild === normalizedParent;
}

/**
 * Convert flat file list to tree structure
 */
export function buildFileTree(paths: string[], basePath: string = ''): FileNode[] {
    const root: Map<string, FileNode> = new Map();

    for (const fullPath of paths) {
        const relativePath = basePath ? fullPath.replace(basePath, '').replace(/^[/\\]/, '') : fullPath;
        const parts = relativePath.split(/[/\\]/);

        let currentPath = '';
        let currentMap = root;

        for (let i = 0; i < parts.length; i++) {
            const part = parts[i];
            currentPath = currentPath ? `${currentPath}/${part}` : part;
            const isFile = i === parts.length - 1;

            if (!currentMap.has(part)) {
                const node: FileNode = {
                    name: part,
                    path: currentPath,
                    type: isFile ? 'file' : 'directory',
                    extension: isFile ? getFileExtension(part) : undefined,
                    children: isFile ? undefined : [],
                };
                currentMap.set(part, node);
            }

            const node = currentMap.get(part)!;
            if (!isFile && node.children) {
                const childMap = new Map<string, FileNode>();
                for (const child of node.children) {
                    childMap.set(child.name, child);
                }
                currentMap = childMap;
                node.children = Array.from(childMap.values());
            }
        }
    }

    return Array.from(root.values());
}

/**
 * Format bytes to human readable string
 */
export function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

/**
 * Debounce function
 */
export function debounce<T extends (...args: unknown[]) => unknown>(
    fn: T,
    delay: number
): (...args: Parameters<T>) => void {
    let timeoutId: NodeJS.Timeout;
    return (...args: Parameters<T>) => {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => fn(...args), delay);
    };
}

/**
 * Throttle function
 */
export function throttle<T extends (...args: unknown[]) => unknown>(
    fn: T,
    limit: number
): (...args: Parameters<T>) => void {
    let inThrottle = false;
    return (...args: Parameters<T>) => {
        if (!inThrottle) {
            fn(...args);
            inThrottle = true;
            setTimeout(() => (inThrottle = false), limit);
        }
    };
}
