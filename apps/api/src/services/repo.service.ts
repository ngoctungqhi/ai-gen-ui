import simpleGit, { SimpleGit } from 'simple-git';
import { promises as fs } from 'fs';
import path from 'path';

const REPOS_DIR = process.env.REPOS_DIR || './data/repos';

export class RepoService {
    private git: SimpleGit;

    constructor() {
        this.git = simpleGit();
    }

    /**
     * Clone a repository for a session
     */
    async cloneRepo(repoUrl: string, sessionId: string): Promise<string> {
        const targetDir = path.join(REPOS_DIR, sessionId);

        // Ensure repos directory exists
        await fs.mkdir(REPOS_DIR, { recursive: true });

        // Check if directory already exists
        try {
            await fs.access(targetDir);
            // Directory exists, remove it first
            await fs.rm(targetDir, { recursive: true, force: true });
        } catch {
            // Directory doesn't exist, which is fine
        }

        // Clone the repository
        console.log(`Cloning ${repoUrl} to ${targetDir}...`);
        await this.git.clone(repoUrl, targetDir, ['--depth', '1']);
        console.log(`Clone complete!`);

        return targetDir;
    }

    /**
     * Pull latest changes for a session's repo
     */
    async pullLatest(sessionId: string): Promise<void> {
        const repoDir = path.join(REPOS_DIR, sessionId);
        const git = simpleGit(repoDir);

        await git.pull();
    }

    /**
     * Get the repository path for a session
     */
    getRepoPath(sessionId: string): string {
        return path.join(REPOS_DIR, sessionId);
    }

    /**
     * Check if a repository exists for a session
     */
    async repoExists(sessionId: string): Promise<boolean> {
        const repoDir = path.join(REPOS_DIR, sessionId);
        try {
            await fs.access(repoDir);
            return true;
        } catch {
            return false;
        }
    }

    /**
     * Cleanup repository for a session
     */
    async cleanupRepo(sessionId: string): Promise<void> {
        const repoDir = path.join(REPOS_DIR, sessionId);
        try {
            await fs.rm(repoDir, { recursive: true, force: true });
            console.log(`Cleaned up repo for session ${sessionId}`);
        } catch (error) {
            console.error(`Failed to cleanup repo for session ${sessionId}:`, error);
        }
    }

    /**
     * Get repository status
     */
    async getStatus(sessionId: string): Promise<{ modified: string[]; created: string[]; deleted: string[] }> {
        const repoDir = path.join(REPOS_DIR, sessionId);
        const git = simpleGit(repoDir);

        const status = await git.status();

        return {
            modified: status.modified,
            created: status.created,
            deleted: status.deleted,
        };
    }
}
