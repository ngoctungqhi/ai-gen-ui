import type { GenerativeModel } from '@google/generative-ai';
import { generateId } from '@repo-gen/shared';
import type { ExecutionPlan, PlanStep, ParsedIntent, ProjectIndex } from '@repo-gen/types';

const PLAN_SYSTEM_PROMPT = `You are a code planning assistant for a React project using TanStack Router, Shadcn/UI, and Tailwind CSS.

Given a user request and project context, create an execution plan with specific file operations.

**CRITICAL**: Follow the project's existing structure exactly. Analyze the routes and layouts provided.

## File Placement Rules

### Routes (Pages)
- Routes use TanStack Router file-based routing in src/routes/
- Layout folders start with underscore: _public, _authenticate, _admin
- Public pages go in: src/routes/_public/{page_name}.tsx
- Authenticated pages go in: src/routes/_authenticate/{page_name}.tsx
- Index page for layout: src/routes/_public/index.tsx

### Components
- Reusable components: src/components/{ComponentName}.tsx or src/components/{category}/{ComponentName}.tsx
- UI primitives (Shadcn): src/components/ui/{component}.tsx
- Layout components: src/components/layout/{LayoutName}.tsx

## Multi-File Operations
When creating a new PAGE, consider:
1. Create the route file in the CORRECT layout folder
2. If a sidebar/navigation config exists, add the new page to it
3. Use existing layout wrappers (e.g., PublicLayout, AuthLayout)

## Available Project Assets:
{COMPONENTS}

## Existing Routes:
{ROUTES}

## Existing Layouts:
{LAYOUTS}

## Navigation Config:
{NAVIGATION}

Respond ONLY with valid JSON (no markdown, no code blocks):
{
  "steps": [
    {
      "order": 1,
      "action": "create" | "modify" | "delete",
      "targetPath": "src/routes/_public/about.tsx",
      "description": "Create About page using PublicLayout wrapper",
      "dependencies": []
    }
  ],
  "estimatedFiles": ["src/routes/_public/about.tsx"],
  "componentsToUse": ["Button", "Card"],
  "layoutToUse": "_public",
  "explanation": "Brief explanation"
}`;

export class PlanGenerator {
    private model: GenerativeModel;

    constructor(model: GenerativeModel) {
        this.model = model;
    }

    /**
     * Generate execution plan from intent
     */
    async generate(
        prompt: string,
        intent: ParsedIntent,
        projectIndex: ProjectIndex
    ): Promise<ExecutionPlan> {
        try {
            // Build context about available components
            const componentsContext = projectIndex.components
                .map(c => `- ${c.name} (${c.path}): ${c.props.map(p => p.name).join(', ')}`)
                .join('\n') || 'No components indexed yet';

            // Build routes context
            const routesContext = (projectIndex.routes || [])
                .map(r => `- ${r.name}: ${r.routePath} (layout: ${r.layout || 'none'}, file: ${r.path})`)
                .join('\n') || 'No routes indexed yet';

            // Build layouts context
            const layoutsContext = (projectIndex.layouts || [])
                .map(l => `- ${l.name}: ${l.path} (child routes: ${l.routes.join(', ') || 'none'})`)
                .join('\n') || 'No layouts found';

            // Build navigation context  
            let navigationContext = 'No navigation config found';
            if (projectIndex.navigation) {
                navigationContext = `Config file: ${projectIndex.navigation.configPath}\nItems: ${(projectIndex.navigation.sidebar || []).map(i => `${i.label} -> ${i.path}`).join(', ')
                    }`;
            }

            const systemPrompt = PLAN_SYSTEM_PROMPT
                .replace('{COMPONENTS}', componentsContext)
                .replace('{ROUTES}', routesContext)
                .replace('{LAYOUTS}', layoutsContext)
                .replace('{NAVIGATION}', navigationContext);

            const result = await this.model.generateContent([
                { text: systemPrompt },
                { text: `Intent: ${intent.type}\nConfidence: ${intent.confidence}\nEntities: ${JSON.stringify(intent.entities)}\n\nUser Request: ${prompt}` },
            ]);

            const response = result.response;
            const content = response.text();

            if (!content) {
                throw new Error('No response from AI');
            }

            // Clean up response
            const cleanedContent = content
                .replace(/```json\n?/g, '')
                .replace(/```\n?/g, '')
                .trim();

            const parsed = JSON.parse(cleanedContent);

            // Build execution plan
            const steps: PlanStep[] = (parsed.steps || []).map((step: Record<string, unknown>, index: number) => ({
                id: generateId(),
                order: index + 1,
                action: step.action as 'create' | 'modify' | 'delete',
                targetPath: String(step.targetPath),
                description: String(step.description),
                dependencies: (step.dependencies || []) as string[],
            }));

            return {
                id: generateId(),
                sessionId: '',
                intent,
                steps,
                estimatedFiles: parsed.estimatedFiles || steps.map((s: PlanStep) => s.targetPath),
                componentsToUse: parsed.componentsToUse || [],
                createdAt: new Date(),
                status: 'pending',
            };
        } catch (error) {
            console.error('Plan generation failed:', error);

            // Fallback: Smart plan based on intent and project structure
            return this.fallbackPlan(prompt, intent, projectIndex);
        }
    }

    /**
     * Fallback plan generation with project context
     */
    private fallbackPlan(prompt: string, intent: ParsedIntent, projectIndex: ProjectIndex): ExecutionPlan {
        const steps: PlanStep[] = [];
        const estimatedFiles: string[] = [];

        // Extract name from entities or prompt
        const nameEntity = intent.entities.find(e =>
            e.type === 'page_name' || e.type === 'component_name'
        );
        const name = nameEntity?.value || this.extractNameFromPrompt(prompt);

        // Determine default layout from existing routes
        const defaultLayout = this.getDefaultLayout(projectIndex);

        switch (intent.type) {
            case 'CREATE_PAGE': {
                // Use correct layout folder
                const layoutPath = defaultLayout ? `_${defaultLayout}/` : '_public/';
                const pagePath = `src/routes/${layoutPath}${name.toLowerCase()}.tsx`;

                steps.push({
                    id: generateId(),
                    order: 1,
                    action: 'create',
                    targetPath: pagePath,
                    description: `Create ${name} page in ${layoutPath} layout`,
                    dependencies: [],
                });
                estimatedFiles.push(pagePath);

                // If navigation config exists, add step to update it
                if (projectIndex.navigation?.configPath) {
                    steps.push({
                        id: generateId(),
                        order: 2,
                        action: 'modify',
                        targetPath: `src/${projectIndex.navigation.configPath}`,
                        description: `Add ${name} to navigation menu`,
                        dependencies: [steps[0].id],
                    });
                    estimatedFiles.push(`src/${projectIndex.navigation.configPath}`);
                }
                break;
            }

            case 'CREATE_COMPONENT': {
                const componentPath = `src/components/${name}.tsx`;
                steps.push({
                    id: generateId(),
                    order: 1,
                    action: 'create',
                    targetPath: componentPath,
                    description: `Create ${name} component`,
                    dependencies: [],
                });
                estimatedFiles.push(componentPath);
                break;
            }

            default:
                // Generic step for unknown intents
                steps.push({
                    id: generateId(),
                    order: 1,
                    action: 'create',
                    targetPath: 'src/components/NewComponent.tsx',
                    description: 'Create new component based on request',
                    dependencies: [],
                });
                estimatedFiles.push('src/components/NewComponent.tsx');
        }

        return {
            id: generateId(),
            sessionId: '',
            intent,
            steps,
            estimatedFiles,
            componentsToUse: [],
            createdAt: new Date(),
            status: 'pending',
        };
    }

    /**
     * Get default layout from project structure
     */
    private getDefaultLayout(projectIndex: ProjectIndex): string | undefined {
        const layouts = projectIndex.layouts || [];

        // Prefer _public layout for new pages
        const publicLayout = layouts.find(l => l.name === '_public');
        if (publicLayout) return 'public';

        // Fall back to first layout found
        if (layouts.length > 0) {
            return layouts[0].name.replace(/^_/, '');
        }

        return 'public'; // Default to _public
    }

    /**
     * Extract a name from the prompt
     */
    private extractNameFromPrompt(prompt: string): string {
        // Look for common page name patterns
        const pageMatch = prompt.match(/(?:create|add|make|build)\s+(?:a\s+)?(\w+)\s+(?:page|route)/i);
        if (pageMatch) return pageMatch[1].charAt(0).toUpperCase() + pageMatch[1].slice(1).toLowerCase();

        // Look for PascalCase words
        const pascalMatch = prompt.match(/\b([A-Z][a-z]+(?:[A-Z][a-z]+)*)\b/);
        if (pascalMatch) return pascalMatch[1];

        // Look for quoted strings
        const quotedMatch = prompt.match(/["']([^"']+)["']/);
        if (quotedMatch) {
            return quotedMatch[1]
                .split(/\s+/)
                .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
                .join('');
        }

        // Default name
        return 'NewItem';
    }
}
