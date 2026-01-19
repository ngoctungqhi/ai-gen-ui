import { GoogleGenerativeAI, GenerativeModel } from '@google/generative-ai';
import { generateId } from '@repo-gen/shared';
import type {
    ExecutionPlan,
    PlanStep,
    StepResult,
    ProjectIndex,
    GeneratedCode,
    ParsedIntent
} from '@repo-gen/types';
import { FileSystemService } from '../services/file-system.service.js';
import { io } from '../index.js';
import { IntentParser } from './intent-parser.js';
import { PlanGenerator } from './plan-generator.js';
import { CodeGenerator } from './code-generator.js';

export class AIOrchestrator {
    private intentParser: IntentParser;
    private planGenerator: PlanGenerator;
    private codeGenerator: CodeGenerator;
    private fileService: FileSystemService;
    private model: GenerativeModel;

    constructor() {
        // Initialize here to ensure dotenv is loaded first
        const apiKey = process.env.GEMINI_API_KEY;
        console.log('API Key:', apiKey);
        if (!apiKey) {
            console.warn('⚠️ GEMINI_API_KEY not found in environment variables!');
        }
        const genAI = new GoogleGenerativeAI(apiKey || '');
        this.model = genAI.getGenerativeModel({ model: 'gemini-3-pro-preview' });
        this.intentParser = new IntentParser(this.model);
        this.planGenerator = new PlanGenerator(this.model);
        this.codeGenerator = new CodeGenerator(this.model);
        this.fileService = new FileSystemService();
    }

    /**
     * Process a user prompt and generate/execute code
     */
    async processPrompt(
        prompt: string,
        projectIndex: ProjectIndex,
        sessionId: string
    ): Promise<{ plan: ExecutionPlan; results: StepResult[] }> {
        console.log(`[Orchestrator] Processing prompt for session ${sessionId}`);

        // Step 1: Parse intent
        this.emitStatus(sessionId, 'Analyzing your request...');
        const intent = await this.intentParser.parse(prompt);
        console.log(`[Orchestrator] Intent: ${intent.type} (confidence: ${intent.confidence})`);

        // Step 2: Generate plan
        this.emitStatus(sessionId, 'Creating execution plan...');
        const plan = await this.planGenerator.generate(prompt, intent, projectIndex);
        console.log(`[Orchestrator] Plan created with ${plan.steps.length} steps`);

        // Emit plan for review
        io.to(sessionId).emit('ai:plan', { sessionId, plan });

        // Step 3: Execute plan
        const results = await this.executePlan(plan, sessionId, projectIndex);

        // Emit completion
        io.to(sessionId).emit('ai:complete', {
            sessionId,
            plan,
            results,
            success: results.every(r => r.success),
        });

        return { plan, results };
    }

    /**
     * Generate plan without executing
     */
    async generatePlan(prompt: string, projectIndex: ProjectIndex): Promise<ExecutionPlan> {
        const intent = await this.intentParser.parse(prompt);
        return this.planGenerator.generate(prompt, intent, projectIndex);
    }

    /**
     * Execute a plan step by step
     */
    async executePlan(plan: ExecutionPlan, sessionId: string, projectIndex?: ProjectIndex): Promise<StepResult[]> {
        const results: StepResult[] = [];

        for (const step of plan.steps) {
            this.emitStatus(sessionId, `Executing: ${step.description}`);
            console.log(`[Orchestrator] Executing step ${step.order}: ${step.description}`);

            const startTime = Date.now();

            try {
                const result = await this.executeStep(step, plan, sessionId, projectIndex);
                results.push(result);

                // Emit step completion
                io.to(sessionId).emit('ai:step_complete', {
                    sessionId,
                    step,
                    result,
                });

                if (!result.success) {
                    console.error(`[Orchestrator] Step ${step.order} failed:`, result.error);
                    // Try to self-heal
                    const healed = await this.attemptSelfHeal(step, result.error || '', plan, sessionId);
                    if (!healed) {
                        break;
                    }
                }
            } catch (error) {
                const result: StepResult = {
                    stepId: step.id,
                    success: false,
                    error: (error as Error).message,
                    filesChanged: [],
                    duration: Date.now() - startTime,
                };
                results.push(result);

                io.to(sessionId).emit('ai:error', {
                    sessionId,
                    step,
                    error: (error as Error).message,
                });

                break;
            }
        }

        return results;
    }

    /**
     * Execute a single step
     */
    private async executeStep(
        step: PlanStep,
        plan: ExecutionPlan,
        sessionId: string,
        projectIndex?: ProjectIndex
    ): Promise<StepResult> {
        const startTime = Date.now();
        const filesChanged: string[] = [];

        try {
            switch (step.action) {
                case 'create': {
                    // Generate code for new file
                    const code = await this.codeGenerator.generateFile(
                        step.targetPath,
                        step.description,
                        plan.componentsToUse,
                        projectIndex,
                    );

                    // Write file
                    await this.fileService.writeFile(sessionId, step.targetPath, code.content);
                    filesChanged.push(step.targetPath);

                    // Emit file change
                    io.to(sessionId).emit('file:changed', {
                        type: 'file:changed',
                        sessionId,
                        timestamp: new Date(),
                        data: { path: step.targetPath, action: 'create' },
                    });

                    return {
                        stepId: step.id,
                        success: true,
                        output: `Created ${step.targetPath}`,
                        filesChanged,
                        duration: Date.now() - startTime,
                    };
                }

                case 'modify': {
                    // Read existing file
                    const existingContent = await this.fileService.readFile(sessionId, step.targetPath);

                    // Generate modified code
                    const code = await this.codeGenerator.modifyFile(
                        step.targetPath,
                        existingContent,
                        step.description,
                        plan.componentsToUse,
                    );

                    // Write updated file
                    await this.fileService.writeFile(sessionId, step.targetPath, code.content);
                    filesChanged.push(step.targetPath);

                    io.to(sessionId).emit('file:changed', {
                        type: 'file:changed',
                        sessionId,
                        timestamp: new Date(),
                        data: { path: step.targetPath, action: 'modify' },
                    });

                    return {
                        stepId: step.id,
                        success: true,
                        output: `Modified ${step.targetPath}`,
                        filesChanged,
                        duration: Date.now() - startTime,
                    };
                }

                case 'delete': {
                    await this.fileService.deleteFile(sessionId, step.targetPath);
                    filesChanged.push(step.targetPath);

                    io.to(sessionId).emit('file:changed', {
                        type: 'file:changed',
                        sessionId,
                        timestamp: new Date(),
                        data: { path: step.targetPath, action: 'delete' },
                    });

                    return {
                        stepId: step.id,
                        success: true,
                        output: `Deleted ${step.targetPath}`,
                        filesChanged,
                        duration: Date.now() - startTime,
                    };
                }

                default:
                    throw new Error(`Unknown action: ${step.action}`);
            }
        } catch (error) {
            return {
                stepId: step.id,
                success: false,
                error: (error as Error).message,
                filesChanged,
                duration: Date.now() - startTime,
            };
        }
    }

    /**
     * Attempt to self-heal after an error
     */
    private async attemptSelfHeal(
        step: PlanStep,
        error: string,
        plan: ExecutionPlan,
        sessionId: string
    ): Promise<boolean> {
        console.log(`[Orchestrator] Attempting self-heal for step ${step.order}`);
        this.emitStatus(sessionId, 'Attempting to fix error...');

        // For now, just log the error
        // In a full implementation, we would:
        // 1. Analyze the error
        // 2. Generate a fix
        // 3. Apply the fix
        // 4. Retry the step

        io.to(sessionId).emit('ai:error', {
            sessionId,
            step,
            error,
            message: 'Self-healing not implemented yet',
        });

        return false;
    }

    /**
     * Emit status update to session
     */
    private emitStatus(sessionId: string, status: string): void {
        io.to(sessionId).emit('ai:thinking', { sessionId, status });
    }
}
