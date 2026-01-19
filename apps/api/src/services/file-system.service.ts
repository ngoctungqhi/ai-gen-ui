import { promises as fs } from 'fs';
import path from 'path';
import { normalizePath, buildFileTree } from '@repo-gen/shared';
import type { FileNode } from '@repo-gen/types';

const REPOS_DIR = process.env.REPOS_DIR || './data/repos';

export class FileSystemService {
    /**
     * Get the workspace directory for a session
     */
    private getWorkDir(sessionId: string): string {
        return path.join(REPOS_DIR, sessionId);
    }

    /**
     * Resolve and validate a path within the session workspace
     */
    private resolvePath(sessionId: string, relativePath: string): string {
        const workDir = this.getWorkDir(sessionId);
        const fullPath = path.resolve(workDir, relativePath);

        // Security: Ensure path is within workspace
        if (!fullPath.startsWith(path.resolve(workDir))) {
            throw new Error('Path traversal not allowed');
        }

        return fullPath;
    }

    /**
     * List directory contents
     */
    async listDir(sessionId: string, relativePath: string = ''): Promise<FileNode[]> {
        const dirPath = this.resolvePath(sessionId, relativePath);

        try {
            const entries = await fs.readdir(dirPath, { withFileTypes: true });
            const nodes: FileNode[] = [];

            for (const entry of entries) {
                if (entry.name.startsWith('.') || entry.name === 'node_modules') {
                    continue;
                }

                const entryPath = path.join(relativePath, entry.name);

                if (entry.isDirectory()) {
                    nodes.push({
                        name: entry.name,
                        path: normalizePath(entryPath),
                        type: 'directory',
                    });
                } else {
                    const stats = await fs.stat(path.join(dirPath, entry.name));
                    nodes.push({
                        name: entry.name,
                        path: normalizePath(entryPath),
                        type: 'file',
                        size: stats.size,
                        extension: path.extname(entry.name),
                    });
                }
            }

            return nodes.sort((a, b) => {
                if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
                return a.name.localeCompare(b.name);
            });
        } catch (error) {
            throw new Error(`Failed to list directory: ${(error as Error).message}`);
        }
    }

    /**
     * Read file content
     */
    async readFile(sessionId: string, relativePath: string): Promise<string> {
        const filePath = this.resolvePath(sessionId, relativePath);

        try {
            const content = await fs.readFile(filePath, 'utf-8');
            return content;
        } catch (error) {
            throw new Error(`Failed to read file: ${(error as Error).message}`);
        }
    }

    /**
     * Write file content (creates directories if needed)
     */
    async writeFile(sessionId: string, relativePath: string, content: string): Promise<void> {
        const filePath = this.resolvePath(sessionId, relativePath);
        const dirPath = path.dirname(filePath);

        try {
            // Ensure directory exists
            await fs.mkdir(dirPath, { recursive: true });

            // Write file
            await fs.writeFile(filePath, content, 'utf-8');
        } catch (error) {
            throw new Error(`Failed to write file: ${(error as Error).message}`);
        }
    }

    /**
     * Delete file
     */
    async deleteFile(sessionId: string, relativePath: string): Promise<void> {
        const filePath = this.resolvePath(sessionId, relativePath);

        try {
            await fs.unlink(filePath);
        } catch (error) {
            throw new Error(`Failed to delete file: ${(error as Error).message}`);
        }
    }

    /**
     * Check if file exists
     */
    async fileExists(sessionId: string, relativePath: string): Promise<boolean> {
        const filePath = this.resolvePath(sessionId, relativePath);

        try {
            await fs.access(filePath);
            return true;
        } catch {
            return false;
        }
    }

    /**
     * Create directory
     */
    async createDir(sessionId: string, relativePath: string): Promise<void> {
        const dirPath = this.resolvePath(sessionId, relativePath);

        try {
            await fs.mkdir(dirPath, { recursive: true });
        } catch (error) {
            throw new Error(`Failed to create directory: ${(error as Error).message}`);
        }
    }

    /**
     * Get full file tree for a session
     */
    async getFileTree(sessionId: string): Promise<FileNode[]> {
        const workDir = this.getWorkDir(sessionId);

        const getAllFiles = async (dir: string, base: string = ''): Promise<FileNode[]> => {
            const entries = await fs.readdir(dir, { withFileTypes: true });
            const nodes: FileNode[] = [];

            for (const entry of entries) {
                if (entry.name.startsWith('.') || entry.name === 'node_modules') {
                    continue;
                }

                const entryPath = base ? `${base}/${entry.name}` : entry.name;
                const fullEntryPath = path.join(dir, entry.name);

                if (entry.isDirectory()) {
                    const children = await getAllFiles(fullEntryPath, entryPath);
                    nodes.push({
                        name: entry.name,
                        path: normalizePath(entryPath),
                        type: 'directory',
                        children,
                    });
                } else {
                    const stats = await fs.stat(fullEntryPath);
                    nodes.push({
                        name: entry.name,
                        path: normalizePath(entryPath),
                        type: 'file',
                        size: stats.size,
                        extension: path.extname(entry.name),
                    });
                }
            }

            return nodes.sort((a, b) => {
                if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
                return a.name.localeCompare(b.name);
            });
        };

        try {
            return await getAllFiles(workDir);
        } catch (error) {
            throw new Error(`Failed to get file tree: ${(error as Error).message}`);
        }
    }

    /**
     * Copy file
     */
    async copyFile(sessionId: string, sourcePath: string, destPath: string): Promise<void> {
        const srcFullPath = this.resolvePath(sessionId, sourcePath);
        const destFullPath = this.resolvePath(sessionId, destPath);

        try {
            await fs.mkdir(path.dirname(destFullPath), { recursive: true });
            await fs.copyFile(srcFullPath, destFullPath);
        } catch (error) {
            throw new Error(`Failed to copy file: ${(error as Error).message}`);
        }
    }

    /**
     * Move/rename file
     */
    async moveFile(sessionId: string, sourcePath: string, destPath: string): Promise<void> {
        const srcFullPath = this.resolvePath(sessionId, sourcePath);
        const destFullPath = this.resolvePath(sessionId, destPath);

        try {
            await fs.mkdir(path.dirname(destFullPath), { recursive: true });
            await fs.rename(srcFullPath, destFullPath);
        } catch (error) {
            throw new Error(`Failed to move file: ${(error as Error).message}`);
        }
    }
}
