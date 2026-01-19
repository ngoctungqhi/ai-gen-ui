import type { GenerativeModel } from '@google/generative-ai';
import type { GeneratedCode, ProjectIndex } from '@repo-gen/types';
import { getFileExtension } from '@repo-gen/shared';

const CODE_SYSTEM_PROMPT = `You are an expert React developer. Generate clean, production-ready code following these conventions:

Tech Stack:
- React with TypeScript
- TanStack Router (file-based routing)
- Shadcn/UI components
- Tailwind CSS for styling
- React Query for data fetching

Conventions:
- Use functional components with hooks
- Use proper TypeScript types
- Use Tailwind utility classes
- Import Shadcn components from @/components/ui/
- Use path aliases (@/ for src/)

CRITICAL ROUTING RULES:
- Routes in layout folders (e.g., _public, _authenticate) should use the layout's wrapper component
- Import layout wrappers from @/components/layout/
- Use createFileRoute from @tanstack/react-router

Example route in _public layout:
\`\`\`tsx
import { createFileRoute } from '@tanstack/react-router'
import { PublicLayout } from '@/components/layout/PublicLayout'

export const Route = createFileRoute('/_public/about')({
  component: AboutPage,
})

function AboutPage() {
  return (
    <PublicLayout>
      <div className="container mx-auto py-8">
        <h1 className="text-3xl font-bold">About</h1>
      </div>
    </PublicLayout>
  )
}
\`\`\`

Available Shadcn components: Button, Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter, Input, Label, Select, Checkbox, Dialog, DropdownMenu, etc.

IMPORTANT: Return ONLY the code content, no markdown code blocks or explanations. Just raw code.`;

export class CodeGenerator {
    private model: GenerativeModel;

    constructor(model: GenerativeModel) {
        this.model = model;
    }

    /**
     * Generate code for a new file with project context
     */
    async generateFile(
        targetPath: string,
        description: string,
        availableComponents: string[],
        projectIndex?: ProjectIndex
    ): Promise<GeneratedCode> {
        const extension = getFileExtension(targetPath);
        const language = this.getLanguageFromExtension(extension);

        // Determine file type and context
        const isPage = targetPath.includes('/routes/');
        const isComponent = targetPath.includes('/components/') && !targetPath.includes('/ui/');
        const isHook = targetPath.includes('/hooks/') || targetPath.match(/use[A-Z]/);

        // Extract layout from path
        const layoutMatch = targetPath.match(/routes\/(_[^/]+)\//);
        const layout = layoutMatch ? layoutMatch[1] : null;

        let prompt = '';
        if (isPage) {
            const routePath = this.extractRoutePath(targetPath);
            prompt = `Create a page component for: ${description}

File path: ${targetPath}
Route path: ${routePath}
Layout: ${layout || 'none (root level)'}

${layout ? `IMPORTANT: This page is inside the ${layout} layout folder. Use the appropriate layout wrapper component (e.g., ${this.getLayoutComponentName(layout)}).` : ''}

Create a modern, polished UI with Tailwind CSS. Follow TanStack Router conventions with createFileRoute.`;

            // Add example from similar existing route
            if (projectIndex?.routes && projectIndex.routes.length > 0) {
                const similarRoute = projectIndex.routes.find(r => r.layout === layout);
                if (similarRoute) {
                    prompt += `\n\nReference: Similar existing route "${similarRoute.name}" is at ${similarRoute.path}`;
                }
            }
        } else if (isComponent) {
            prompt = `Create a reusable React component for: ${description}

Path: ${targetPath}

Make it properly typed with TypeScript props interface. Use Tailwind CSS for styling.`;
        } else if (isHook) {
            prompt = `Create a custom React hook for: ${description}

Path: ${targetPath}

Make it properly typed with TypeScript.`;
        } else {
            prompt = `Generate code for: ${description}

Path: ${targetPath}`;
        }

        if (availableComponents.length > 0) {
            prompt += `\n\nAvailable project components to use: ${availableComponents.join(', ')}`;
        }

        try {
            const result = await this.model.generateContent([
                { text: CODE_SYSTEM_PROMPT },
                { text: prompt },
            ]);

            const response = result.response;
            let content = response.text() || '';

            // Clean up any markdown code blocks
            content = this.cleanCodeContent(content);

            // Extract imports
            const imports = this.extractImports(content);

            return {
                path: targetPath,
                content,
                language,
                imports,
                componentsUsed: this.findUsedComponents(content, availableComponents),
            };
        } catch (error) {
            console.error('Code generation failed:', error);

            // Fallback: Return template code
            return this.generateFallbackCode(targetPath, description, isPage, layout);
        }
    }

    /**
     * Modify existing file
     */
    async modifyFile(
        targetPath: string,
        existingContent: string,
        description: string,
        availableComponents: string[]
    ): Promise<GeneratedCode> {
        const extension = getFileExtension(targetPath);
        const language = this.getLanguageFromExtension(extension);

        const prompt = `Modify this code according to the following instructions.

Instructions: ${description}

Existing code:
${existingContent}

${availableComponents.length > 0 ? `Available components: ${availableComponents.join(', ')}` : ''}

Return the complete modified file content. Keep the existing structure and only make necessary changes. Return ONLY the code, no explanations.`;

        try {
            const result = await this.model.generateContent([
                { text: CODE_SYSTEM_PROMPT },
                { text: prompt },
            ]);

            const response = result.response;
            let content = response.text() || existingContent;
            content = this.cleanCodeContent(content);

            return {
                path: targetPath,
                content,
                language,
                imports: this.extractImports(content),
                componentsUsed: this.findUsedComponents(content, availableComponents),
            };
        } catch (error) {
            console.error('Code modification failed:', error);

            // Return original content on failure
            return {
                path: targetPath,
                content: existingContent,
                language,
                imports: this.extractImports(existingContent),
                componentsUsed: [],
            };
        }
    }

    /**
     * Extract route path from file path
     */
    private extractRoutePath(targetPath: string): string {
        let routePath = targetPath
            .replace('src/routes/', '')
            .replace(/\.tsx?$/, '')
            .replace(/\/index$/, '');

        // Keep layout prefix for TanStack Router route ID
        if (!routePath.startsWith('/')) {
            routePath = '/' + routePath;
        }

        return routePath;
    }

    /**
     * Get layout component name from layout folder name
     */
    private getLayoutComponentName(layout: string): string {
        // _public -> PublicLayout, _authenticate -> AuthenticateLayout
        const name = layout.replace(/^_/, '');
        return name.charAt(0).toUpperCase() + name.slice(1) + 'Layout';
    }

    /**
     * Clean code content (remove markdown blocks, etc.)
     */
    private cleanCodeContent(content: string): string {
        // Remove markdown code blocks
        content = content.replace(/^```\w*\n?/gm, '');
        content = content.replace(/```$/gm, '');

        // Trim whitespace
        content = content.trim();

        return content;
    }

    /**
     * Extract imports from code
     */
    private extractImports(content: string): string[] {
        const imports: string[] = [];
        const importRegex = /import\s+.*from\s+['"]([^'"]+)['"]/g;

        let match;
        while ((match = importRegex.exec(content)) !== null) {
            imports.push(match[1]);
        }

        return imports;
    }

    /**
     * Find used components in code
     */
    private findUsedComponents(content: string, availableComponents: string[]): string[] {
        const used: string[] = [];

        for (const component of availableComponents) {
            // Check if component is used in JSX
            const regex = new RegExp(`<${component}[\\s/>]`, 'g');
            if (regex.test(content)) {
                used.push(component);
            }
        }

        return used;
    }

    /**
     * Get language from file extension
     */
    private getLanguageFromExtension(ext: string): string {
        const map: Record<string, string> = {
            '.ts': 'typescript',
            '.tsx': 'typescriptreact',
            '.js': 'javascript',
            '.jsx': 'javascriptreact',
            '.css': 'css',
            '.json': 'json',
            '.md': 'markdown',
        };

        return map[ext] || 'plaintext';
    }

    /**
     * Generate fallback code when AI fails
     */
    private generateFallbackCode(
        targetPath: string,
        description: string,
        isPage: boolean,
        layout: string | null
    ): GeneratedCode {
        const fileName = targetPath.split('/').pop()?.replace(/\.\w+$/, '') || 'Component';
        const componentName = fileName.charAt(0).toUpperCase() + fileName.slice(1);

        let content: string;

        if (isPage) {
            const routePath = this.extractRoutePath(targetPath);
            const layoutComponent = layout ? this.getLayoutComponentName(layout) : null;

            if (layoutComponent) {
                content = `import { createFileRoute } from '@tanstack/react-router'
import { ${layoutComponent} } from '@/components/layout/${layoutComponent}'

export const Route = createFileRoute('${routePath}')({
  component: ${componentName}Page,
})

function ${componentName}Page() {
  return (
    <${layoutComponent}>
      <div className="container mx-auto py-8">
        <h1 className="text-3xl font-bold">${componentName}</h1>
        <p className="text-muted-foreground mt-2">${description}</p>
      </div>
    </${layoutComponent}>
  )
}`;
            } else {
                content = `import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('${routePath}')({
  component: ${componentName}Page,
})

function ${componentName}Page() {
  return (
    <div className="container mx-auto py-8">
      <h1 className="text-3xl font-bold">${componentName}</h1>
      <p className="text-muted-foreground mt-2">${description}</p>
    </div>
  )
}`;
            }
        } else {
            content = `interface ${componentName}Props {
  // Add props here
}

export function ${componentName}({ }: ${componentName}Props) {
  return (
    <div className="p-4">
      <h2 className="text-xl font-semibold">${componentName}</h2>
      <p className="text-muted-foreground">${description}</p>
    </div>
  )
}`;
        }

        return {
            path: targetPath,
            content,
            language: 'typescriptreact',
            imports: [],
            componentsUsed: [],
        };
    }
}
