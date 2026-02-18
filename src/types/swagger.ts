/**
 * Shared types and constants for Swagger spec handling.
 */

/** Supported HTTP methods in OpenAPI / Swagger specs. */
export const HTTP_METHODS = [
    'get', 'post', 'put', 'delete', 'patch', 'options', 'head',
] as const;

export type HttpMethod = (typeof HTTP_METHODS)[number];

/* ── Minimal Swagger / OpenAPI type surface ─────────────────────── */

export interface SwaggerParameter {
    name: string;
    in: string;
    description?: string;
    required?: boolean;
    type?: string;
    schema?: Record<string, unknown>;
    [key: string]: unknown;
}

export interface SwaggerResponse {
    description?: string;
    schema?: Record<string, unknown>;
    content?: Record<string, unknown>;
    [key: string]: unknown;
}

export interface SwaggerOperation {
    summary?: string;
    description?: string;
    operationId?: string;
    deprecated?: boolean;
    tags?: string[];
    parameters?: SwaggerParameter[];
    responses?: Record<string, SwaggerResponse>;
    requestBody?: Record<string, unknown>;
    [key: string]: unknown;
}

export type SwaggerPathItem = {
    [method in HttpMethod]?: SwaggerOperation;
} & Record<string, unknown>;

export interface SwaggerSpec {
    paths?: Record<string, SwaggerPathItem>;
    [key: string]: unknown;
}

/**
 * Count the total number of routes (method + path combinations) in a spec.
 */
export function countRoutes(spec: SwaggerSpec): number {
    const paths = spec.paths || {};
    return Object.values(paths).reduce(
        (sum, pathItem) =>
            sum +
            HTTP_METHODS.filter(m => m in pathItem).length,
        0,
    );
}
