import Docker from 'dockerode';
import { generateId } from '@repo-gen/shared';
import type { Sandbox, SandboxConfig, CommandResult } from '@repo-gen/types';
import path from 'path';
import { spawn, ChildProcess } from 'child_process';

const getDocker = (() => {
    let dockerInstance: Docker | null = null;
    return () => {
        if (!dockerInstance) {
            dockerInstance = new Docker();
        }
        return dockerInstance;
    };
})();

const DEFAULT_CONFIG: SandboxConfig = {
    baseImage: 'node:20-alpine',
    memoryLimit: '512m',
    cpuLimit: '0.5',
    timeout: 300000,
    networkMode: 'bridge',
};

// Track active sandboxes
const sandboxes = new Map<string, Sandbox>();
// Track dev server processes
const devProcesses = new Map<string, ChildProcess>();

// Port allocation
let nextPort = parseInt(process.env.SANDBOX_PORT_RANGE_START || '3100');
const maxPort = parseInt(process.env.SANDBOX_PORT_RANGE_END || '3199');

export class SandboxService {
    private config: SandboxConfig;

    constructor(config: Partial<SandboxConfig> = {}) {
        this.config = { ...DEFAULT_CONFIG, ...config };
    }

    /**
     * Create a new sandbox for a session
     */
    async createSandbox(sessionId: string, repoPath: string): Promise<Sandbox> {
        const sandboxId = generateId();
        const port = this.allocatePort();

        console.log(`Creating sandbox ${sandboxId} for session ${sessionId} on port ${port}...`);

        const sandbox: Sandbox = {
            id: sandboxId,
            sessionId,
            containerId: '',
            status: 'creating',
            port,
            previewUrl: `http://localhost:${port}`,
            workDir: path.resolve(repoPath),
            createdAt: new Date(),
            lastActivityAt: new Date(),
        };

        try {
            if (process.env.NODE_ENV === 'development' || process.env.USE_DOCKER !== 'true') {
                // Development mode: spawn dev server as child process
                sandbox.containerId = 'local-dev';

                // First, install dependencies
                console.log(`Installing dependencies in ${sandbox.workDir}...`);
                await this.runNpmInstall(sandbox.workDir);

                // Then start dev server
                console.log(`Starting dev server on port ${port}...`);
                await this.startDevServer(sandboxId, sandbox.workDir, port);

                sandbox.status = 'running';
            } else {
                // Production: Create Docker container
                const container = await this.createContainer(sandbox, repoPath);
                sandbox.containerId = container.id;

                // Start the container
                await container.start();

                // Install dependencies and start dev server
                await this.initializeContainer(container);

                sandbox.status = 'running';
            }

            sandboxes.set(sandboxId, sandbox);
            console.log(`Sandbox ${sandboxId} is ready at ${sandbox.previewUrl}`);

            return sandbox;
        } catch (error) {
            sandbox.status = 'error';
            console.error(`Failed to create sandbox:`, error);
            throw error;
        }
    }

    /**
     * Run npm install in a directory
     */
    private async runNpmInstall(workDir: string): Promise<void> {
        return new Promise((resolve, reject) => {
            const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
            const child = spawn(npmCmd, ['install'], {
                cwd: workDir,
                stdio: 'pipe',
                shell: true,
            });

            child.stdout?.on('data', (data) => {
                console.log(`[npm install] ${data}`);
            });

            child.stderr?.on('data', (data) => {
                console.error(`[npm install] ${data}`);
            });

            child.on('close', (code) => {
                if (code === 0) {
                    resolve();
                } else {
                    reject(new Error(`npm install exited with code ${code}`));
                }
            });

            child.on('error', reject);
        });
    }

    /**
     * Start dev server for a sandbox
     */
    private async startDevServer(sandboxId: string, workDir: string, port: number): Promise<void> {
        return new Promise((resolve, reject) => {
            const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
            const child = spawn(npmCmd, ['run', 'dev', '--', '--port', port.toString(), '--host'], {
                cwd: workDir,
                stdio: 'pipe',
                shell: true,
                env: { ...process.env, PORT: port.toString() },
            });

            devProcesses.set(sandboxId, child);

            let started = false;

            child.stdout?.on('data', (data) => {
                const output = data.toString();
                console.log(`[dev:${port}] ${output}`);
                // Check if server is ready
                if (!started && (output.includes('localhost') || output.includes('ready') || output.includes('Local:'))) {
                    started = true;
                    resolve();
                }
            });

            child.stderr?.on('data', (data) => {
                console.error(`[dev:${port}] ${data}`);
            });

            child.on('error', (error) => {
                console.error(`Dev server error:`, error);
                if (!started) reject(error);
            });

            child.on('close', (code) => {
                console.log(`Dev server exited with code ${code}`);
                devProcesses.delete(sandboxId);
            });

            // Timeout: resolve after 60 seconds even if no "ready" message
            setTimeout(() => {
                if (!started) {
                    console.log(`[dev:${port}] Timeout waiting for ready signal, assuming started...`);
                    started = true;
                    resolve();
                }
            }, 60000);
        });
    }

    /**
     * Destroy a sandbox
     */
    async destroySandbox(sandboxId: string): Promise<void> {
        const sandbox = sandboxes.get(sandboxId);

        if (!sandbox) {
            console.warn(`Sandbox ${sandboxId} not found`);
            return;
        }

        try {
            // Kill dev server process if exists
            const devProcess = devProcesses.get(sandboxId);
            if (devProcess) {
                devProcess.kill();
                devProcesses.delete(sandboxId);
                console.log(`Killed dev server for sandbox ${sandboxId}`);
            }

            if (sandbox.containerId && sandbox.containerId !== 'local-dev') {
                try {
                    const docker = getDocker();
                    const container = docker.getContainer(sandbox.containerId);
                    await container.stop();
                    await container.remove();
                } catch (e) {
                    console.error(`Failed to cleanup docker container ${sandbox.containerId}`, e);
                }
            }

            sandbox.status = 'destroyed';
            sandboxes.delete(sandboxId);

            console.log(`Sandbox ${sandboxId} destroyed`);
        } catch (error) {
            console.error(`Failed to destroy sandbox ${sandboxId}:`, error);
        }
    }

    /**
     * Execute a command in the sandbox
     */
    async executeCommand(sandboxId: string, command: string): Promise<CommandResult> {
        const sandbox = sandboxes.get(sandboxId);

        if (!sandbox) {
            throw new Error(`Sandbox ${sandboxId} not found`);
        }

        const startTime = Date.now();

        if (sandbox.containerId === 'local-dev') {
            // Local development execution
            const { exec } = await import('child_process');
            const { promisify } = await import('util');
            const execAsync = promisify(exec);

            try {
                const result = await execAsync(command, {
                    cwd: sandbox.workDir,
                    timeout: this.config.timeout,
                });

                return {
                    exitCode: 0,
                    stdout: result.stdout,
                    stderr: result.stderr,
                    duration: Date.now() - startTime,
                };
            } catch (error: unknown) {
                const execError = error as { code?: number; stdout?: string; stderr?: string };
                return {
                    exitCode: execError.code || 1,
                    stdout: execError.stdout || '',
                    stderr: execError.stderr || (error as Error).message,
                    duration: Date.now() - startTime,
                };
            }
        }

        // Docker execution
        const docker = getDocker();
        const container = docker.getContainer(sandbox.containerId);
        const exec = await container.exec({
            Cmd: ['sh', '-c', command],
            AttachStdout: true,
            AttachStderr: true,
        });

        const stream = await exec.start({ hijack: true, stdin: false });

        return new Promise((resolve) => {
            let stdout = '';
            let stderr = '';

            stream.on('data', (data: Buffer) => {
                stdout += data.toString();
            });

            stream.on('end', async () => {
                const inspection = await exec.inspect();
                resolve({
                    exitCode: inspection.ExitCode || 0,
                    stdout,
                    stderr,
                    duration: Date.now() - startTime,
                });
            });
        });
    }

    /**
     * Get sandbox by ID
     */
    getSandbox(sandboxId: string): Sandbox | undefined {
        return sandboxes.get(sandboxId);
    }

    /**
     * Get sandbox by session ID
     */
    getSandboxBySession(sessionId: string): Sandbox | undefined {
        for (const sandbox of sandboxes.values()) {
            if (sandbox.sessionId === sessionId) {
                return sandbox;
            }
        }
        return undefined;
    }

    /**
     * Allocate a port for the sandbox
     */
    private allocatePort(): number {
        const port = nextPort;
        nextPort = nextPort >= maxPort ? parseInt(process.env.SANDBOX_PORT_RANGE_START || '3100') : nextPort + 1;
        return port;
    }

    /**
     * Create Docker container
     */
    private async createContainer(sandbox: Sandbox, repoPath: string): Promise<Docker.Container> {
        const docker = getDocker();
        const container = await docker.createContainer({
            Image: this.config.baseImage,
            name: `sandbox-${sandbox.id}`,
            WorkingDir: '/app',
            Cmd: ['tail', '-f', '/dev/null'], // Keep container running
            ExposedPorts: {
                [`${sandbox.port}/tcp`]: {},
            },
            HostConfig: {
                Memory: parseInt(this.config.memoryLimit) * 1024 * 1024,
                NanoCpus: parseFloat(this.config.cpuLimit) * 1e9,
                PortBindings: {
                    [`${sandbox.port}/tcp`]: [{ HostPort: sandbox.port.toString() }],
                },
                Binds: [`${path.resolve(repoPath)}:/app`],
                NetworkMode: this.config.networkMode,
            },
        });

        return container;
    }

    /**
     * Initialize container (install deps, start dev server)
     */
    private async initializeContainer(container: Docker.Container): Promise<void> {
        // Install dependencies
        await this.executeInContainer(container, 'npm install');

        // Start dev server in background
        await this.executeInContainer(container, 'npm run dev &');
    }

    /**
     * Execute command in container
     */
    private async executeInContainer(container: Docker.Container, command: string): Promise<string> {
        const exec = await container.exec({
            Cmd: ['sh', '-c', command],
            AttachStdout: true,
            AttachStderr: true,
        });

        const stream = await exec.start({ hijack: true, stdin: false });

        return new Promise((resolve, reject) => {
            let output = '';

            stream.on('data', (data: Buffer) => {
                output += data.toString();
            });

            stream.on('end', () => {
                resolve(output);
            });

            stream.on('error', reject);
        });
    }
}
