import { Router } from 'express';
import type { Request, Response } from 'express';
import { FileSystemService } from '../services/file-system.service.js';

const router = Router();
const fileService = new FileSystemService();

// List files in directory
router.get('/:sessionId', async (req: Request, res: Response) => {
    try {
        const { sessionId } = req.params;
        const { path = '' } = req.query;

        const files = await fileService.listDir(sessionId, path as string);

        res.json({ success: true, data: files });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: {
                code: 'FILE_LIST_FAILED',
                message: (error as Error).message,
            },
        });
    }
});

// Read file content
router.get('/:sessionId/read', async (req: Request, res: Response) => {
    try {
        const { sessionId } = req.params;
        const { path } = req.query;

        if (!path) {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'MISSING_PATH',
                    message: 'File path is required',
                },
            });
        }

        const content = await fileService.readFile(sessionId, path as string);

        res.json({ success: true, data: { path, content } });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: {
                code: 'FILE_READ_FAILED',
                message: (error as Error).message,
            },
        });
    }
});

// Write file content
router.post('/:sessionId/write', async (req: Request, res: Response) => {
    try {
        const { sessionId } = req.params;
        const { path, content } = req.body;

        if (!path || content === undefined) {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'MISSING_PARAMS',
                    message: 'Path and content are required',
                },
            });
        }

        await fileService.writeFile(sessionId, path, content);

        res.json({ success: true, data: { path, written: true } });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: {
                code: 'FILE_WRITE_FAILED',
                message: (error as Error).message,
            },
        });
    }
});

// Delete file
router.delete('/:sessionId', async (req: Request, res: Response) => {
    try {
        const { sessionId } = req.params;
        const { path } = req.query;

        if (!path) {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'MISSING_PATH',
                    message: 'File path is required',
                },
            });
        }

        await fileService.deleteFile(sessionId, path as string);

        res.json({ success: true, data: { path, deleted: true } });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: {
                code: 'FILE_DELETE_FAILED',
                message: (error as Error).message,
            },
        });
    }
});

// Get file tree
router.get('/:sessionId/tree', async (req: Request, res: Response) => {
    try {
        const { sessionId } = req.params;

        const tree = await fileService.getFileTree(sessionId);

        res.json({ success: true, data: tree });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: {
                code: 'FILE_TREE_FAILED',
                message: (error as Error).message,
            },
        });
    }
});

export { router as fileRoutes };
