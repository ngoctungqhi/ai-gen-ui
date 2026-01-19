import { Router } from 'express';
import type { Request, Response } from 'express';
import { AIOrchestrator } from '../ai/orchestrator.js';
import { io } from '../index.js';

const router = Router();
const orchestrator = new AIOrchestrator();

// Process AI prompt
router.post('/prompt', async (req: Request, res: Response) => {
    try {
        const { sessionId, prompt, projectIndex } = req.body;

        if (!sessionId || !prompt) {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'MISSING_PARAMS',
                    message: 'Session ID and prompt are required',
                },
            });
        }

        // Emit thinking event
        io.to(sessionId).emit('ai:thinking', { sessionId, status: 'Analyzing prompt...' });

        // Process the prompt
        const result = await orchestrator.processPrompt(prompt, projectIndex, sessionId);

        res.json({ success: true, data: result });
    } catch (error) {
        console.error('AI prompt error:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'AI_GENERATION_FAILED',
                message: (error as Error).message,
            },
        });
    }
});

// Get execution plan without executing
router.post('/plan', async (req: Request, res: Response) => {
    try {
        const { prompt, projectIndex } = req.body;

        if (!prompt) {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'MISSING_PARAMS',
                    message: 'Prompt is required',
                },
            });
        }

        const plan = await orchestrator.generatePlan(prompt, projectIndex);

        res.json({ success: true, data: plan });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: {
                code: 'PLAN_GENERATION_FAILED',
                message: (error as Error).message,
            },
        });
    }
});

// Execute a specific plan
router.post('/execute', async (req: Request, res: Response) => {
    try {
        const { sessionId, plan } = req.body;

        if (!sessionId || !plan) {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'MISSING_PARAMS',
                    message: 'Session ID and plan are required',
                },
            });
        }

        const result = await orchestrator.executePlan(plan, sessionId);

        res.json({ success: true, data: result });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: {
                code: 'EXECUTION_FAILED',
                message: (error as Error).message,
            },
        });
    }
});

export { router as aiRoutes };
