// Project Types
export interface FileNode {
    name: string;
    path: string;
    type: 'file' | 'directory';
    children?: FileNode[];
    size?: number;
    extension?: string;
}

export interface ComponentInfo {
    name: string;
    path: string;
    props: PropInfo[];
    description?: string;
    usage?: string;
}

export interface PropInfo {
    name: string;
    type: string;
    required: boolean;
    defaultValue?: string;
    description?: string;
}

export interface HookInfo {
    name: string;
    path: string;
    params: ParamInfo[];
    returnType: string;
    description?: string;
}

export interface ParamInfo {
    name: string;
    type: string;
    optional: boolean;
}

export interface UtilInfo {
    name: string;
    path: string;
    type: 'function' | 'constant' | 'class';
    signature?: string;
    description?: string;
}

export interface ConfigInfo {
    type: 'package.json' | 'tsconfig.json' | 'tailwind.config' | 'vite.config' | 'other';
    path: string;
    content: Record<string, unknown>;
}

export interface RouteInfo {
    name: string;
    path: string;  // File path e.g. routes/_public/about.tsx
    routePath: string;  // URL path e.g. /about
    layout?: string;  // Parent layout: '_public', '_authenticate', etc.
    hasLoader?: boolean;
    hasAction?: boolean;
}

export interface LayoutInfo {
    name: string;  // e.g. '_public', '_authenticate'
    path: string;  // File path
    routes: string[];  // Child route names
    description?: string;
}

export interface NavigationItem {
    label: string;
    path: string;
    icon?: string;
}

export interface NavigationConfig {
    sidebar?: NavigationItem[];
    header?: NavigationItem[];
    configPath?: string;  // Path to config file
}

export interface ProjectIndex {
    id: string;
    repoUrl: string;
    clonedAt: Date;
    lastIndexedAt: Date;
    fileTree: FileNode[];
    components: ComponentInfo[];
    hooks: HookInfo[];
    utils: UtilInfo[];
    configs: ConfigInfo[];
    routes?: RouteInfo[];
    layouts?: LayoutInfo[];
    navigation?: NavigationConfig;
}

