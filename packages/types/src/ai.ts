// AI Types
export type IntentType =
    | 'CREATE_PAGE'
    | 'CREATE_COMPONENT'
    | 'MODIFY_EXISTING'
    | 'ADD_FEATURE'
    | 'FIX_ERROR'
    | 'REFACTOR'
    | 'DELETE'
    | 'UNKNOWN';

export interface ParsedIntent {
    type: IntentType;
    confidence: number;
    entities: IntentEntity[];
    originalPrompt: string;
}

export interface IntentEntity {
    type: 'component_name' | 'page_name' | 'file_path' | 'feature' | 'style';
    value: string;
    start: number;
    end: number;
}

export interface PlanStep {
    id: string;
    order: number;
    action: 'create' | 'modify' | 'delete' | 'run_command';
    targetPath: string;
    description: string;
    dependencies?: string[];
    estimatedTokens?: number;
}

export interface ExecutionPlan {
    id: string;
    sessionId: string;
    intent: ParsedIntent;
    steps: PlanStep[];
    estimatedFiles: string[];
    componentsToUse: string[];
    createdAt: Date;
    status: 'pending' | 'approved' | 'executing' | 'completed' | 'failed';
}

export interface StepResult {
    stepId: string;
    success: boolean;
    output?: string;
    error?: string;
    filesChanged: string[];
    duration: number;
}

export interface GeneratedCode {
    path: string;
    content: string;
    language: string;
    imports: string[];
    componentsUsed: string[];
}

export interface AIMessage {
    id: string;
    role: 'user' | 'assistant' | 'system';
    content: string;
    timestamp: Date;
    metadata?: {
        plan?: ExecutionPlan;
        codeBlocks?: GeneratedCode[];
        error?: string;
    };
}
