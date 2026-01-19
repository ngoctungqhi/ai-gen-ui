import { promises as fs } from 'fs';
import path from 'path';
import { generateId, getFileExtension, normalizePath } from '@repo-gen/shared';
import type {
    ProjectIndex,
    FileNode,
    ComponentInfo,
    HookInfo,
    UtilInfo,
    ConfigInfo,
    PropInfo,
    RouteInfo,
    LayoutInfo,
    NavigationConfig
} from '@repo-gen/types';

// Regex patterns for parsing
const COMPONENT_REGEX = /export\s+(?:default\s+)?(?:function|const)\s+(\w+)/g;
const PROPS_REGEX = /interface\s+(\w+Props)\s*\{([^}]+)\}/g;
const HOOK_REGEX = /export\s+(?:function|const)\s+(use\w+)/g;
const IMPORT_REGEX = /import\s+.*from\s+['"]([^'"]+)['"]/g;

export class IndexerService {
    /**
     * Index an entire project directory
     */
    async indexProject(projectDir: string): Promise<ProjectIndex> {
        console.log(`Indexing project at ${projectDir}...`);

        const fileTree = await this.buildFileTree(projectDir);
        const srcDir = path.join(projectDir, 'src');

        const components = await this.extractComponents(srcDir);
        const hooks = await this.extractHooks(srcDir);
        const utils = await this.extractUtils(srcDir);
        const configs = await this.parseConfigs(projectDir);

        // New: Extract routes and layouts
        const { routes, layouts } = await this.extractRoutes(srcDir);
        const navigation = await this.extractNavigation(srcDir);

        const projectIndex: ProjectIndex = {
            id: generateId(),
            repoUrl: process.env.BASE_REPO_URL || '',
            clonedAt: new Date(),
            lastIndexedAt: new Date(),
            fileTree,
            components,
            hooks,
            utils,
            configs,
            routes,
            layouts,
            navigation,
        };

        console.log(`Indexed: ${components.length} components, ${hooks.length} hooks, ${utils.length} utils, ${routes.length} routes, ${layouts.length} layouts`);

        return projectIndex;
    }

    /**
     * Build file tree from directory
     */
    async buildFileTree(dir: string, basePath: string = ''): Promise<FileNode[]> {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        const nodes: FileNode[] = [];

        for (const entry of entries) {
            // Skip hidden files and node_modules
            if (entry.name.startsWith('.') || entry.name === 'node_modules') {
                continue;
            }

            const fullPath = path.join(dir, entry.name);
            const relativePath = basePath ? `${basePath}/${entry.name}` : entry.name;

            if (entry.isDirectory()) {
                const children = await this.buildFileTree(fullPath, relativePath);
                nodes.push({
                    name: entry.name,
                    path: normalizePath(relativePath),
                    type: 'directory',
                    children,
                });
            } else {
                const stats = await fs.stat(fullPath);
                nodes.push({
                    name: entry.name,
                    path: normalizePath(relativePath),
                    type: 'file',
                    size: stats.size,
                    extension: getFileExtension(entry.name),
                });
            }
        }

        // Sort: directories first, then files, alphabetically
        return nodes.sort((a, b) => {
            if (a.type !== b.type) {
                return a.type === 'directory' ? -1 : 1;
            }
            return a.name.localeCompare(b.name);
        });
    }

    /**
     * Extract React components from source directory
     */
    async extractComponents(srcDir: string): Promise<ComponentInfo[]> {
        const components: ComponentInfo[] = [];

        try {
            await this.walkDirectory(srcDir, async (filePath) => {
                const ext = getFileExtension(filePath);
                if (!['.tsx', '.jsx'].includes(ext)) return;

                const content = await fs.readFile(filePath, 'utf-8');
                const relativePath = normalizePath(filePath.replace(srcDir, '').replace(/^[/\\]/, ''));

                // Skip non-component files
                if (relativePath.includes('__') || relativePath.includes('.test.')) return;

                // Find component definitions
                const componentMatches = [...content.matchAll(COMPONENT_REGEX)];

                for (const match of componentMatches) {
                    const componentName = match[1];

                    // Skip if not PascalCase (likely not a component)
                    if (!/^[A-Z]/.test(componentName)) continue;

                    // Try to find props interface
                    const props = this.extractProps(content, componentName);

                    components.push({
                        name: componentName,
                        path: relativePath,
                        props,
                        description: this.extractJSDocComment(content, componentName),
                    });
                }
            });
        } catch (error) {
            console.error('Error extracting components:', error);
        }

        return components;
    }

    /**
     * Extract React hooks from source directory
     */
    async extractHooks(srcDir: string): Promise<HookInfo[]> {
        const hooks: HookInfo[] = [];

        try {
            await this.walkDirectory(srcDir, async (filePath) => {
                const ext = getFileExtension(filePath);
                if (!['.ts', '.tsx'].includes(ext)) return;

                const content = await fs.readFile(filePath, 'utf-8');
                const relativePath = normalizePath(filePath.replace(srcDir, '').replace(/^[/\\]/, ''));

                const hookMatches = [...content.matchAll(HOOK_REGEX)];

                for (const match of hookMatches) {
                    hooks.push({
                        name: match[1],
                        path: relativePath,
                        params: [],
                        returnType: 'unknown',
                        description: this.extractJSDocComment(content, match[1]),
                    });
                }
            });
        } catch (error) {
            console.error('Error extracting hooks:', error);
        }

        return hooks;
    }

    /**
     * Extract utility functions from source directory
     */
    async extractUtils(srcDir: string): Promise<UtilInfo[]> {
        const utils: UtilInfo[] = [];

        try {
            const utilsDirs = ['utils', 'lib', 'helpers'];

            for (const utilDir of utilsDirs) {
                const fullPath = path.join(srcDir, utilDir);

                try {
                    await fs.access(fullPath);
                } catch {
                    continue;
                }

                await this.walkDirectory(fullPath, async (filePath) => {
                    const ext = getFileExtension(filePath);
                    if (!['.ts', '.js'].includes(ext)) return;

                    const content = await fs.readFile(filePath, 'utf-8');
                    const relativePath = normalizePath(filePath.replace(srcDir, '').replace(/^[/\\]/, ''));

                    // Find exported functions
                    const exportMatches = [...content.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(\w+)/g)];

                    for (const match of exportMatches) {
                        utils.push({
                            name: match[1],
                            path: relativePath,
                            type: 'function',
                            description: this.extractJSDocComment(content, match[1]),
                        });
                    }
                });
            }
        } catch (error) {
            console.error('Error extracting utils:', error);
        }

        return utils;
    }

    /**
     * Parse configuration files
     */
    async parseConfigs(projectDir: string): Promise<ConfigInfo[]> {
        const configs: ConfigInfo[] = [];
        const configFiles = [
            { name: 'package.json', type: 'package.json' as const },
            { name: 'tsconfig.json', type: 'tsconfig.json' as const },
            { name: 'tailwind.config.js', type: 'tailwind.config' as const },
            { name: 'tailwind.config.ts', type: 'tailwind.config' as const },
            { name: 'vite.config.ts', type: 'vite.config' as const },
            { name: 'vite.config.js', type: 'vite.config' as const },
        ];

        for (const configFile of configFiles) {
            const filePath = path.join(projectDir, configFile.name);

            try {
                await fs.access(filePath);
                const content = await fs.readFile(filePath, 'utf-8');

                // Only parse JSON files
                if (configFile.name.endsWith('.json')) {
                    configs.push({
                        type: configFile.type,
                        path: configFile.name,
                        content: JSON.parse(content),
                    });
                } else {
                    // For JS/TS configs, just store the raw content info
                    configs.push({
                        type: configFile.type,
                        path: configFile.name,
                        content: { _raw: true, exists: true },
                    });
                }
            } catch {
                // File doesn't exist or couldn't be parsed
            }
        }

        return configs;
    }

    /**
     * Walk directory recursively
     */
    private async walkDirectory(dir: string, callback: (filePath: string) => Promise<void>): Promise<void> {
        try {
            const entries = await fs.readdir(dir, { withFileTypes: true });

            for (const entry of entries) {
                const fullPath = path.join(dir, entry.name);

                if (entry.isDirectory()) {
                    if (!entry.name.startsWith('.') && entry.name !== 'node_modules') {
                        await this.walkDirectory(fullPath, callback);
                    }
                } else {
                    await callback(fullPath);
                }
            }
        } catch {
            // Directory doesn't exist
        }
    }

    /**
     * Extract props from component
     */
    private extractProps(content: string, componentName: string): PropInfo[] {
        const props: PropInfo[] = [];

        // Look for interface with Props suffix
        const propsRegex = new RegExp(`interface\\s+${componentName}Props\\s*\\{([^}]+)\\}`, 's');
        const match = content.match(propsRegex);

        if (match) {
            const propsBody = match[1];
            const propLines = propsBody.split('\n').filter(line => line.trim());

            for (const line of propLines) {
                const propMatch = line.match(/(\w+)(\?)?:\s*(.+?);?$/);
                if (propMatch) {
                    props.push({
                        name: propMatch[1],
                        type: propMatch[3].trim().replace(/;$/, ''),
                        required: !propMatch[2],
                    });
                }
            }
        }

        return props;
    }

    /**
     * Extract JSDoc comment for a function/component
     */
    private extractJSDocComment(content: string, name: string): string | undefined {
        const regex = new RegExp(`/\\*\\*([^*]|\\*[^/])*\\*/\\s*(?:export\\s+)?(?:default\\s+)?(?:function|const)\\s+${name}`, 's');
        const match = content.match(regex);

        if (match) {
            return match[0]
                .replace(/\/\*\*|\*\//g, '')
                .replace(/^\s*\*\s?/gm, '')
                .trim();
        }

        return undefined;
    }

    /**
     * Extract routes and layouts from TanStack Router file-based routing
     */
    async extractRoutes(srcDir: string): Promise<{ routes: RouteInfo[], layouts: LayoutInfo[] }> {
        const routes: RouteInfo[] = [];
        const layouts: LayoutInfo[] = [];
        const routesDir = path.join(srcDir, 'routes');

        try {
            await fs.access(routesDir);
        } catch {
            return { routes, layouts };
        }

        const layoutMap = new Map<string, string[]>();

        await this.walkDirectory(routesDir, async (filePath) => {
            const ext = getFileExtension(filePath);
            if (!['.tsx', '.jsx', '.ts'].includes(ext)) return;

            const relativePath = normalizePath(filePath.replace(srcDir, '').replace(/^[/\\]/, ''));
            const fileName = path.basename(filePath, ext);

            // Check if this is a layout file (starts with _)
            if (fileName.startsWith('_')) {
                const layoutName = fileName;
                const content = await fs.readFile(filePath, 'utf-8');

                layouts.push({
                    name: layoutName,
                    path: relativePath,
                    routes: [],  // Will be populated below
                    description: this.extractJSDocComment(content, 'Layout') ||
                        this.extractJSDocComment(content, layoutName.slice(1) + 'Layout'),
                });

                layoutMap.set(layoutName, []);
            } else if (fileName !== '__root' && !fileName.includes('.gen')) {
                // Regular route file
                const content = await fs.readFile(filePath, 'utf-8');

                // Determine layout from parent directory
                const parentDir = path.dirname(relativePath);
                const layoutMatch = parentDir.match(/routes\/(_[^/]+)/);
                const layout = layoutMatch ? layoutMatch[1] : undefined;

                // Build URL path from file path
                let routePath = relativePath
                    .replace('routes/', '')
                    .replace(/\/_[^/]+/, '')  // Remove layout prefixes from URL
                    .replace(/\.tsx?$/, '')
                    .replace(/\/index$/, '');

                if (!routePath.startsWith('/')) {
                    routePath = '/' + routePath;
                }
                if (routePath === '/') {
                    routePath = '/';
                }

                const hasLoader = content.includes('loader:') || content.includes('createLoader');
                const hasAction = content.includes('action:') || content.includes('createAction');

                routes.push({
                    name: fileName,
                    path: relativePath,
                    routePath,
                    layout,
                    hasLoader,
                    hasAction,
                });

                // Track routes under each layout
                if (layout && layoutMap.has(layout)) {
                    layoutMap.get(layout)?.push(fileName);
                }
            }
        });

        // Update layouts with their child routes
        for (const layoutInfo of layouts) {
            const childRoutes = layoutMap.get(layoutInfo.name);
            if (childRoutes) {
                layoutInfo.routes = childRoutes;
            }
        }

        return { routes, layouts };
    }

    /**
     * Extract navigation configuration (sidebar, header menus)
     */
    async extractNavigation(srcDir: string): Promise<NavigationConfig | undefined> {
        const possiblePaths = [
            path.join(srcDir, 'config', 'navigation.ts'),
            path.join(srcDir, 'config', 'navigation.tsx'),
            path.join(srcDir, 'config', 'sidebar.ts'),
            path.join(srcDir, 'config', 'sidebar.tsx'),
            path.join(srcDir, 'config', 'menu.ts'),
            path.join(srcDir, 'config', 'menu.tsx'),
            path.join(srcDir, 'components', 'layout', 'sidebar-config.ts'),
            path.join(srcDir, 'components', 'Sidebar', 'config.ts'),
        ];

        for (const configPath of possiblePaths) {
            try {
                await fs.access(configPath);
                const content = await fs.readFile(configPath, 'utf-8');

                // Try to extract navigation items from the config
                const items = this.parseNavigationConfig(content);
                if (items.length > 0) {
                    return {
                        sidebar: items,
                        configPath: normalizePath(configPath.replace(srcDir, '').replace(/^[/\\]/, '')),
                    };
                }
            } catch {
                // File doesn't exist, continue to next
            }
        }

        return undefined;
    }

    /**
     * Parse navigation config content to extract menu items
     */
    private parseNavigationConfig(content: string): { label: string; path: string; icon?: string }[] {
        const items: { label: string; path: string; icon?: string }[] = [];

        // Match common patterns for navigation arrays
        const arrayMatch = content.match(/(?:menuItems|navItems|sidebarItems|navigationItems)\s*[:=]\s*\[([\s\S]*?)\]/);

        if (arrayMatch) {
            const arrayContent = arrayMatch[1];
            const itemMatches = arrayContent.matchAll(/\{\s*(?:label|title|name):\s*['"]([^'"]+)['"]\s*,\s*(?:path|href|to|link):\s*['"]([^'"]+)['"](?:\s*,\s*icon:\s*(\w+))?\s*\}/g);

            for (const match of itemMatches) {
                items.push({
                    label: match[1],
                    path: match[2],
                    icon: match[3],
                });
            }
        }

        return items;
    }
}

