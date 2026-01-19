// Application Constants
export const APP_NAME = 'REPO-GEN AI';
export const APP_VERSION = '0.1.0';

// API Endpoints
export const API_BASE_URL = process.env.API_URL || 'http://localhost:4000';
export const WS_BASE_URL = process.env.WS_URL || 'ws://localhost:4000';

// Sandbox Defaults
export const SANDBOX_DEFAULTS = {
    memoryLimit: '512m',
    cpuLimit: '0.5',
    timeout: 300000, // 5 minutes
    networkMode: 'bridge',
    baseImage: 'node:20-alpine',
} as const;

// File Extensions
export const CODE_EXTENSIONS = [
    '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
    '.css', '.scss', '.sass', '.less',
    '.html', '.json', '.yaml', '.yml',
    '.md', '.mdx',
] as const;

export const IMAGE_EXTENSIONS = [
    '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico',
] as const;

// Project Structure Patterns
export const COMPONENT_PATTERNS = [
    /\.(tsx|jsx)$/,
    /components?\//i,
] as const;

export const HOOK_PATTERNS = [
    /^use[A-Z]/,
    /hooks?\//i,
] as const;

export const UTIL_PATTERNS = [
    /utils?\//i,
    /helpers?\//i,
    /lib\//i,
] as const;

// AI Configuration
export const AI_CONFIG = {
    maxTokens: 4096,
    temperature: 0.7,
    model: 'gemini-1.5-flash',
    maxRetries: 3,
    retryDelay: 1000,
} as const;

// Error Codes
export const ERROR_CODES = {
    REPO_CLONE_FAILED: 'REPO_001',
    REPO_NOT_FOUND: 'REPO_002',
    INDEX_FAILED: 'INDEX_001',
    SANDBOX_CREATE_FAILED: 'SANDBOX_001',
    SANDBOX_TIMEOUT: 'SANDBOX_002',
    AI_GENERATION_FAILED: 'AI_001',
    AI_RATE_LIMITED: 'AI_002',
    FILE_OPERATION_FAILED: 'FILE_001',
    SESSION_NOT_FOUND: 'SESSION_001',
} as const;
