import { Router } from 'express';
import type { Request, Response } from 'express';
import { generateId } from '@repo-gen/shared';
import type { Session, ApiResponse } from '@repo-gen/types';
import { RepoService } from '../services/repo.service.js';
import { IndexerService } from '../services/indexer.service.js';
import { SandboxService } from '../services/sandbox.service.js';

const router = Router();

// In-memory storage (replace with database in production)
const sessions = new Map<string, Session>();

const repoService = new RepoService();
const indexerService = new IndexerService();
const sandboxService = new SandboxService();

// Create new session
router.post('/', async (req: Request, res: Response) => {
    try {
        const sessionId = generateId();
        const baseRepoUrl = process.env.BASE_REPO_URL || 'https://github.com/ngoctungqhi/react-base.git';

        // Clone repository
        console.log(`[Session ${sessionId}] Cloning repository...`);
        const repoPath = await repoService.cloneRepo(baseRepoUrl, sessionId);

        // Index the project
        console.log(`[Session ${sessionId}] Indexing project...`);
        const projectIndex = await indexerService.indexProject(repoPath);

        // Create sandbox
        console.log(`[Session ${sessionId}] Creating sandbox...`);
        const sandbox = await sandboxService.createSandbox(sessionId, repoPath);

        const session: Session = {
            id: sessionId,
            projectIndexId: projectIndex.id,
            sandboxId: sandbox.id,
            status: 'active',
            createdAt: new Date(),
            lastActivityAt: new Date(),
        };

        sessions.set(sessionId, session);

        const response: ApiResponse<{ session: Session; projectIndex: typeof projectIndex; sandbox: typeof sandbox }> = {
            success: true,
            data: { session, projectIndex, sandbox },
        };

        res.status(201).json(response);
    } catch (error) {
        console.error('Failed to create session:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'SESSION_CREATE_FAILED',
                message: (error as Error).message,
            },
        });
    }
});

// Get session by ID
router.get('/:id', (req: Request, res: Response) => {
    const session = sessions.get(req.params.id);

    if (!session) {
        return res.status(404).json({
            success: false,
            error: {
                code: 'SESSION_NOT_FOUND',
                message: 'Session not found',
            },
        });
    }

    res.json({ success: true, data: session });
});

// List all sessions
router.get('/', (_req: Request, res: Response) => {
    const allSessions = Array.from(sessions.values());
    res.json({
        success: true,
        data: {
            items: allSessions,
            total: allSessions.length,
        },
    });
});

// Delete session
router.delete('/:id', async (req: Request, res: Response) => {
    const session = sessions.get(req.params.id);

    if (!session) {
        return res.status(404).json({
            success: false,
            error: {
                code: 'SESSION_NOT_FOUND',
                message: 'Session not found',
            },
        });
    }

    try {
        // Cleanup sandbox
        if (session.sandboxId) {
            await sandboxService.destroySandbox(session.sandboxId);
        }

        // Cleanup repository
        await repoService.cleanupRepo(session.id);

        sessions.delete(req.params.id);

        res.json({ success: true, data: { deleted: true } });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: {
                code: 'SESSION_DELETE_FAILED',
                message: (error as Error).message,
            },
        });
    }
});

export { router as sessionRoutes };
